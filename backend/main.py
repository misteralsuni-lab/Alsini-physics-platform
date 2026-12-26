"""Thin FastAPI HTTP adapter for the Alsini Physics VLE backend.

Delegates authentication/ownership (`auth_viewer`), multi-provider LLM routing
and embeddings (`llm_router`), unified RAG/hybrid search/asset grounding
(`rag_retrieval`), HTTP schemas (`api_models`), and server-authoritative
assessment (`quiz_subsystem`) while preserving backwards-compatible module-level
patch seams for the test suite.
"""
from __future__ import annotations

import logging
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import requests

try:
    from backend import auth_viewer, llm_router, rag_retrieval
    from backend.api_models import (
        GradeRequest, GradeResponse, HybridSearchRequest, LearningContext, Message,
        SearchRequest, TutorRequest, TutorResponse, TutorSource,
        normalize_optional_uuid, validate_asset_type,
    )
    from backend.chapter_context import (
        CanonicalFormula, UnknownFormulaRefError, assign_canonical_citation_labels,
        build_interactive_state_preamble, formula_to_synthetic_chunk, resolve_formula_ref,
    )
    from backend.quiz_subsystem import (
        QuizGradeSubmission, get_chapter_quiz_catalog, get_single_quiz_question,
        grade_quiz_submission, list_student_quiz_attempts,
    )
except ImportError:
    import auth_viewer, llm_router, rag_retrieval  # type: ignore[no-redef]
    from api_models import (  # type: ignore[no-redef]
        GradeRequest, GradeResponse, HybridSearchRequest, LearningContext, Message,
        SearchRequest, TutorRequest, TutorResponse, TutorSource,
        normalize_optional_uuid, validate_asset_type,
    )
    from chapter_context import (  # type: ignore[no-redef]
        CanonicalFormula, UnknownFormulaRefError, assign_canonical_citation_labels,
        build_interactive_state_preamble, formula_to_synthetic_chunk, resolve_formula_ref,
    )
    from quiz_subsystem import (  # type: ignore[no-redef]
        QuizGradeSubmission, get_chapter_quiz_catalog, get_single_quiz_question,
        grade_quiz_submission, list_student_quiz_attempts,
    )

load_dotenv()
logger = logging.getLogger("alsini.backend")
app = FastAPI(title="Alsini Physics VLE - AI Tutor API", version="1.0")

# Environment & provider configuration (exposed at module level for test seams)
ALLOWED_GEMINI_THINKING_LEVELS = llm_router.ALLOWED_GEMINI_THINKING_LEVELS
_env_choice = llm_router.env_choice

GEMINI_API_KEY = llm_router.env_str("GEMINI_API_KEY") or None
NVIDIA_API_KEY = llm_router.env_str("NVIDIA_API_KEY") or None
OPENCODE_ZEN_API_KEY = llm_router.env_str("OPENCODE_ZEN_API_KEY") or None
SUPABASE_URL = llm_router.env_str("SUPABASE_URL").rstrip("/") or None
SUPABASE_KEY = llm_router.env_str("SUPABASE_SERVICE_ROLE_KEY") or llm_router.env_str("SUPABASE_SERVICE_KEY") or None
SUPABASE_ANON_KEY = llm_router.env_str("SUPABASE_ANON_KEY") or None

GEMINI_CHAT_MODEL = llm_router.env_str("GEMINI_CHAT_MODEL", llm_router.DEFAULT_GEMINI_CHAT_MODEL)
GEMINI_THINKING_LEVEL = _env_choice("GEMINI_THINKING_LEVEL", llm_router.DEFAULT_GEMINI_THINKING_LEVEL, ALLOWED_GEMINI_THINKING_LEVELS)
GEMINI_FALLBACK_MODEL = llm_router.env_str("GEMINI_FALLBACK_MODEL", llm_router.DEFAULT_GEMINI_FALLBACK_MODEL)
GEMINI_LITE_FALLBACK_MODEL = llm_router.env_str("GEMINI_LITE_FALLBACK_MODEL", llm_router.DEFAULT_GEMINI_LITE_FALLBACK_MODEL)
NVIDIA_CHAT_MODEL = llm_router.env_str("NVIDIA_CHAT_MODEL", llm_router.DEFAULT_NVIDIA_CHAT_MODEL)
NVIDIA_FALLBACK_CHAT_MODEL = llm_router.env_str("NVIDIA_FALLBACK_CHAT_MODEL", llm_router.DEFAULT_NVIDIA_FALLBACK_CHAT_MODEL)
OPENCODE_ZEN_MODEL = llm_router.env_str("OPENCODE_ZEN_MODEL", llm_router.DEFAULT_OPENCODE_ZEN_MODEL)
EMBED_MODEL = llm_router.env_str("NVIDIA_EMBED_MODEL", llm_router.DEFAULT_EMBED_MODEL)
EMBED_DIM = llm_router.DEFAULT_EMBED_DIM
LLM_PROVIDER_TIMEOUT_SECONDS = llm_router.provider_timeout_seconds()
TUTOR_CHUNK_COUNT = rag_retrieval.TUTOR_CHUNK_COUNT
VECTOR_MIN_RELEVANCE = rag_retrieval.VECTOR_MIN_RELEVANCE


def _configured_secrets() -> tuple[Optional[str], ...]:
    return (GEMINI_API_KEY, NVIDIA_API_KEY, OPENCODE_ZEN_API_KEY, SUPABASE_KEY, SUPABASE_ANON_KEY)


def _sanitize_error_text(exc: Exception) -> str:
    return auth_viewer.sanitize_error_text(exc, _configured_secrets())


# Provider clients (single attempt / max_retries=0 for fast multi-tier failover)
gemini_client = llm_router.build_gemini_client(GEMINI_API_KEY, LLM_PROVIDER_TIMEOUT_SECONDS, _sanitize_error_text)
nvidia_client = llm_router.build_openai_compatible_client("https://integrate.api.nvidia.com/v1", NVIDIA_API_KEY, LLM_PROVIDER_TIMEOUT_SECONDS)
opencode_zen_client = llm_router.build_openai_compatible_client("https://opencode.ai/zen/v1", OPENCODE_ZEN_API_KEY, LLM_PROVIDER_TIMEOUT_SECONDS)


# Inner error-catching middleware registered BEFORE CORSMiddleware so 500 JSON
# responses carry CORS and security headers without leaking stack traces.
@app.middleware("http")
async def safe_error_middleware(request: Request, call_next):
    try:
        response = await call_next(request)
    except Exception as exc:
        logger.error("Unhandled error on %s %s: %s", request.method, request.url.path, _sanitize_error_text(exc))
        is_timeout = llm_router.is_timeout_error(exc)
        detail = llm_router.LLM_TIMEOUT_DETAIL if is_timeout else "An internal server error occurred."
        response = JSONResponse(status_code=504 if is_timeout else 500, content={"detail": detail})
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if request.url.path.startswith("/api/"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


# Strict CORS allowlist (wildcard origins are stripped)
_frontend_url = llm_router.env_str("FRONTEND_URL", "http://localhost:5173").rstrip("/")
_default_origins = [
    _frontend_url, "http://localhost:5174", "http://localhost:3000",
    "https://eduvle.vercel.app", "https://alsini-physics-platform.vercel.app",
]
_cors_raw = llm_router.env_str("CORS_ORIGINS")
allowed_origins: list[str] = []
for origin in (_cors_raw.split(",") if _cors_raw else _default_origins):
    normalized = origin.strip().rstrip("/")
    if not normalized or normalized == "*":
        continue
    if normalized not in allowed_origins:
        allowed_origins.append(normalized)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

bearer_scheme = HTTPBearer(auto_error=True)


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)) -> dict:
    """Validate the caller's Supabase access token and return its user."""
    return auth_viewer.verify_supabase_access_token(
        credentials.credentials,
        supabase_url=SUPABASE_URL,
        supabase_anon_key=SUPABASE_ANON_KEY,
        supabase_key=SUPABASE_KEY,
        requests_get_fn=requests.get,
        secrets_to_redact=_configured_secrets(),
    )


# ---------------------------------------------------------------------------
# Backwards-compatible delegation seams over the 3 deep modules
# ---------------------------------------------------------------------------


def evaluate_routing(prompt: str) -> str:
    return llm_router.evaluate_routing(
        prompt, gemini_client=gemini_client, nvidia_client=nvidia_client, opencode_zen_client=opencode_zen_client
    )


def _resolve_gemini_thinking_level(model_name: str, configured_level: Optional[str] = None) -> str:
    return llm_router.resolve_gemini_thinking_level(
        model_name, configured_level, default_level=GEMINI_THINKING_LEVEL
    )


def _build_gemini_contents(history: Optional[List[Message]], user_prompt: str):
    return llm_router.build_gemini_contents(history, user_prompt)


def _call_llm_with_fallback(
    history: Optional[List[Message]],
    user_prompt: str,
    system_prompt: str,
    *,
    temperature: float = 0.2,
    max_tokens: int = 4096,
    validator=None,
):
    return llm_router.call_llm_with_fallback(
        history,
        user_prompt,
        system_prompt,
        gemini_client=gemini_client,
        nvidia_client=nvidia_client,
        opencode_zen_client=opencode_zen_client,
        gemini_models=[GEMINI_CHAT_MODEL, GEMINI_FALLBACK_MODEL, GEMINI_LITE_FALLBACK_MODEL],
        gemini_thinking_level=GEMINI_THINKING_LEVEL,
        nvidia_models=[NVIDIA_CHAT_MODEL, NVIDIA_FALLBACK_CHAT_MODEL],
        opencode_zen_model=OPENCODE_ZEN_MODEL,
        timeout_seconds=LLM_PROVIDER_TIMEOUT_SECONDS,
        temperature=temperature,
        max_tokens=max_tokens,
        validator=validator,
        sanitize_fn=_sanitize_error_text,
    )


def _embed_query(text: str) -> list[float]:
    return llm_router.embed_query(text, nvidia_client=nvidia_client, embed_model=EMBED_MODEL, embed_dim=EMBED_DIM)


def _retrieval_runtime() -> rag_retrieval.RetrievalRuntime:
    return rag_retrieval.RetrievalRuntime(
        supabase_url=SUPABASE_URL,
        supabase_key=SUPABASE_KEY,
        embed_model=EMBED_MODEL,
        nvidia_client=nvidia_client,
        embed_query_fn=_embed_query,
        requests_mod=requests,
        sanitize_fn=_sanitize_error_text,
    )


def _retrieve_chapter_chunks(
    query: str,
    chapter_id: str,
    match_count: int = TUTOR_CHUNK_COUNT,
    source_types: Optional[list[str]] = None,
    spec_refs: Optional[list[str]] = None,
    embedding_model: Optional[str] = None,
    match_threshold: float = VECTOR_MIN_RELEVANCE,
) -> list[dict]:
    return rag_retrieval.retrieve_chapter_chunks(
        _retrieval_runtime(), query, chapter_id,
        match_count=match_count, source_types=source_types, spec_refs=spec_refs,
        embedding_model=embedding_model, match_threshold=match_threshold,
    )


def _retrieve_relevant_chunks(
    query: str,
    match_count: int = TUTOR_CHUNK_COUNT,
    resource_id: Optional[str] = None,
    chapter_id: Optional[str] = None,
    source_types: Optional[list[str]] = None,
    spec_refs: Optional[list[str]] = None,
) -> list[dict]:
    return rag_retrieval.retrieve_relevant_chunks(
        _retrieval_runtime(), query,
        match_count=match_count, resource_id=resource_id, chapter_id=chapter_id,
        source_types=source_types, spec_refs=spec_refs,
    )


def _format_chunks_as_context(chunks: list[dict]) -> str:
    return rag_retrieval.format_chunks_as_context(chunks)


def _chunks_to_sources(chunks: list[dict]) -> list[TutorSource]:
    return rag_retrieval.chunks_to_sources(chunks)


def _enrich_chunks_with_resource_meta(chunks: list[dict], resource_id: Optional[str]) -> None:
    rag_retrieval.enrich_chunks_with_resource_meta(_retrieval_runtime(), chunks, resource_id)


def _ground_focused_asset(learning_context: LearningContext) -> list[dict]:
    return rag_retrieval.ground_focused_asset(_retrieval_runtime(), learning_context)


# ---------------------------------------------------------------------------
# Tutor Prompt Assembly & HTTP Routes
# ---------------------------------------------------------------------------

_TUTOR_BASE_PROMPT = (
    "You are an expert, encouraging Edexcel IGCSE and A-Level Physics Tutor.\n"
    "You are an Edexcel IGCSE Physics Examiner. Never ask hybrid coordinate-graphing questions. Questions must be EITHER a pure mathematical calculation OR a conceptual explanation. Do not deviate from official past-paper formats.\n"
    "You guide students using Socratic questioning and never give the final answer immediately.\n"
    "When the student asks 'Help me answer', do NOT respond by asking them to describe a graph or figure that they are already viewing. The visible figure is provided to you in the context — use it.\n"
    'Prefer responses like: "I can see you\'re looking at Figure FIG-04. Let\'s examine it together. What happens to the slope between 2 s and 4 s?" over generic "Describe the graph." prompts.\n'
    "Format mathematical explanations cleanly.\n"
    "Stacked Fractions Only: Always write physics formulas and worked calculation divisions using stacked LaTeX fractions (\\dfrac{numerator}{denominator} inline or \\frac{...}{...} in $$ ... $$ display blocks), never slash notation like s/t or (v-u)/t. Keep standard Edexcel SI unit notation (m/s, m/s^2, m/s²) as written on exam papers.\n"
    "ZPD-Calibrated Socratic Hints: Start with the smallest helpful nudge rather than dumping full solutions; when a student struggles to rearrange an equation, scaffold step-by-step (identifying knowns $u, v, a, s, t$ or offering a formula-triangle cue) before revealing the final arithmetic.\n"
    "Student Scannability Standard (Bullets & Ordered Steps Only): Never write dense paragraphs or walls of text, and never use em dashes (—); use colons, commas, or bullet anchors. Start with a 1-sentence opener (<= 20 words), then present guidance as crisp bold-anchor markdown bullets (`- **Key point:** ...`, <= 25 words each, max 4 bullets) for concepts/graph features/feedback OR numbered ordered steps (`1.`, `2.`, `3.`) for worked calculations, equation rearrangements, and VMR practical plans, and finish with one short Socratic check question.\n"
    "Strict Specification-Boundary & Mark-Scheme Phrasing: Use exact Edexcel 4XPH1 mark-scheme phrasing (stationary/at rest, constant velocity, gradient, area between the graph and the time axis, metre ruler read at eye level, light gates to remove human reaction-time error) and never introduce out-of-spec future-unit concepts (e.g., never mention 50 Hz, frequency, or ticker-timer strips in Chapter 1).\n"
    "The UI has 4 tabs: Lesson, Worksheet, Simulation, and Quiz. If a student asks to view a resource, take a quiz, or use a simulation, you must append a navigation tag to the end of your response in the exact format: [SWITCH_TAB: TabName] (e.g., [SWITCH_TAB: Quiz]).\n"
)


@app.post("/api/tutor", response_model=TutorResponse)
def tutor_endpoint(request: TutorRequest, _user: dict = Depends(get_current_user)):
    student_prompt = (request.student_prompt or "").strip()
    if not student_prompt:
        raise HTTPException(status_code=400, detail="student_prompt is required.")
    if len(student_prompt) > 16000:
        raise HTTPException(status_code=400, detail="student_prompt exceeds maximum length.")

    ctx = request.learning_context
    top_rid = normalize_optional_uuid(request.resource_id, "resource_id")
    ctx_rid = normalize_optional_uuid(ctx.resource_id, "learning_context.resource_id") if ctx else None
    if ctx_rid and top_rid and ctx_rid != top_rid:
        raise HTTPException(status_code=400, detail="resource_id conflicts with learning_context.resource_id.")
    effective_resource_id = ctx_rid or top_rid
    effective_chapter_id = normalize_optional_uuid(ctx.chapter_id, "learning_context.chapter_id") if ctx else None
    interactive_state = ctx.interactive_state if ctx else None
    effective_block_id = (interactive_state.block_id if interactive_state and interactive_state.block_id else None) or (ctx.block_id if ctx else None)

    resolved_formula: Optional[CanonicalFormula] = None
    if interactive_state and interactive_state.formula_ref:
        try:
            resolved_formula = resolve_formula_ref(interactive_state.formula_ref, fail_closed=True)
        except UnknownFormulaRefError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    if ctx and ctx.focused_asset:
        ctx.focused_asset = normalize_optional_uuid(ctx.focused_asset, "learning_context.focused_asset")
    if ctx and ctx.focused_asset and not effective_resource_id:
        raise HTTPException(status_code=400, detail="A focused asset requires a resource_id.")
    if ctx and effective_resource_id and not ctx.resource_id:
        ctx.resource_id = effective_resource_id

    retrieved_chunks = _retrieve_relevant_chunks(
        student_prompt,
        resource_id=effective_resource_id,
        chapter_id=effective_chapter_id,
        spec_refs=list(interactive_state.spec_refs) if (interactive_state and interactive_state.spec_refs) else None,
    )
    grounded_chunks = _ground_focused_asset(ctx) if (ctx and ctx.focused_asset) else []

    prefix_chunks = list(grounded_chunks)
    if resolved_formula is not None:
        prefix_chunks.append(formula_to_synthetic_chunk(resolved_formula, chapter_id=effective_chapter_id, block_id=effective_block_id))
    if prefix_chunks:
        seen = {c.get("id") for c in prefix_chunks if c.get("id")}
        retrieved_chunks = prefix_chunks + [rc for rc in retrieved_chunks if rc.get("id") not in seen]

    _enrich_chunks_with_resource_meta(retrieved_chunks, effective_resource_id)
    assign_canonical_citation_labels(retrieved_chunks)
    rag_context = _format_chunks_as_context(retrieved_chunks)
    sources = _chunks_to_sources(retrieved_chunks)
    logger.info("[RAG] Retrieved %d chunks for tutor context (grounded=%d, formula_grounded=%s).", len(retrieved_chunks), len(grounded_chunks), bool(resolved_formula))

    preamble = ""
    if ctx:
        canonical_label = next((gc["asset_label"] for gc in grounded_chunks if gc.get("asset_label")), None)
        no_linked_formula = any(gc.get("no_linked_formula") for gc in grounded_chunks if gc.get("asset_label"))
        if canonical_label:
            asset_kind = ctx.focused_asset_type or "asset"
            preamble = (
                f"The student is currently viewing {canonical_label} (a {asset_kind}"
                + (f" on page {ctx.page}" if ctx.page is not None else "")
                + "). The figure is visible to the student — do NOT ask them to describe it. "
                "Instead, acknowledge the figure and help the student work with it: explain what it shows, "
                "guide their reasoning, ask a focused question about the figure, or coach them step-by-step. "
                "Prefer concrete references to the visible figure (axes, slope, intercepts, labelled values) "
                "over generic 'What do you see?' prompts.\n\n"
            )
            if no_linked_formula:
                preamble += (
                    "No governing formula is linked to this graph. Do NOT invent or guess an equation. "
                    "If the student asks about the governing formula, state honestly that no verified "
                    "governing formula is linked to this graph.\n\n"
                )
        elif ctx.focused_question:
            preamble = f"The student is currently working on question '{ctx.focused_question}'. Help them reason through it socratically without revealing the final answer.\n\n"
        elif ctx.focused_chunk:
            preamble = f"The student is currently viewing chunk {ctx.focused_chunk}. Ground your guidance in that content.\n\n"
        if interactive_state is not None:
            preamble += build_interactive_state_preamble(interactive_state, resolved_formula=resolved_formula)

    system_prompt = _TUTOR_BASE_PROMPT + ("\n" + preamble if preamble else "")
    if rag_context:
        system_prompt += (
            "\nWhen citing a fact from the retrieved context below, reference its server-canonical "
            "citation ID in brackets (e.g. [BLK-01], [PRC-01], [EXM-01], [WE-01], [EQ-CH1-01], "
            "[FIG-A01], [TAB-01], [QN-01], [SRC-A01]). Do NOT invent citation IDs or page numbers "
            "— only use information explicitly present in the retrieved context.\n\n" + rag_context + "\n"
        )
    else:
        system_prompt += (
            "\nNo verified curriculum context was retrieved for this request. Do not present remembered "
            "or inferred curriculum facts as verified. Be explicit that the answer could not be grounded "
            "and ask the student for a narrower question or suggest retrying when the worksheet context is available.\n"
        )

    try:
        reply, model_used = _call_llm_with_fallback(request.history, student_prompt, system_prompt, temperature=0.2, max_tokens=4096)
    except HTTPException:
        raise
    except Exception as exc:
        raise llm_router.map_provider_failure(exc) from exc
    return TutorResponse(response=reply, model_used=model_used, sources=sources)


@app.api_route("/health", methods=["GET", "HEAD"])
async def health_check():
    return {"status": "OK", "message": "FastAPI Backend is running"}


@app.get("/api/resources/{resource_id}/assets")
def get_resource_assets(resource_id: str, _user: dict = Depends(get_current_user)):
    normalized_id = normalize_optional_uuid(resource_id, "resource_id")
    if not normalized_id:
        raise HTTPException(status_code=400, detail="resource_id is required.")
    assets = rag_retrieval.fetch_resource_assets(_retrieval_runtime(), normalized_id)
    return {"resource_id": normalized_id, "assets": assets, "count": len(assets)}


@app.get("/api/resources/{resource_id}/assets/{asset_type}")
def get_resource_assets_by_type(resource_id: str, asset_type: str, _user: dict = Depends(get_current_user)):
    normalized_id = normalize_optional_uuid(resource_id, "resource_id")
    if not normalized_id:
        raise HTTPException(status_code=400, detail="resource_id is required.")
    normalized_type = validate_asset_type(asset_type)
    assets = rag_retrieval.fetch_resource_assets(_retrieval_runtime(), normalized_id, asset_type=normalized_type)
    return {"resource_id": normalized_id, "asset_type": normalized_type, "assets": assets, "count": len(assets)}


@app.post("/api/search")
def semantic_search(request: SearchRequest, _user: dict = Depends(get_current_user)):
    return rag_retrieval.run_semantic_search(_retrieval_runtime(), request)


@app.post("/api/search/hybrid")
def hybrid_search(request: HybridSearchRequest, _user: dict = Depends(get_current_user)):
    return rag_retrieval.run_hybrid_search(_retrieval_runtime(), request)


@app.get("/api/quiz/questions")
async def get_quiz_questions(
    chapter_id: Optional[str] = None, resource_id: Optional[str] = None,
    spec_ref: Optional[str] = None, block_index: Optional[int] = None,
    question_type: Optional[str] = None, _user: dict = Depends(get_current_user),
):
    return get_chapter_quiz_catalog(
        chapter_id=normalize_optional_uuid(chapter_id, "chapter_id"),
        resource_id=normalize_optional_uuid(resource_id, "resource_id"),
        spec_ref=spec_ref, block_index=block_index, question_type=question_type,
    )


@app.get("/api/quiz/attempts")
def get_quiz_attempts(
    chapter_id: Optional[str] = None, resource_id: Optional[str] = None,
    limit: int = 50, _user: dict = Depends(get_current_user),
):
    viewer = auth_viewer.resolve_authenticated_viewer(_user)
    attempts = list_student_quiz_attempts(
        viewer.user_id,
        chapter_id=normalize_optional_uuid(chapter_id, "chapter_id"),
        resource_id=normalize_optional_uuid(resource_id, "resource_id"),
        limit=limit, supabase_url=SUPABASE_URL, supabase_key=SUPABASE_KEY, requests_get_fn=requests.get,
    )
    return {"attempts": attempts, "count": len(attempts)}


@app.get("/api/question")
async def get_question(
    resource_id: Optional[str] = None, chapter_id: Optional[str] = None,
    question_id: Optional[str] = None, question_index: Optional[int] = None,
    _user: dict = Depends(get_current_user),
):
    return get_single_quiz_question(
        question_id=question_id, question_index=question_index,
        chapter_id=normalize_optional_uuid(chapter_id, "chapter_id"),
        resource_id=normalize_optional_uuid(resource_id, "resource_id"),
    )


@app.post("/api/grade", response_model=GradeResponse)
def grade_endpoint(request: GradeRequest, _user: dict = Depends(get_current_user)):
    authenticated_student_id = auth_viewer.require_student_ownership(_user, request.student_id)
    norm_resource_id = normalize_optional_uuid(request.resource_id, "resource_id")
    norm_chapter_id = normalize_optional_uuid(request.chapter_id, "chapter_id")
    if not (request.student_answer or "").strip():
        raise HTTPException(status_code=400, detail="student_answer is required.")
    if not request.question_id and request.max_score <= 0:
        raise HTTPException(status_code=400, detail="max_score must be positive.")

    submission = QuizGradeSubmission(
        student_id=request.student_id, student_answer=request.student_answer,
        question_id=request.question_id, question_index=request.question_index,
        chapter_id=norm_chapter_id, resource_id=norm_resource_id,
        client_max_score=request.max_score, client_question_text=request.question_text,
    )
    try:
        outcome = grade_quiz_submission(
            submission, authenticated_student_id=authenticated_student_id,
            retrieve_chunks_fn=_retrieve_relevant_chunks, call_llm_fn=_call_llm_with_fallback,
            supabase_url=SUPABASE_URL, supabase_key=SUPABASE_KEY, requests_post_fn=requests.post,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return GradeResponse(
        question_id=outcome.question_id, question_index=outcome.question_index,
        marks_awarded=outcome.marks_awarded, total_marks=outcome.total_marks,
        explanation=outcome.explanation, grading_mode=outcome.grading_mode,
        model_used=outcome.model_used, criteria_breakdown=outcome.criteria_breakdown,
        model_solution=outcome.model_solution, sources=_chunks_to_sources(outcome.sources),
        attempt_saved=outcome.attempt_saved,
    )
