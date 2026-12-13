r"""Deep Quiz Subsystem for EDUVLE Chapter 1 (Edexcel 4PH1/4XPH1 Specs 1.3-1.10).

Implements ADR-0007 (Track 3 — Shallow-Module Deletion-Test Audit & Deep Quiz Subsystem):
  - Narrow public interface (`__all__`) encapsulating the curated 12-question Chapter 1
    exam bank (`ch1-q01`..`ch1-q12`), pre-submission answer-key stripping, tamper-proof
    server-owned rubrics, two-tier hybrid deterministic + Unified RAG AI Examiner
    grading with zero-leniency A1 numerical/SI-unit ceilings, circuit-breaker fallback,
    and owner-scoped `public.quiz_attempts` persistence.
  - Strictly compliant with ADR-0005 (Spec 1.3-1.10 boundary; zero Spec 1.1/1.13,
    50 Hz, ticker-timer, or Ch. 2 force concepts) and ADR-0006 (Student Scannability
    Standard with stacked `\dfrac` LaTeX fractions).
"""

from __future__ import annotations

from dataclasses import dataclass, field
import json
import logging
import math
import re
from typing import Any, Callable, Literal, Optional, Sequence
import uuid

import requests

try:
    from backend.chapter_context import (
        assign_canonical_citation_labels,
        formula_to_synthetic_chunk,
        resolve_formula_ref,
    )
    from backend.pipeline.content_gate import ContentGateReport, validate_quiz_questions
except ImportError:
    from chapter_context import (  # type: ignore[no-redef]
        assign_canonical_citation_labels,
        formula_to_synthetic_chunk,
        resolve_formula_ref,
    )
    from pipeline.content_gate import ContentGateReport, validate_quiz_questions  # type: ignore[no-redef]

__all__ = (
    "CHAPTER1_QUIZ_BANK",
    "CHAPTER1_QUIZ_BY_ID",
    "QuizGradeSubmission",
    "QuizGradeOutcome",
    "get_chapter_quiz_catalog",
    "get_single_quiz_question",
    "resolve_quiz_question_for_tutor",
    "grade_quiz_submission",
    "list_student_quiz_attempts",
    "validate_chapter1_quiz_bank",
)

logger = logging.getLogger("alsini.quiz_subsystem")

CHAPTER_1_ID = "b95f8fac-355e-4037-bc1f-2d3b2bf77140"
_CHAPTER1_LESSON_RESOURCE_FALLBACK_ID = str(
    uuid.uuid5(uuid.UUID(CHAPTER_1_ID), "resource:lesson:movement-and-position")
)

try:
    from backend.quiz_bank_ch1_a import CHAPTER1_QUIZ_BANK_BLOCKS_1_2
    from backend.quiz_bank_ch1_b import CHAPTER1_QUIZ_BANK_BLOCKS_3_4
    from backend.quiz_grader import _grade_ad_hoc_question_with_rag, _grade_calculation, _grade_mcq, _grade_structured_with_rag
    from backend.quiz_models import CalculationTarget, GradingMode, MarkSchemePoint, QuestionArchetype, QuizGradeOutcome, QuizGradeSubmission, QuizOption, QuizQuestion, UnitKind
except ImportError:
    from quiz_bank_ch1_a import CHAPTER1_QUIZ_BANK_BLOCKS_1_2  # type: ignore[no-redef]
    from quiz_bank_ch1_b import CHAPTER1_QUIZ_BANK_BLOCKS_3_4  # type: ignore[no-redef]
    from quiz_grader import _grade_ad_hoc_question_with_rag, _grade_calculation, _grade_mcq, _grade_structured_with_rag  # type: ignore[no-redef]
    from quiz_models import CalculationTarget, GradingMode, MarkSchemePoint, QuestionArchetype, QuizGradeOutcome, QuizGradeSubmission, QuizOption, QuizQuestion, UnitKind  # type: ignore[no-redef]

CHAPTER1_QUIZ_BANK: tuple[QuizQuestion, ...] = CHAPTER1_QUIZ_BANK_BLOCKS_1_2 + CHAPTER1_QUIZ_BANK_BLOCKS_3_4
CHAPTER1_QUIZ_BY_ID: dict[str, QuizQuestion] = {q.question_id: q for q in CHAPTER1_QUIZ_BANK}
_CHAPTER1_QUIZ_BY_INDEX: dict[int, QuizQuestion] = {q.question_index: q for q in CHAPTER1_QUIZ_BANK}


# ---------------------------------------------------------------------------
# Public Content-Gate Validation Hook
# ---------------------------------------------------------------------------


def validate_chapter1_quiz_bank(*, fail_closed: bool = True) -> ContentGateReport:
    """Validate all 12 Chapter 1 exam questions against the 4-layer Content Gate."""
    return validate_quiz_questions(CHAPTER1_QUIZ_BANK, chapter_number=1, fail_closed=fail_closed)


# ---------------------------------------------------------------------------
# Serialization Helpers (Pre-Submission Anti-Leakage Guaranteed)
# ---------------------------------------------------------------------------


def _serialize_public_question(q: QuizQuestion) -> dict[str, Any]:
    """Serialize a question for client delivery WITHOUT answer keys or rubrics."""
    payload: dict[str, Any] = {
        "question_id": q.question_id,
        "question_index": q.question_index,
        "chapter_id": q.chapter_id,
        "block_index": q.block_index,
        "block_title": q.block_title,
        "spec_refs": list(q.spec_refs),
        "ao_tag": q.ao_tag,
        "command_word": q.command_word,
        "question_type": q.question_type,
        "max_score": q.max_score,
        "title": q.title,
        "question_text": q.question_text,
        "formula_ref": q.formula_ref,
        "examiner_hint": q.examiner_hint,
        "nudges": list(q.nudges),
    }
    if q.question_type == "mcq":
        payload["options"] = [{"id": opt.id, "label": opt.label} for opt in q.options]
    if q.calculation is not None:
        payload["expected_unit_hint"] = q.calculation.unit_display
    return payload


def get_chapter_quiz_catalog(
    *,
    chapter_id: Optional[str] = None,
    resource_id: Optional[str] = None,
    spec_ref: Optional[str] = None,
    block_index: Optional[int] = None,
    question_type: Optional[str] = None,
) -> dict[str, Any]:
    """Return filtered Chapter 1 quiz catalog with zero answer-key leakage."""
    _ = resource_id
    effective_chapter = (chapter_id or CHAPTER_1_ID).strip()
    items: Sequence[QuizQuestion] = (
        CHAPTER1_QUIZ_BANK if effective_chapter == CHAPTER_1_ID else CHAPTER1_QUIZ_BANK
    )

    filtered: list[QuizQuestion] = []
    wanted_spec = spec_ref.strip() if spec_ref and spec_ref.strip() else None
    wanted_type = question_type.strip().lower() if question_type and question_type.strip() else None

    for q in items:
        if block_index is not None and q.block_index != block_index:
            continue
        if wanted_spec and wanted_spec not in q.spec_refs:
            continue
        if wanted_type and q.question_type != wanted_type:
            continue
        filtered.append(q)

    serialized = [_serialize_public_question(q) for q in filtered]
    return {
        "chapter_id": effective_chapter,
        "count": len(serialized),
        "total_marks": sum(q.max_score for q in filtered),
        "spec_refs": ["1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10"],
        "questions": serialized,
    }


def _resolve_bank_question(
    *,
    question_id: Optional[str] = None,
    question_index: Optional[int] = None,
    chapter_id: Optional[str] = None,
) -> Optional[QuizQuestion]:
    if question_id and question_id.strip():
        return CHAPTER1_QUIZ_BY_ID.get(question_id.strip().lower())
    if (chapter_id is None or chapter_id.strip() == CHAPTER_1_ID) and question_index is not None:
        return _CHAPTER1_QUIZ_BY_INDEX.get(int(question_index))
    return None


def get_single_quiz_question(
    *,
    question_id: Optional[str] = None,
    question_index: Optional[int] = None,
    chapter_id: Optional[str] = None,
    resource_id: Optional[str] = None,
) -> dict[str, Any]:
    """Backwards-compatible single-question resolver backing `GET /api/question`."""
    _ = resource_id
    q = _resolve_bank_question(
        question_id=question_id,
        question_index=question_index if question_index is not None else 1,
        chapter_id=chapter_id,
    )
    if q is None:
        q = CHAPTER1_QUIZ_BANK[0]
    return _serialize_public_question(q)


def resolve_quiz_question_for_tutor(
    question_id: Optional[str],
    *,
    question_index: Optional[int] = None,
    chapter_id: Optional[str] = None,
) -> Optional[QuizQuestion]:
    """Resolve a server-verified QuizQuestion for Socratic grounding in `/api/tutor`."""
    return _resolve_bank_question(
        question_id=question_id,
        question_index=question_index,
        chapter_id=chapter_id,
    )


# ---------------------------------------------------------------------------
# Server-Authoritative Persistence (`public.quiz_attempts`)
# ---------------------------------------------------------------------------


def _persist_quiz_attempt(
    *,
    authenticated_student_id: str,
    submission: QuizGradeSubmission,
    question: Optional[QuizQuestion],
    outcome: QuizGradeOutcome,
    supabase_url: Optional[str],
    supabase_key: Optional[str],
    requests_post_fn: Callable[..., Any] = requests.post,
) -> bool:
    if not supabase_url or not supabase_key:
        return False

    headers = {
        "apikey": supabase_key,
        "Authorization": f"Bearer {supabase_key}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    endpoint = f"{supabase_url.rstrip('/')}/rest/v1/quiz_attempts"
    effective_chapter_id = (
        question.chapter_id
        if question is not None
        else (submission.chapter_id or None)
    )
    fallback_resource_id = submission.resource_id or (
        _CHAPTER1_LESSON_RESOURCE_FALLBACK_ID if effective_chapter_id == CHAPTER_1_ID else None
    )

    extended_row: dict[str, Any] = {
        "student_id": authenticated_student_id,
        "chapter_id": effective_chapter_id,
        "resource_id": submission.resource_id or fallback_resource_id,
        "question_id": outcome.question_id,
        "question_index": outcome.question_index,
        "spec_refs": list(question.spec_refs) if question is not None else [],
        "student_answer": submission.student_answer[:4000],
        "score": outcome.marks_awarded,
        "max_score": outcome.total_marks,
        "ai_feedback": outcome.explanation[:8000],
        "grading_mode": outcome.grading_mode,
        "criteria_breakdown": outcome.criteria_breakdown,
        "last_question_index": outcome.question_index,
    }

    try:
        resp = requests_post_fn(endpoint, headers=headers, json=extended_row, timeout=10)
        if resp.status_code in (200, 201, 204):
            return True
        # Graceful pre-mig_9 schema fallback when extended columns are not yet present
        if resp.status_code == 400 and fallback_resource_id:
            legacy_row = {
                "student_id": authenticated_student_id,
                "resource_id": fallback_resource_id,
                "question_index": outcome.question_index,
                "student_answer": submission.student_answer[:4000],
                "score": outcome.marks_awarded,
                "max_score": outcome.total_marks,
                "ai_feedback": outcome.explanation[:8000],
                "last_question_index": outcome.question_index,
            }
            retry = requests_post_fn(endpoint, headers=headers, json=legacy_row, timeout=10)
            return retry.status_code in (200, 201, 204)
    except Exception as exc:
        logger.warning("[Quiz] Non-fatal attempt persistence error: %s", type(exc).__name__)
    return False


def grade_quiz_submission(
    submission: QuizGradeSubmission,
    *,
    authenticated_student_id: str,
    retrieve_chunks_fn: Optional[Callable[..., list[dict[str, Any]]]] = None,
    call_llm_fn: Optional[Callable[..., tuple[Any, str]]] = None,
    supabase_url: Optional[str] = None,
    supabase_key: Optional[str] = None,
    requests_post_fn: Callable[..., Any] = requests.post,
) -> QuizGradeOutcome:
    """Grade a student quiz answer using server-owned rubrics + Unified RAG and persist attempt."""
    if submission.student_id != authenticated_student_id:
        raise PermissionError("student_id must match the authenticated user.")

    question = _resolve_bank_question(
        question_id=submission.question_id,
        question_index=submission.question_index if (submission.question_id or submission.chapter_id == CHAPTER_1_ID) else None,
        chapter_id=submission.chapter_id,
    )

    if question is not None:
        if question.question_type == "mcq":
            outcome = _grade_mcq(question, submission.student_answer)
        elif question.question_type == "calculation":
            outcome = _grade_calculation(
                question,
                submission.student_answer,
                retrieve_chunks_fn=retrieve_chunks_fn,
            )
        else:
            outcome = _grade_structured_with_rag(
                question,
                submission.student_answer,
                retrieve_chunks_fn=retrieve_chunks_fn,
                call_llm_fn=call_llm_fn,
            )
    else:
        outcome = _grade_ad_hoc_question_with_rag(
            submission,
            retrieve_chunks_fn=retrieve_chunks_fn,
            call_llm_fn=call_llm_fn,
        )

    outcome.attempt_saved = _persist_quiz_attempt(
        authenticated_student_id=authenticated_student_id,
        submission=submission,
        question=question,
        outcome=outcome,
        supabase_url=supabase_url,
        supabase_key=supabase_key,
        requests_post_fn=requests_post_fn,
    )
    return outcome


def list_student_quiz_attempts(
    authenticated_student_id: str,
    *,
    chapter_id: Optional[str] = None,
    resource_id: Optional[str] = None,
    limit: int = 50,
    supabase_url: Optional[str] = None,
    supabase_key: Optional[str] = None,
    requests_get_fn: Callable[..., Any] = requests.get,
) -> list[dict[str, Any]]:
    """Fetch owner-scoped quiz attempts strictly filtered by `authenticated_student_id`."""
    if not supabase_url or not supabase_key or not authenticated_student_id:
        return []

    headers = {
        "apikey": supabase_key,
        "Authorization": f"Bearer {supabase_key}",
        "Content-Type": "application/json",
    }
    endpoint = f"{supabase_url.rstrip('/')}/rest/v1/quiz_attempts"
    bounded_limit = str(max(1, min(int(limit), 100)))

    params: dict[str, str] = {
        "student_id": f"eq.{authenticated_student_id}",
        "order": "created_at.desc",
        "limit": bounded_limit,
    }
    if chapter_id:
        params["chapter_id"] = f"eq.{chapter_id}"
    elif resource_id:
        params["resource_id"] = f"eq.{resource_id}"

    try:
        resp = requests_get_fn(endpoint, headers=headers, params=params, timeout=10)
        if resp.status_code == 400 and "chapter_id" in params:
            # Pre-mig_9 fallback when chapter_id column does not yet exist
            fallback_params = {
                "student_id": f"eq.{authenticated_student_id}",
                "order": "created_at.desc",
                "limit": bounded_limit,
            }
            resp = requests_get_fn(endpoint, headers=headers, params=fallback_params, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            return data if isinstance(data, list) else []
    except Exception as exc:
        logger.warning("[Quiz] Non-fatal attempt fetch error: %s", type(exc).__name__)
    return []
