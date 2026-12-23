"""Unified RAG retrieval, hybrid search, asset grounding, and citation assembly.

Deep module: owns PostgREST chunk/asset queries, chapter-scoped model-tagged
vector retrieval (`match_chapter_chunks`) + legacy `match_resource_chunks`,
deterministic lexical fallback, fail-closed focused-asset grounding with
server-canonical labels, semantic + hybrid search engines, metadata enrichment,
and canonical citation formatting.
"""
from __future__ import annotations

from dataclasses import dataclass
import json
import logging
from typing import Any, Callable, Optional
import uuid

from fastapi import HTTPException
import requests

try:
    from backend.api_models import HybridSearchRequest, LearningContext, SearchRequest, TutorSource, normalize_optional_uuid, validate_asset_type, validate_source_types
    from backend.auth_viewer import sanitize_error_text
    from backend.chapter_context import ACTIVE_EMBEDDING_MODEL, assign_canonical_citation_labels, canonical_citation_label, rank_chunks_lexically, tokenize_lexical_query
    from backend.llm_router import vector_to_pg_str
except ImportError:
    from api_models import HybridSearchRequest, LearningContext, SearchRequest, TutorSource, normalize_optional_uuid, validate_asset_type, validate_source_types  # type: ignore[no-redef]
    from auth_viewer import sanitize_error_text  # type: ignore[no-redef]
    from chapter_context import ACTIVE_EMBEDDING_MODEL, assign_canonical_citation_labels, canonical_citation_label, rank_chunks_lexically, tokenize_lexical_query  # type: ignore[no-redef]
    from llm_router import vector_to_pg_str  # type: ignore[no-redef]

logger = logging.getLogger("alsini.backend")

TUTOR_CHUNK_COUNT = 5
VECTOR_MIN_RELEVANCE = 0.15
_CHUNK_SELECT = "id,resource_id,chunk_index,chunk_text,chunk_type,source_refs,token_count"
_CHAPTER_CHUNK_SELECT = (
    "id,resource_id,chapter_id,block_id,source_type,spec_refs,"
    "embedding_model,chunk_index,chunk_text,chunk_type,source_refs,token_count"
)
_ASSET_PREFIX = {"figure": "FIG", "graph": "FIG", "plot": "FIG", "table": "TAB", "plotting_grid": "TAB", "equation": "EQ", "formula": "EQ"}


@dataclass(frozen=True)
class RetrievalRuntime:
    """Injected runtime dependencies for retrieval, search, and grounding."""

    supabase_url: Optional[str]
    supabase_key: Optional[str]
    embed_model: str = ACTIVE_EMBEDDING_MODEL
    nvidia_client: Any = None
    embed_query_fn: Optional[Callable[[str], list[float]]] = None
    requests_mod: Any = requests
    sanitize_fn: Callable[[Exception], str] = sanitize_error_text


def _postgrest_headers(rt: RetrievalRuntime) -> dict[str, str]:
    if not rt.supabase_url or not rt.supabase_key:
        raise HTTPException(status_code=503, detail="Database service is not configured.")
    return {"apikey": rt.supabase_key, "Authorization": f"Bearer {rt.supabase_key}", "Content-Type": "application/json"}


def _safe_json_list(resp: Any) -> list[dict[str, Any]]:
    try:
        data = resp.json()
    except ValueError:
        return []
    return data if isinstance(data, list) else []


def _rest_url(rt: RetrievalRuntime, path: str) -> str:
    return f"{(rt.supabase_url or '').rstrip('/')}/rest/v1/{path}"


def _chunk_sort_key(chunk: dict[str, Any]) -> tuple[float, int, str]:
    return (
        -(chunk.get("similarity") or 0.0),
        int(chunk["chunk_index"]) if chunk.get("chunk_index") is not None else 10**9,
        str(chunk.get("id") or ""),
    )


def _postgrest_get_rows(
    rt: RetrievalRuntime, path: str, headers: dict[str, str], params: dict[str, str],
    *, timeout: int = 12, fail_message: Optional[str] = None,
) -> Optional[list[dict[str, Any]]]:
    try:
        resp = rt.requests_mod.get(_rest_url(rt, path), headers=headers, params=params, timeout=timeout)
    except requests.RequestException as exc:
        if fail_message is None:
            return None
        logger.warning("PostgREST GET %s error: %s", path, rt.sanitize_fn(exc))
        raise HTTPException(status_code=503, detail=fail_message) from exc
    return _safe_json_list(resp) if resp.status_code == 200 else None


# ---------------------------------------------------------------------------
# Lexical & Model-Tagged Vector Retrieval
# ---------------------------------------------------------------------------


def lexical_search_chunks(
    rt: RetrievalRuntime, query: str, *, match_count: int = 10, resource_id: Optional[str] = None,
    chunk_type: Optional[str] = None, resource_ids: Optional[list[str]] = None, chapter_id: Optional[str] = None,
    source_types: Optional[list[str]] = None, target_spec_refs: Optional[list[str]] = None,
) -> tuple[list[dict[str, Any]], bool]:
    """Deterministic lexical/relational fallback over `resource_chunks` via PostgREST."""
    if not rt.supabase_url or not rt.supabase_key:
        return [], False
    if not tokenize_lexical_query(query) and not target_spec_refs:
        return [], True

    if chapter_id:
        params: dict[str, str] = {"select": _CHAPTER_CHUNK_SELECT, "chapter_id": f"eq.{chapter_id}", "order": "chunk_index.asc,id.asc", "limit": "200"}
        if validated_types := validate_source_types(source_types):
            params["source_type"] = f"in.({','.join(validated_types)})"
    else:
        params = {"select": _CHUNK_SELECT, "order": "chunk_index.asc", "limit": "200"}

    if resource_id:
        params["resource_id"] = f"eq.{resource_id}"
    elif resource_ids:
        params["resource_id"] = f"in.({','.join(resource_ids)})"
    if chunk_type:
        params["chunk_type"] = f"eq.{chunk_type}"

    try:
        resp = rt.requests_mod.get(_rest_url(rt, "resource_chunks"), headers=_postgrest_headers(rt), params=params, timeout=12)
    except (requests.RequestException, HTTPException) as exc:
        logger.warning("[RAG] Lexical chunk fetch error: %s", rt.sanitize_fn(exc))
        return [], False
    if resp.status_code != 200:
        logger.warning("[RAG] Lexical chunk fetch returned status %s.", resp.status_code)
        return [], False

    ranked = rank_chunks_lexically(_safe_json_list(resp), query, target_spec_refs=target_spec_refs, match_count=match_count)
    return ranked, True


def _run_vector_rpc(
    rt: RetrievalRuntime, query: str, *, match_count: int, chapter_id: Optional[str] = None,
    resource_id: Optional[str] = None, source_types: Optional[list[str]] = None, spec_refs: Optional[list[str]] = None,
    chunk_type: Optional[str] = None, embedding_model: Optional[str] = None,
    match_threshold: float = VECTOR_MIN_RELEVANCE, timeout: int = 12,
) -> tuple[list[dict[str, Any]], bool]:
    """Run chapter-scoped or legacy resource-scoped vector RPC; never raises."""
    if not rt.nvidia_client or rt.embed_query_fn is None:
        return [], False
    active_model = (embedding_model or rt.embed_model or ACTIVE_EMBEDDING_MODEL).strip()
    try:
        vec_str = vector_to_pg_str(rt.embed_query_fn(query))
        if chapter_id:
            rpc_path = "rpc/match_chapter_chunks"
            rpc_body: dict[str, Any] = {
                "query_embedding": vec_str, "filter_chapter_id": chapter_id,
                "filter_embedding_model": active_model, "match_threshold": match_threshold, "match_count": match_count,
            }
            if source_types:
                rpc_body["filter_source_types"] = list(source_types)
            if spec_refs:
                rpc_body["filter_spec_refs"] = list(spec_refs)
        else:
            rpc_path = "rpc/match_resource_chunks"
            rpc_body = {"query_embedding": vec_str, "match_count": match_count}
            if resource_id:
                rpc_body["filter_resource_id"] = resource_id

        resp = rt.requests_mod.post(_rest_url(rt, rpc_path), headers=_postgrest_headers(rt), json=rpc_body, timeout=timeout)
        if resp.status_code != 200:
            logger.warning("[RAG] Vector RPC %s failed with status %s.", rpc_path, resp.status_code)
            return [], False
        raw = _safe_json_list(resp)
        if chapter_id:
            rows = []
            for chunk in raw:
                if chunk.get("embedding_model") == active_model:
                    chunk.setdefault("chapter_id", chapter_id)
                    rows.append(chunk)
            if len(rows) < len(raw):
                logger.warning("[RAG] Dropped %d chapter chunk(s) due to embedding_model mismatch (expected %s).", len(raw) - len(rows), active_model)
        else:
            rows = raw
            if resource_id:
                for c in rows:
                    c.setdefault("resource_id", resource_id)
        if chunk_type:
            rows = [r for r in rows if r.get("chunk_type") == chunk_type]
        return rows, True
    except Exception as exc:
        logger.warning("[RAG] Vector retrieval error (non-fatal): %s", rt.sanitize_fn(exc))
        return [], False


def retrieve_chapter_chunks(
    rt: RetrievalRuntime, query: str, chapter_id: str, *, match_count: int = TUTOR_CHUNK_COUNT,
    source_types: Optional[list[str]] = None, spec_refs: Optional[list[str]] = None,
    embedding_model: Optional[str] = None, match_threshold: float = VECTOR_MIN_RELEVANCE,
) -> list[dict[str, Any]]:
    """Chapter-scoped, model-tagged Unified RAG retrieval with deterministic lexical fallback."""
    if not rt.supabase_url or not rt.supabase_key:
        logger.warning("[RAG] Supabase credentials not configured: skipping chapter retrieval.")
        return []
    validated_types = validate_source_types(source_types)
    vector_chunks, _ = _run_vector_rpc(
        rt, query, match_count=min(match_count, 10), chapter_id=chapter_id,
        source_types=validated_types, spec_refs=spec_refs, embedding_model=embedding_model, match_threshold=match_threshold,
    )
    if vector_chunks and max((c.get("similarity") or 0.0 for c in vector_chunks), default=0.0) >= match_threshold:
        vector_chunks.sort(key=_chunk_sort_key)
        return vector_chunks[:match_count]
    lexical_chunks, _ = lexical_search_chunks(
        rt, query, match_count=match_count, chapter_id=chapter_id, source_types=validated_types, target_spec_refs=spec_refs
    )
    return lexical_chunks


def retrieve_relevant_chunks(
    rt: RetrievalRuntime, query: str, *, match_count: int = TUTOR_CHUNK_COUNT, resource_id: Optional[str] = None,
    chapter_id: Optional[str] = None, source_types: Optional[list[str]] = None, spec_refs: Optional[list[str]] = None,
) -> list[dict[str, Any]]:
    """Retrieve ranked chunks for tutor/quiz context; non-fatal on upstream failures."""
    if chapter_id:
        return retrieve_chapter_chunks(rt, query, chapter_id, match_count=match_count, source_types=source_types, spec_refs=spec_refs)
    if not rt.supabase_url or not rt.supabase_key:
        logger.warning("[RAG] Supabase credentials not configured: skipping retrieval.")
        return []
    vector_chunks, _ = _run_vector_rpc(rt, query, match_count=min(match_count, 10), resource_id=resource_id)
    if vector_chunks and max((c.get("similarity") or 0.0 for c in vector_chunks), default=0.0) >= VECTOR_MIN_RELEVANCE:
        return vector_chunks[:match_count]
    lexical_chunks, _ = lexical_search_chunks(rt, query, match_count=match_count, resource_id=resource_id)
    return lexical_chunks or []


# ---------------------------------------------------------------------------
# Visual Asset Delivery & Fail-Closed Focused Asset Grounding
# ---------------------------------------------------------------------------


def fetch_resource_assets(rt: RetrievalRuntime, resource_id: str, *, asset_type: Optional[str] = None) -> list[dict[str, Any]]:
    """Query visual assets for a validated resource_id safely via PostgREST params."""
    hdrs = _postgrest_headers(rt)
    params = {
        "resource_id": f"eq.{resource_id}",
        "select": "id,page_number,asset_type,storage_url,mime_type,width,height,bounding_box,caption,linked_question_id,content_verified,metadata,created_at",
        "order": "page_number.asc,created_at.asc" if asset_type is None else "page_number.asc",
    }
    if asset_type is not None:
        params["asset_type"] = f"eq.{asset_type}"
    try:
        resp = rt.requests_mod.get(_rest_url(rt, "resource_assets"), headers=hdrs, params=params, timeout=15)
    except requests.RequestException as exc:
        logger.warning("Supabase asset request error: %s", rt.sanitize_fn(exc))
        raise HTTPException(status_code=503, detail="Database service is temporarily unavailable.") from exc
    if resp.status_code != 200:
        logger.warning("Supabase asset query failed with status %s.", resp.status_code)
        raise HTTPException(status_code=502, detail="Failed to retrieve visual assets.")
    return _safe_json_list(resp)


def canonical_asset_label(asset_row: dict[str, Any]) -> Optional[str]:
    """Generate the server-authoritative citation label (`PREFIX-LNN`) for a verified asset."""
    prefix = _ASSET_PREFIX.get((asset_row.get("asset_type") or "").lower(), "FIG")
    page = asset_row.get("page_number")
    try:
        ordinal_int = int(asset_row.get("_page_ordinal") or 1)
    except (TypeError, ValueError):
        ordinal_int = 1
    if page is None:
        return f"{prefix}-{ordinal_int:02d}"
    try:
        page_letter = chr(ord("A") + ((int(page) - 1) % 26))
    except (TypeError, ValueError):
        page_letter = ""
    return f"{prefix}-{page_letter}{ordinal_int:02d}"


def _parse_linked_formula_id(asset_row: dict[str, Any]) -> Optional[str]:
    metadata = asset_row.get("metadata") or {}
    if isinstance(metadata, str):
        try:
            metadata = json.loads(metadata)
        except (ValueError, TypeError):
            metadata = {}
    raw_fid = metadata.get("linked_formula_chunk_id") if isinstance(metadata, dict) else None
    try:
        return str(uuid.UUID(str(raw_fid).strip())) if raw_fid else None
    except ValueError:
        return None


def ground_focused_asset(rt: RetrievalRuntime, learning_context: LearningContext) -> list[dict[str, Any]]:
    """Retrieve fail-closed connected objects for a focused visual asset."""
    if not learning_context or not learning_context.focused_asset or not rt.supabase_url or not rt.supabase_key:
        return []
    resource_id = normalize_optional_uuid(learning_context.resource_id, "learning_context.resource_id")
    focused_asset = normalize_optional_uuid(learning_context.focused_asset, "learning_context.focused_asset")
    page = learning_context.page
    if not resource_id or not focused_asset:
        return []

    hdrs = _postgrest_headers(rt)
    grounded: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    def _append(chunk: dict[str, Any]) -> None:
        cid = chunk.get("id")
        if cid and cid in seen_ids:
            return
        if cid:
            seen_ids.add(cid)
        chunk.setdefault("resource_id", resource_id)
        grounded.append(chunk)

    try:
        ar = rt.requests_mod.get(
            _rest_url(rt, "resource_assets"), headers=hdrs, timeout=10,
            params={"id": f"eq.{focused_asset}", "resource_id": f"eq.{resource_id}", "select": "id,resource_id,page_number,asset_type,storage_url,caption,linked_question_id,metadata", "limit": "1"},
        )
        if ar.status_code != 200:
            raise HTTPException(status_code=502, detail="Unable to verify the focused asset.")
        rows = _safe_json_list(ar)
        if not rows:
            raise HTTPException(status_code=400, detail="The focused asset does not belong to the selected resource.")
        asset_row = rows[0]
    except requests.RequestException as exc:
        logger.warning("Asset verification request error: %s", rt.sanitize_fn(exc))
        raise HTTPException(status_code=503, detail="Asset verification service is unavailable.") from exc

    asset_id = asset_row.get("id")
    asset_type = asset_row.get("asset_type") or learning_context.focused_asset_type
    if asset_row.get("page_number") is not None:
        page = asset_row.get("page_number")

    if ordered_rows := _postgrest_get_rows(
        rt, "resource_assets", hdrs,
        {"resource_id": f"eq.{resource_id}", "select": "id,page_number,asset_type,created_at", "order": "page_number.asc,created_at.asc", "limit": "500"}, timeout=10,
    ):
        page_counter: dict[int, int] = {}
        for item in ordered_rows:
            try:
                pn_int = int(item["page_number"])
            except (KeyError, TypeError, ValueError):
                continue
            page_counter[pn_int] = page_counter.get(pn_int, 0) + 1
            if item.get("id") == asset_id:
                asset_row["_page_ordinal"] = page_counter[pn_int]
    asset_label = canonical_asset_label(asset_row)

    if page is not None:
        for c in _postgrest_get_rows(
            rt, "resource_chunks", hdrs,
            {"resource_id": f"eq.{resource_id}", "source_refs->>page": f"eq.{int(page)}", "select": _CHUNK_SELECT, "order": "chunk_index.asc", "limit": "50"},
            fail_message="Page grounding service is unavailable.",
        ) or []:
            _append(c)

    if linked_qid := asset_row.get("linked_question_id"):
        qid = str(linked_qid).strip()
        for c in _postgrest_get_rows(rt, "resource_chunks", hdrs, {"resource_id": f"eq.{resource_id}", "chunk_type": "eq.question", "select": _CHUNK_SELECT, "limit": "20"}) or []:
            if str((c.get("source_refs") or {}).get("question_id", "")).strip() == qid:
                _append(c)

    no_linked_formula = False
    if asset_type and "graph" in asset_type.lower():
        if formula_chunk_id := _parse_linked_formula_id(asset_row):
            for c in _postgrest_get_rows(rt, "resource_chunks", hdrs, {"id": f"eq.{formula_chunk_id}", "resource_id": f"eq.{resource_id}", "select": _CHUNK_SELECT, "limit": "1"}) or []:
                _append(c)
        else:
            no_linked_formula = True

    if asset_row.get("caption") or asset_type:
        grounded.insert(0, {
            "id": f"asset:{focused_asset}", "resource_id": resource_id, "chunk_index": -1,
            "chunk_text": asset_row.get("caption") or f"{asset_type or 'asset'} on page {page}",
            "chunk_type": "figure", "source_refs": {"page": page, "concept": "focused asset"},
            "similarity": None, "asset_id": asset_id, "asset_url": asset_row.get("storage_url"),
            "asset_label": asset_label, "no_linked_formula": no_linked_formula,
        })
    return grounded


# ---------------------------------------------------------------------------
# Semantic & Hybrid Search Engines
# ---------------------------------------------------------------------------


def run_semantic_search(rt: RetrievalRuntime, request: SearchRequest) -> dict[str, Any]:
    """Pure vector search over resource_chunks via `match_resource_chunks`."""
    query = (request.query or "").strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query is required.")
    hdrs = _postgrest_headers(rt)
    filter_resource_id = normalize_optional_uuid(request.filter_resource_id, "filter_resource_id")
    match_count = max(1, min(request.match_count, 50))

    try:
        if rt.embed_query_fn is None:
            raise HTTPException(status_code=503, detail="Embedding service is not configured.")
        query_vec = rt.embed_query_fn(query)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Semantic search embedding error: %s", rt.sanitize_fn(exc))
        raise HTTPException(status_code=503, detail="Semantic vector search is temporarily unavailable.") from exc

    rpc_body: dict[str, Any] = {"query_embedding": vector_to_pg_str(query_vec), "match_count": match_count}
    if filter_resource_id:
        rpc_body["filter_resource_id"] = filter_resource_id
    try:
        resp = rt.requests_mod.post(_rest_url(rt, "rpc/match_resource_chunks"), headers=hdrs, json=rpc_body, timeout=15)
    except requests.RequestException as exc:
        logger.warning("Vector search RPC network error: %s", rt.sanitize_fn(exc))
        raise HTTPException(status_code=503, detail="Database service is temporarily unavailable.") from exc
    if resp.status_code != 200:
        logger.warning("Vector search RPC failed with status %s.", resp.status_code)
        raise HTTPException(status_code=502, detail="Vector search query failed.")
    results = _safe_json_list(resp)
    return {"query": query, "results": results, "count": len(results), "search_type": "semantic"}


def _merge_hybrid_results(
    vector_results: list[dict[str, Any]], lexical_results: list[dict[str, Any]],
    relational_results: list[dict[str, Any]], match_count: int,
) -> list[dict[str, Any]]:
    merged: dict[str, dict[str, Any]] = {}
    for r in vector_results:
        if cid := r.get("id"):
            r["source"], r["boosted"] = "vector", False
            merged[cid] = r
    for src_name, rows, bonus, default_sim in (("lexical", lexical_results, 0.05, None), ("relational", relational_results, 0.1, 0.0)):
        for r in rows:
            if not (cid := r.get("id")):
                continue
            if cid in merged:
                ex = merged[cid]
                if src_name == "lexical":
                    ex["similarity"] = min(1.0, max(ex.get("similarity") or 0.0, r.get("similarity") or 0.0) + bonus)
                elif ex.get("similarity") is not None:
                    ex["similarity"] = min(1.0, ex["similarity"] + bonus)
                ex["boosted"], ex["source"] = True, "both"
            else:
                r["source"], r["boosted"] = src_name, False
                if default_sim is not None:
                    r["similarity"] = default_sim
                merged[cid] = r
    return sorted(merged.values(), key=lambda x: (not x.get("boosted", False), *_chunk_sort_key(x)))[:match_count]


def run_hybrid_search(rt: RetrievalRuntime, request: HybridSearchRequest) -> dict[str, Any]:
    """Combined vector + lexical + relational search with graceful degradation."""
    query = (request.query or "").strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query is required.")
    hdrs = _postgrest_headers(rt)
    resource_id = normalize_optional_uuid(request.resource_id, "resource_id")
    chapter_id = normalize_optional_uuid(request.chapter_id, "chapter_id")
    spec_point_id = normalize_optional_uuid(request.spec_point_id, "spec_point_id")
    chunk_type = validate_asset_type(request.chunk_type) if (request.chunk_type and request.chunk_type.strip()) else None
    source_types = validate_source_types(request.source_types)
    spec_refs = [s.strip() for s in (request.spec_refs or []) if s and s.strip()] or None
    match_count = max(1, min(request.match_count, 50))

    vector_results, vector_ok = _run_vector_rpc(
        rt, query, match_count=match_count * 2, chapter_id=chapter_id, resource_id=resource_id,
        source_types=source_types, spec_refs=spec_refs, chunk_type=chunk_type, timeout=15,
    )

    relational_results: list[dict[str, Any]] = []
    relational_ok = False
    spec_resource_ids: Optional[list[str]] = None
    if spec_point_id:
        if (rows := _postgrest_get_rows(rt, "resources", hdrs, {"specification_point_id": f"eq.{spec_point_id}", "select": "id"}, timeout=15)) is not None:
            relational_ok = True
            spec_resource_ids = [str(r["id"]) for r in rows if r.get("id") and (not resource_id or str(r["id"]) == resource_id)]

    scope_has_resources = spec_resource_ids is None or len(spec_resource_ids) > 0
    lexical_results: list[dict[str, Any]] = []
    if scope_has_resources:
        lexical_results, lex_ok = lexical_search_chunks(
            rt, query, match_count=match_count * 2, resource_id=resource_id, chunk_type=chunk_type,
            resource_ids=spec_resource_ids, chapter_id=chapter_id, source_types=source_types, target_spec_refs=spec_refs,
        )
        relational_ok = relational_ok or lex_ok

    if chunk_type and scope_has_resources:
        rel_params = {"chunk_type": f"eq.{chunk_type}", "select": _CHUNK_SELECT, "limit": str(match_count * 2)}
        if resource_id:
            rel_params["resource_id"] = f"eq.{resource_id}"
        elif spec_resource_ids:
            rel_params["resource_id"] = f"in.({','.join(spec_resource_ids)})"
        if (rows := _postgrest_get_rows(rt, "resource_chunks", hdrs, rel_params, timeout=15)) is not None:
            relational_ok = True
            relational_results.extend(rows)

    if spec_point_id and not chunk_type and spec_resource_ids:
        if (rows := _postgrest_get_rows(rt, "resource_chunks", hdrs, {"resource_id": f"in.({','.join(spec_resource_ids)})", "select": _CHUNK_SELECT, "limit": str(match_count * 2)}, timeout=15)) is not None:
            relational_ok = True
            for c in rows:
                c["similarity"] = None
                relational_results.append(c)

    if not vector_ok and not relational_ok:
        raise HTTPException(status_code=503, detail="Search service is temporarily unavailable.")

    if lexical_results and max((r.get("similarity") or 0.0 for r in vector_results), default=0.0) < VECTOR_MIN_RELEVANCE:
        vector_results = []
    else:
        for r in vector_results:
            if r.get("similarity") is not None and r["similarity"] < 0:
                r["similarity"] = 0.0

    final = _merge_hybrid_results(vector_results, lexical_results, relational_results, match_count)
    assign_canonical_citation_labels(final)
    return {
        "query": query, "results": final, "count": len(final), "search_type": "hybrid",
        "vector_count": len(vector_results), "relational_count": len(relational_results) + len(lexical_results),
    }


# ---------------------------------------------------------------------------
# Canonical Citation Assembly & Metadata Enrichment
# ---------------------------------------------------------------------------


def format_chunks_as_context(chunks: list[dict[str, Any]]) -> str:
    """Build a compact, citation-rich context block from retrieved chunks."""
    if not chunks:
        return ""
    assign_canonical_citation_labels(chunks)
    lines = ["Retrieved educational context:"]
    for i, c in enumerate(chunks):
        label = c.get("citation_label") or canonical_citation_label(c, i + 1)
        ctype = c.get("source_type") or c.get("chunk_type", "concept")
        sources = c.get("source_refs", {}) or {}
        cite_parts = [p for p in (
            f"concept: {sources['concept']}" if sources.get("concept") else "",
            f"spec: {', '.join(str(s) for s in c['spec_refs'])}" if c.get("spec_refs") else (f"spec: {sources['spec_point']}" if sources.get("spec_point") else ""),
            f"page {sources['page']}" if sources.get("page") is not None else "",
        ) if p]
        cite_str = f" [{', '.join(cite_parts)}]" if cite_parts else ""
        lines.append(f"  [{label}] ({ctype}){cite_str}  {c.get('chunk_text', '')}")
    return "\n".join(lines)


def chunks_to_sources(chunks: list[dict[str, Any]]) -> list[TutorSource]:
    """Extract source metadata and server-canonical citation labels from chunks."""
    assign_canonical_citation_labels(chunks)
    results: list[TutorSource] = []
    for i, c in enumerate(chunks):
        sr = c.get("source_refs") or {}
        raw_refs = c.get("spec_refs")
        spec_refs_list = [str(s) for s in raw_refs if s] if isinstance(raw_refs, list) and raw_refs else None
        spec_point_ref = c.get("specification_point_ref") or sr.get("spec_point") or (", ".join(spec_refs_list) if spec_refs_list else None)
        results.append(TutorSource(
            chunk_id=str(c.get("id", "")), concept=sr.get("concept"), page=sr.get("page"), chunk_type=c.get("chunk_type", "concept"),
            similarity=c.get("similarity"), resource_id=c.get("resource_id"), resource_title=c.get("resource_title"),
            specification_point_id=c.get("specification_point_id"), specification_point_ref=spec_point_ref, chunk_index=c.get("chunk_index"),
            asset_id=c.get("asset_id"), asset_url=c.get("asset_url"), asset_label=c.get("asset_label"),
            citation_label=c.get("citation_label") or canonical_citation_label(c, i + 1), source_type=c.get("source_type"),
            chapter_id=c.get("chapter_id"), block_id=c.get("block_id"), spec_refs=spec_refs_list, embedding_model=c.get("embedding_model"),
        ))
    return results


def enrich_chunks_with_resource_meta(rt: RetrievalRuntime, chunks: list[dict[str, Any]], resource_id: Optional[str]) -> None:
    """Attach resource title and spec-point references to chunks in place (non-fatal)."""
    if not chunks or not rt.supabase_url or not rt.supabase_key:
        return
    hdrs, title, spec_by_id = _postgrest_headers(rt), None, {}
    if resource_id and (rows := _postgrest_get_rows(rt, "resources", hdrs, {"id": f"eq.{resource_id}", "select": "id,title,specification_point_id"}, timeout=10)):
        title = rows[0].get("title")
        if sid := rows[0].get("specification_point_id"):
            spec_by_id.setdefault(str(sid), (str(sid), ""))

    spec_ids: set[str] = set()
    for c in chunks:
        if sid := (c.get("specification_point_id") or (c.get("source_refs") or {}).get("spec_point_id")):
            try:
                spec_ids.add(str(uuid.UUID(str(sid).strip())))
            except ValueError:
                continue
    if spec_ids:
        for row in _postgrest_get_rows(rt, "specification_points", hdrs, {"id": f"in.({','.join(sorted(spec_ids))})", "select": "id,reference_code,description"}, timeout=10) or []:
            rid, ref, desc = str(row.get("id")), row.get("reference_code") or "", row.get("description") or ""
            spec_by_id[rid] = (rid, f"{ref}: {desc}" if ref and desc else ref or desc)

    for c in chunks:
        if title and not c.get("resource_title"):
            c["resource_title"] = title
        sid = c.get("specification_point_id") or (c.get("source_refs") or {}).get("spec_point_id")
        if sid and str(sid) in spec_by_id:
            _, ref = spec_by_id[str(sid)]
            c.setdefault("specification_point_id", str(sid))
            if ref and not c.get("specification_point_ref"):
                (c.setdefault("source_refs", {}))["spec_point"] = ref
