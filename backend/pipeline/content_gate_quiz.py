"""Quiz-bank 4-layer Content Gate traversal helper (ADR-0005 / ADR-0006)."""

from __future__ import annotations

from typing import Any, Callable, Sequence


def collect_quiz_question_violations(
    questions: Sequence[Any],
    *,
    chapter_number: int,
    get_attr: Callable[[Any, str], Any],
    check_spec_refs: Callable[..., None],
    run_text_item: Callable[..., int],
    make_empty_violation: Callable[[], Any],
) -> tuple[list[Any], int]:
    """Traverse Deep Quiz question bank fields through the 4-layer Content Gate."""
    violations: list[Any] = []
    checked_items = 0

    if not questions:
        violations.append(make_empty_violation())
        return violations, 0

    for idx, q in enumerate(questions):
        qid = str(get_attr(q, "question_id") or f"q{idx + 1}")
        q_specs = list(get_attr(q, "spec_refs") or [])
        q_loc = f"QuizQuestion[{qid}]"
        check_spec_refs(q_specs, chapter_number=chapter_number, location=f"{q_loc}.spec_refs", violations=violations)

        for field_name in ("title", "question_text", "examiner_hint", "model_solution"):
            val = str(get_attr(q, field_name) or "").strip()
            if val:
                checked_items += run_text_item(
                    val, spec_refs=q_specs, location=f"{q_loc}.{field_name}",
                    chapter_number=chapter_number, violations=violations,
                )

        for n_idx, nudge in enumerate(get_attr(q, "nudges") or []):
            if str(nudge).strip():
                checked_items += run_text_item(
                    str(nudge), spec_refs=q_specs, location=f"{q_loc}.nudges[{n_idx}]",
                    chapter_number=chapter_number, violations=violations,
                )

        for o_idx, opt in enumerate(get_attr(q, "options") or []):
            opt_id = str(get_attr(opt, "id") or o_idx)
            for fld in ("label", "feedback"):
                val = str(get_attr(opt, fld) or "").strip()
                if val:
                    checked_items += run_text_item(
                        val, spec_refs=q_specs, location=f"{q_loc}.options[{opt_id}].{fld}",
                        chapter_number=chapter_number, violations=violations,
                    )

        for c_idx, crit in enumerate(get_attr(q, "mark_scheme_points") or []):
            cid = str(get_attr(crit, "criterion_id") or f"C{c_idx + 1}")
            desc = str(get_attr(crit, "description") or "").strip()
            if desc:
                checked_items += run_text_item(
                    desc, spec_refs=q_specs, location=f"{q_loc}.mark_scheme_points[{cid}].description",
                    chapter_number=chapter_number, violations=violations,
                )

    return violations, checked_items
