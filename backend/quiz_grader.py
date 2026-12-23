"""Two-tier deterministic + Unified RAG AI Examiner grader for Chapter 1 Quiz."""
from __future__ import annotations
import json
import logging
import math
import re
from typing import Any, Callable, Optional, Sequence
try:
    from backend.chapter_context import assign_canonical_citation_labels, formula_to_synthetic_chunk, resolve_formula_ref
    from backend.quiz_models import CHAPTER_1_ID, CalculationTarget, MarkSchemePoint, QuizGradeOutcome, QuizGradeSubmission, QuizQuestion, UnitKind
except ImportError:
    from chapter_context import assign_canonical_citation_labels, formula_to_synthetic_chunk, resolve_formula_ref  # type: ignore[no-redef]
    from quiz_models import CHAPTER_1_ID, CalculationTarget, MarkSchemePoint, QuizGradeOutcome, QuizGradeSubmission, QuizQuestion, UnitKind  # type: ignore[no-redef]
logger = logging.getLogger("alsini.quiz_subsystem")

# ---------------------------------------------------------------------------
# Deterministic Physics Parser & Criterion Matcher
# ---------------------------------------------------------------------------

_UNIT_PATTERNS: dict[UnitKind, re.Pattern[str]] = {
    "mps": re.compile(
        r"(?:\bm\s*/\s*s\b(?![\^²2])|\bm\s*s\s*\^\s*-1\b|\bms\s*\^\s*-1\b|\bmet(?:re|er)s?\s+per\s+second(?!\s+squared)\b)",
        re.IGNORECASE,
    ),
    "mps2": re.compile(
        r"(?:\bm\s*/\s*s\s*(?:\^\s*2|²|2)\b|\bm\s*s\s*\^\s*-2\b|\bms\s*\^\s*-2\b|\bmet(?:re|er)s?\s+per\s+second\s+squared\b)",
        re.IGNORECASE,
    ),
    "m": re.compile(
        r"(?:[-+]?\d+(?:\.\d+)?\s*(?:\\text\{\s*m\s*\}|m\b(?!\s*[/s]|\s*in)|\bmet(?:re|er)s?\b))",
        re.IGNORECASE,
    ),
    "s": re.compile(
        r"(?:[-+]?\d+(?:\.\d+)?\s*(?:\\text\{\s*s\s*\}|s\b(?!\s*/)|\bsec(?:ond)?s?\b))",
        re.IGNORECASE,
    ),
}

_STRIP_FOR_NUMBER_SCAN_RE = re.compile(
    r"(?:m\s*/\s*s\s*(?:\^\s*2|²|2)?|m\s*s\s*\^\s*-[12]|ms\s*\^\s*-[12]|[A-Za-z]\s*\^\s*\d+|\^\s*-?\d+)",
    re.IGNORECASE,
)
_NUMBER_TOKEN_RE = re.compile(r"[-+]?\d+(?:\.\d+)?")
_DECELERATION_WORD_RE = re.compile(r"\bdecelerat(?:ion|es|ing)\b", re.IGNORECASE)


def _has_required_unit(answer: str, unit_kind: UnitKind) -> bool:
    cleaned = answer.replace("\\text{", " ").replace("}", " ")
    return bool(_UNIT_PATTERNS[unit_kind].search(cleaned))


def _extract_final_numeric_candidate(answer: str) -> Optional[float]:
    """Extract the student's final numerical result safely without unit-exponent pollution."""
    scrubbed = _STRIP_FOR_NUMBER_SCAN_RE.sub(" ", answer)
    # Prefer the last numeric value appearing after `=` if present.
    if "=" in scrubbed:
        rhs = scrubbed.rsplit("=", 1)[-1]
        rhs_nums = _NUMBER_TOKEN_RE.findall(rhs)
        if rhs_nums:
            try:
                val = float(rhs_nums[-1])
                return val if math.isfinite(val) else None
            except ValueError:
                pass
    all_nums = _NUMBER_TOKEN_RE.findall(scrubbed)
    if not all_nums:
        return None
    try:
        val = float(all_nums[-1])
        return val if math.isfinite(val) else None
    except ValueError:
        return None


def _matches_numeric_target(answer: str, target: CalculationTarget) -> tuple[bool, bool, Optional[float]]:
    """Return `(number_matches, unit_matches, extracted_number)`."""
    extracted = _extract_final_numeric_candidate(answer)
    unit_ok = _has_required_unit(answer, target.unit_kind)
    if extracted is None:
        return False, unit_ok, None

    num_ok = abs(round(extracted - target.expected_value, 9)) <= target.abs_tolerance
    if (
        not num_ok
        and target.accept_positive_with_deceleration
        and _DECELERATION_WORD_RE.search(answer)
        and abs(round(abs(extracted) - abs(target.expected_value), 9)) <= target.abs_tolerance
    ):
        num_ok = True
    return num_ok, unit_ok, extracted


def _criterion_matches_text(point: MarkSchemePoint, answer: str) -> bool:
    if not point.match_groups:
        return False
    for or_group in point.match_groups:
        if not any(re.search(pat, answer, re.IGNORECASE) for pat in or_group):
            return False
    return True


def _build_grounded_sources(
    question: QuizQuestion,
    retrieve_chunks_fn: Optional[Callable[..., list[dict[str, Any]]]],
    chapter_id: str,
) -> tuple[list[dict[str, Any]], str]:
    """Retrieve Unified RAG chunks + canonical formula chunk for provenance & AI Examiner context."""
    chunks: list[dict[str, Any]] = []
    formula = resolve_formula_ref(question.formula_ref, fail_closed=False)
    if formula is not None:
        chunks.append(formula_to_synthetic_chunk(formula, chapter_id=chapter_id))

    if retrieve_chunks_fn is not None:
        try:
            retrieved = retrieve_chunks_fn(
                query=f"{question.title}. {question.question_text}",
                chapter_id=chapter_id,
                spec_refs=list(question.spec_refs),
            )
            seen = {c.get("id") for c in chunks if c.get("id")}
            for rc in retrieved or []:
                if rc.get("id") not in seen:
                    chunks.append(rc)
                    seen.add(rc.get("id"))
        except Exception as exc:
            logger.warning("[Quiz] Non-fatal RAG retrieval degradation: %s", type(exc).__name__)

    assign_canonical_citation_labels(chunks)
    lines: list[str] = []
    for c in chunks:
        lbl = c.get("citation_label") or "SRC-01"
        lines.append(f"[{lbl}] {c.get('chunk_text', '')}")
    return chunks, "\n".join(lines)


# ---------------------------------------------------------------------------
# Grading Engines (MCQ, Calculation, Structured / Practical Method)
# ---------------------------------------------------------------------------


def _grade_mcq(question: QuizQuestion, raw_answer: str) -> QuizGradeOutcome:
    cleaned = raw_answer.strip().lower()
    # Allow "c", "(c)", "option c", or exact label match
    m_letter = re.fullmatch(r"(?:option\s*)?\(?([a-d])\)?\.?", cleaned)
    picked_id = m_letter.group(1) if m_letter else None
    if picked_id is None:
        for opt in question.options:
            if cleaned == opt.label.strip().lower():
                picked_id = opt.id
                break

    picked_opt = next((o for o in question.options if o.id == picked_id), None)
    is_correct = bool(picked_opt and picked_opt.id == question.correct_option_id)
    marks = question.max_score if is_correct else 0

    formula = resolve_formula_ref(question.formula_ref, fail_closed=False)
    sources = [formula_to_synthetic_chunk(formula, chapter_id=question.chapter_id)] if formula else []
    assign_canonical_citation_labels(sources)

    if picked_opt is not None:
        explanation = f"{picked_opt.feedback}\n{question.model_solution}"
    else:
        explanation = (
            "- **Selection needed:** Choose option **A**, **B**, **C**, or **D**.\n"
            f"{question.model_solution}"
        )

    return QuizGradeOutcome(
        question_id=question.question_id,
        question_index=question.question_index,
        marks_awarded=marks,
        total_marks=question.max_score,
        explanation=explanation,
        grading_mode="deterministic",
        model_used="DETERMINISTIC_RUBRIC",
        criteria_breakdown=[
            {
                "criterion_id": "A1",
                "marks": question.max_score,
                "awarded": is_correct,
                "description": f"Selected option {(picked_id or '?').upper()} (expected {(question.correct_option_id or '').upper()}).",
            }
        ],
        model_solution=question.model_solution,
        sources=sources,
    )


def _grade_calculation(
    question: QuizQuestion,
    raw_answer: str,
    *,
    retrieve_chunks_fn: Optional[Callable[..., list[dict[str, Any]]]] = None,
) -> QuizGradeOutcome:
    assert question.calculation is not None
    target = question.calculation
    num_ok, unit_ok, extracted_num = _matches_numeric_target(raw_answer, target)
    a1_awarded = bool(num_ok and unit_ok)

    breakdown: list[dict[str, Any]] = []
    awarded_total = 0
    feedback_bullets: list[str] = []

    for pt in question.mark_scheme_points:
        if pt.kind == "accuracy":
            ok = a1_awarded
            if ok:
                feedback_bullets.append(
                    f"- **{pt.criterion_id} Awarded ({pt.marks}/{pt.marks}):** Exact numerical value with SI unit `{target.unit_display}`."
                )
            elif num_ok and not unit_ok:
                feedback_bullets.append(
                    f"- **{pt.criterion_id} Withheld (0/{pt.marks}):** Correct number (`{extracted_num:g}`), but missing required SI unit `{target.unit_display}`."
                )
            else:
                got_str = f"`{extracted_num:g}`" if extracted_num is not None else "no final value"
                feedback_bullets.append(
                    f"- **{pt.criterion_id} Withheld (0/{pt.marks}):** Final numerical result ({got_str}) does not match `{target.expected_value:g} {target.unit_display}`."
                )
        else:
            ok = _criterion_matches_text(pt, raw_answer)
            if ok:
                feedback_bullets.append(
                    f"- **{pt.criterion_id} Awarded ({pt.marks}/{pt.marks}):** {pt.description.lstrip('- ').strip()}"
                )
            else:
                feedback_bullets.append(
                    f"- **{pt.criterion_id} Withheld (0/{pt.marks}):** {pt.description.lstrip('- ').strip()}"
                )

        if ok:
            awarded_total += pt.marks
        breakdown.append(
            {
                "criterion_id": pt.criterion_id,
                "marks": pt.marks,
                "awarded": ok,
                "description": pt.description,
            }
        )

    # Zero-leniency A1 ceiling guarantee: wrong number or missing SI unit can NEVER receive full marks.
    if not a1_awarded:
        a1_marks = sum(pt.marks for pt in question.mark_scheme_points if pt.kind == "accuracy") or 1
        awarded_total = min(awarded_total, max(0, question.max_score - a1_marks))

    awarded_total = max(0, min(question.max_score, awarded_total))
    sources, _ = _build_grounded_sources(question, retrieve_chunks_fn, question.chapter_id)
    explanation = "\n".join(feedback_bullets)

    return QuizGradeOutcome(
        question_id=question.question_id,
        question_index=question.question_index,
        marks_awarded=awarded_total,
        total_marks=question.max_score,
        explanation=explanation,
        grading_mode="deterministic",
        model_used="DETERMINISTIC_RUBRIC",
        criteria_breakdown=breakdown,
        model_solution=question.model_solution,
        sources=sources,
    )


def _deterministic_rubric_grade(
    question: QuizQuestion,
    raw_answer: str,
    sources: list[dict[str, Any]],
    mode: GradingMode,
) -> QuizGradeOutcome:
    breakdown: list[dict[str, Any]] = []
    bullets: list[str] = []
    total = 0
    for pt in question.mark_scheme_points:
        ok = _criterion_matches_text(pt, raw_answer)
        if ok:
            total += pt.marks
            bullets.append(f"- **{pt.criterion_id} Awarded ({pt.marks}/{pt.marks}):** {pt.description.lstrip('- ').strip()}")
        else:
            bullets.append(f"- **{pt.criterion_id} Withheld (0/{pt.marks}):** {pt.description.lstrip('- ').strip()}")
        breakdown.append(
            {
                "criterion_id": pt.criterion_id,
                "marks": pt.marks,
                "awarded": ok,
                "description": pt.description,
            }
        )
    return QuizGradeOutcome(
        question_id=question.question_id,
        question_index=question.question_index,
        marks_awarded=max(0, min(question.max_score, total)),
        total_marks=question.max_score,
        explanation="\n".join(bullets),
        grading_mode=mode,
        model_used="DETERMINISTIC_RUBRIC_FALLBACK" if mode == "deterministic_fallback" else "DETERMINISTIC_RUBRIC",
        criteria_breakdown=breakdown,
        model_solution=question.model_solution,
        sources=sources,
    )


def _grade_structured_with_rag(
    question: QuizQuestion,
    raw_answer: str,
    *,
    retrieve_chunks_fn: Optional[Callable[..., list[dict[str, Any]]]],
    call_llm_fn: Optional[Callable[..., tuple[Any, str]]],
) -> QuizGradeOutcome:
    sources, rag_text = _build_grounded_sources(question, retrieve_chunks_fn, question.chapter_id)
    if call_llm_fn is None:
        return _deterministic_rubric_grade(question, raw_answer, sources, "deterministic_fallback")

    rubric_lines = [
        f"  - {pt.criterion_id} ({pt.marks} mark): {pt.description}"
        for pt in question.mark_scheme_points
    ]
    system_prompt = (
        "You are a strict Edexcel International GCSE Physics (4PH1/4XPH1) Examiner.\n"
        "Grade the student's answer strictly against the server mark-scheme criteria below and the retrieved Unified RAG context.\n"
        "Respond ONLY with valid JSON containing keys: "
        "'marks_awarded' (integer), 'criteria_awarded' (array of criterion_id strings awarded, e.g. [\"M1\",\"M2\"]), "
        "and 'explanation' (scannable markdown bullets <= 25 words each using stacked \\dfrac fractions and exact mark-scheme terms; "
        "never mention 50 Hz, frequency, ticker-timer, or Unit 3/Ch. 2 concepts).\n\n"
        f"Mark-Scheme Criteria (Max {question.max_score} marks):\n"
        + "\n".join(rubric_lines)
        + (f"\n\nUnified RAG Curriculum Context:\n{rag_text}\n" if rag_text else "")
    )
    user_prompt = (
        f"Exam Question ({', '.join(question.spec_refs)}): {question.question_text}\n"
        f"Maximum Marks: {question.max_score}\n"
        f"Student Answer: {raw_answer}\n"
        "Return strict JSON."
    )

    valid_ids = {pt.criterion_id for pt in question.mark_scheme_points}

    def _parse_examiner_json(reply: str) -> dict[str, Any]:
        try:
            parsed = json.loads(reply)
        except json.JSONDecodeError:
            match = re.search(r"\{.*\}", reply, re.DOTALL)
            if not match:
                raise ValueError("Examiner LLM did not return JSON.")
            parsed = json.loads(match.group(0))
        if not isinstance(parsed, dict):
            raise ValueError("Examiner JSON root must be an object.")
        raw_awarded_ids = parsed.get("criteria_awarded")
        awarded_set: set[str] = set()
        if isinstance(raw_awarded_ids, list):
            awarded_set = {str(x).strip() for x in raw_awarded_ids if str(x).strip() in valid_ids}
        raw_marks = int(parsed.get("marks_awarded", len(awarded_set)))
        clamped = max(0, min(question.max_score, raw_marks))
        if awarded_set:
            clamped = sum(pt.marks for pt in question.mark_scheme_points if pt.criterion_id in awarded_set)
        return {
            "marks_awarded": max(0, min(question.max_score, clamped)),
            "awarded_set": awarded_set,
            "explanation": str(parsed.get("explanation") or "- **Reviewed:** Marked against Edexcel rubric."),
        }

    try:
        parsed_res, model_used = call_llm_fn(
            [],
            user_prompt,
            system_prompt,
            temperature=0.1,
            max_tokens=1024,
            validator=_parse_examiner_json,
        )
        # Support tests where call_llm_fn returns a pre-built object or dict
        if isinstance(parsed_res, dict) and "marks_awarded" in parsed_res:
            marks_awarded = max(0, min(question.max_score, int(parsed_res["marks_awarded"])))
            awarded_set = set(parsed_res.get("awarded_set") or set())
            explanation = str(parsed_res.get("explanation") or "")
        else:
            marks_awarded = max(0, min(question.max_score, int(getattr(parsed_res, "marks_awarded", 0))))
            awarded_set = set()
            explanation = str(getattr(parsed_res, "explanation", "Marked."))

        breakdown = [
            {
                "criterion_id": pt.criterion_id,
                "marks": pt.marks,
                "awarded": (pt.criterion_id in awarded_set) if awarded_set else (idx < marks_awarded),
                "description": pt.description,
            }
            for idx, pt in enumerate(question.mark_scheme_points)
        ]
        return QuizGradeOutcome(
            question_id=question.question_id,
            question_index=question.question_index,
            marks_awarded=marks_awarded,
            total_marks=question.max_score,
            explanation=explanation,
            grading_mode="rag_examiner",
            model_used=str(model_used or "GEMINI"),
            criteria_breakdown=breakdown,
            model_solution=question.model_solution,
            sources=sources,
        )
    except Exception as exc:
        logger.warning(
            "[Quiz] AI Examiner degraded (%s); engaging deterministic rubric circuit-breaker.",
            type(exc).__name__,
        )
        return _deterministic_rubric_grade(question, raw_answer, sources, "deterministic_fallback")


def _grade_ad_hoc_question_with_rag(
    submission: QuizGradeSubmission,
    *,
    retrieve_chunks_fn: Optional[Callable[..., list[dict[str, Any]]]],
    call_llm_fn: Optional[Callable[..., tuple[Any, str]]],
) -> QuizGradeOutcome:
    """Grade non-bank custom questions via Unified RAG (never full-JSON dump)."""
    bounded_max = max(1, min(10, int(submission.client_max_score)))
    chunks: list[dict[str, Any]] = []
    if retrieve_chunks_fn is not None:
        try:
            chunks = retrieve_chunks_fn(
                query=submission.client_question_text,
                chapter_id=submission.chapter_id,
                resource_id=submission.resource_id,
            ) or []
        except Exception:
            chunks = []
    assign_canonical_citation_labels(chunks)

    if call_llm_fn is None:
        return QuizGradeOutcome(
            question_id=None,
            question_index=submission.question_index,
            marks_awarded=0,
            total_marks=bounded_max,
            explanation="- **Unavailable:** AI Examiner is currently offline for unbanked questions.",
            grading_mode="deterministic_fallback",
            model_used="DETERMINISTIC_RUBRIC_FALLBACK",
            sources=chunks,
        )

    rag_lines = "\n".join(f"[{c.get('citation_label', 'SRC-01')}] {c.get('chunk_text', '')}" for c in chunks)
    system_prompt = (
        "You are a strict Edexcel IGCSE Physics Examiner. Respond ONLY with JSON: "
        "{'marks_awarded': int, 'total_marks': int, 'explanation': str}. "
        "Use scannable markdown bullets and stacked \\dfrac fractions.\n"
        + (f"\nRetrieved Unified RAG Context:\n{rag_lines}\n" if rag_lines else "")
    )
    user_prompt = (
        f"Question: {submission.client_question_text}\n"
        f"Maximum marks: {bounded_max}\n"
        f"Student Answer: {submission.student_answer}\n"
    )

    def _parse(reply: str) -> dict[str, Any]:
        try:
            data = json.loads(reply)
        except json.JSONDecodeError:
            m = re.search(r"\{.*\}", reply, re.DOTALL)
            if not m:
                raise ValueError("Invalid JSON from LLM")
            data = json.loads(m.group(0))
        return {
            "marks_awarded": max(0, min(bounded_max, int(data.get("marks_awarded", 0)))),
            "explanation": str(data.get("explanation", "Marked.")),
        }

    parsed, model_used = call_llm_fn(
        [],
        user_prompt,
        system_prompt,
        temperature=0.1,
        max_tokens=1024,
        validator=_parse,
    )
    marks = int(parsed["marks_awarded"]) if isinstance(parsed, dict) else int(getattr(parsed, "marks_awarded", 0))
    expl = str(parsed["explanation"]) if isinstance(parsed, dict) else str(getattr(parsed, "explanation", "Marked."))
    return QuizGradeOutcome(
        question_id=None,
        question_index=submission.question_index,
        marks_awarded=max(0, min(bounded_max, marks)),
        total_marks=bounded_max,
        explanation=expl,
        grading_mode="rag_examiner",
        model_used=str(model_used or "GEMINI"),
        sources=chunks,
    )

