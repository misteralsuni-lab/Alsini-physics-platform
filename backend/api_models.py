"""HTTP contract for the Alsini Physics API.

Deep module: Pydantic request/response models plus the boundary validators
that normalise untrusted identifiers before they reach PostgREST filters.
Route handlers and services depend on this module; it depends on nothing
but `chapter_context.InteractiveState`.
"""
from __future__ import annotations

import re
import uuid
from typing import List, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field

try:
    from backend.chapter_context import InteractiveState
except ImportError:
    from chapter_context import InteractiveState  # type: ignore[no-redef]


# ---------------------------------------------------------------------------
# Boundary validators (raise HTTP 400 on malformed client input)
# ---------------------------------------------------------------------------

ALLOWED_SOURCE_TYPES = frozenset({
    "worksheet",
    "lesson_block",
    "practical",
    "examiner_note",
    "worked_example",
})


def normalize_optional_uuid(value: Optional[str], field_name: str) -> Optional[str]:
    """Validate and normalize an optional UUID string; empty strings become None."""
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    try:
        return str(uuid.UUID(cleaned))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid {field_name} format.") from exc


def validate_asset_type(value: str) -> str:
    """Validate asset_type against a safe identifier allowlist."""
    cleaned = value.strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,50}", cleaned):
        raise HTTPException(status_code=400, detail="Invalid asset_type.")
    return cleaned


def validate_source_types(source_types: Optional[list[str]]) -> Optional[list[str]]:
    """Lowercase, dedupe and allowlist RAG `source_type` filters."""
    if not source_types:
        return None
    cleaned: list[str] = []
    for raw in source_types:
        val = (raw or "").strip().lower()
        if not val:
            continue
        if val not in ALLOWED_SOURCE_TYPES:
            raise HTTPException(status_code=400, detail=f"Invalid source_type: {val}")
        if val not in cleaned:
            cleaned.append(val)
    return cleaned or None


# ---------------------------------------------------------------------------
# Tutor contract
# ---------------------------------------------------------------------------


class Message(BaseModel):
    role: str
    content: str


class LearningContext(BaseModel):
    """Generic carrier for whatever surface the student is viewing.

    Each surface (worksheet, lesson, practical, quiz) populates the fields it
    knows about; the rest stay null (PEDAGOGICAL_ARCHITECTURE.md hierarchy).
    """

    resource_id: Optional[str] = None
    chapter_id: Optional[str] = None
    lesson_id: Optional[str] = None
    block_id: Optional[str] = None
    worksheet_id: Optional[str] = None
    focused_chunk: Optional[str] = None
    focused_asset: Optional[str] = None
    # DEPRECATED (Session 4A.2): canonical labels are generated server-side by
    # asset_grounding.canonical_asset_label(). Retained for backward API
    # compatibility only; the backend never reads or trusts this field.
    focused_asset_label: Optional[str] = None
    focused_asset_type: Optional[str] = None
    focused_question: Optional[str] = None
    page: Optional[int] = None
    # Strictly typed interactive telemetry (Chapter 1 Vertical Slice, ADR-0002).
    interactive_state: Optional[InteractiveState] = None


class TutorRequest(BaseModel):
    student_prompt: str
    history: Optional[List[Message]] = Field(default_factory=list)
    # Legacy RAG scope; superseded by `learning_context.resource_id` when present.
    resource_id: Optional[str] = None
    learning_context: Optional[LearningContext] = None


class TutorSource(BaseModel):
    chunk_id: str
    concept: Optional[str] = None
    page: Optional[int] = None
    chunk_type: str
    similarity: Optional[float] = None
    # Traceability fields exposed for developer-mode citation expansion.
    resource_id: Optional[str] = None
    resource_title: Optional[str] = None
    specification_point_id: Optional[str] = None
    specification_point_ref: Optional[str] = None
    chunk_index: Optional[int] = None
    # Focused visual-asset provenance (verified synthetic asset source only).
    asset_id: Optional[str] = None
    asset_url: Optional[str] = None
    asset_label: Optional[str] = None
    # Server-canonical citation provenance (Chapter 1 Unified RAG, ADR-0002).
    citation_label: Optional[str] = None
    source_type: Optional[str] = None
    chapter_id: Optional[str] = None
    block_id: Optional[str] = None
    spec_refs: Optional[List[str]] = None
    embedding_model: Optional[str] = None


class TutorResponse(BaseModel):
    response: str
    model_used: str
    sources: List[TutorSource] = []


# ---------------------------------------------------------------------------
# Quiz grading contract
# ---------------------------------------------------------------------------


class GradeRequest(BaseModel):
    student_id: str
    chapter_id: Optional[str] = None
    resource_id: Optional[str] = None
    question_id: Optional[str] = None
    question_index: int = 1
    student_answer: str
    max_score: int = 1
    question_text: str = ""


class GradeResponse(BaseModel):
    question_id: Optional[str] = None
    question_index: int = 1
    marks_awarded: int
    total_marks: int
    explanation: str
    grading_mode: str = "deterministic"
    model_used: str = "DETERMINISTIC"
    criteria_breakdown: List[dict] = Field(default_factory=list)
    model_solution: Optional[str] = None
    sources: List[TutorSource] = Field(default_factory=list)
    attempt_saved: bool = False


# ---------------------------------------------------------------------------
# Search contract
# ---------------------------------------------------------------------------


class SearchRequest(BaseModel):
    query: str
    match_count: int = 10
    filter_resource_id: Optional[str] = None


class HybridSearchRequest(BaseModel):
    query: str
    match_count: int = 10
    resource_id: Optional[str] = None
    chapter_id: Optional[str] = None
    source_types: Optional[List[str]] = None
    spec_refs: Optional[List[str]] = None
    # Relational filters
    spec_point_id: Optional[str] = None
    chunk_type: Optional[str] = None
