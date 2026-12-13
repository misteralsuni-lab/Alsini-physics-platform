r"""Unit & integration tests for the Track 3 Deep Quiz Subsystem (Edexcel 4PH1/4XPH1 Specs 1.3-1.10).

Covers:
  1. 4-Layer Content Gate validation across all 12 Chapter 1 questions (`1.3–1.10`,
     3 per block, zero `1.1`/`1.13`/`50 Hz`/`ticker-timer`/Ch. 2 forces, 100% `\dfrac`).
  2. Catalog filtering (`GET /api/quiz/questions`) and strict pre-submission answer-key
     non-leakage (never serializes `correct_option_id`, `numeric_target`,
     `mark_scheme_points`, or `model_solution`).
  3. Backwards-compatible `GET /api/question` serving canonical Chapter 1 items.
  4. Tamper-proof server-side rubric enforcement and IDOR (`403`) protection on `POST /api/grade`.
  5. Two-tier hybrid grading:
       - Deterministic `<1ms` MCQ marking with misconception diagnostics
       - Calculation marking with M1 (formula), M2 (substitution/SI conversion),
         and unbypassable A1 (exact numerical answer + SI unit) ceiling
       - Unified RAG (`match_chapter_chunks`) AI Examiner rubric grading for structured /
         Spec 1.5 practical method questions + deterministic circuit-breaker fallback
  6. Server-authoritative `quiz_attempts` persistence (with baseline schema fallback)
     and owner-scoped `GET /api/quiz/attempts`.
  7. `LearningContext.interactive_state` (`mode="quiz"`) Socratic grounding in `/api/tutor`.
"""

from __future__ import annotations

from dataclasses import replace
import json
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
for _p in (str(REPO_ROOT), str(BACKEND_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import backend.main as main_mod  # noqa: E402
from backend.pipeline.content_gate import ContentGateError  # noqa: E402

CHAPTER_1_ID = "b95f8fac-355e-4037-bc1f-2d3b2bf77140"
AUTH_USER_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"


def _mock_http_response(status_code: int = 200, payload=None) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = payload if payload is not None else []
    resp.text = json.dumps(payload) if payload is not None else ""
    return resp


@pytest.fixture()
def authed_client():
    main_mod.app.dependency_overrides[main_mod.get_current_user] = lambda: {
        "id": AUTH_USER_ID,
        "email": "student@example.com",
    }
    try:
        yield TestClient(main_mod.app)
    finally:
        main_mod.app.dependency_overrides.clear()


# ===========================================================================
# 1. Curriculum Boundary & 4-Layer Content Gate Enforcement
# ===========================================================================


class TestChapter1QuizBankFidelity:
    def test_bank_covers_all_4_blocks_and_all_8_specs_1_3_to_1_10(self):
        from backend.quiz_subsystem import CHAPTER1_QUIZ_BANK, validate_chapter1_quiz_bank

        assert len(CHAPTER1_QUIZ_BANK) == 12
        report = validate_chapter1_quiz_bank(fail_closed=True)
        assert report.passed is True
        assert len(report.violations) == 0

        covered_specs: set[str] = set()
        by_block: dict[int, int] = {}
        by_type: dict[str, int] = {}
        for q in CHAPTER1_QUIZ_BANK:
            covered_specs.update(q.spec_refs)
            by_block[q.block_index] = by_block.get(q.block_index, 0) + 1
            by_type[q.question_type] = by_type.get(q.question_type, 0) + 1
            assert "1.1" not in q.spec_refs
            assert "1.13" not in q.spec_refs

        assert covered_specs == {"1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10"}
        assert by_block == {1: 3, 2: 3, 3: 3, 4: 3}
        assert by_type["mcq"] >= 4
        assert by_type["calculation"] >= 5
        assert by_type.get("structured", 0) + by_type.get("practical_method", 0) >= 2

    def test_content_gate_fails_closed_on_50hz_or_slash_algebra_in_quiz_bank(self):
        from backend.pipeline.content_gate import validate_quiz_questions
        from backend.quiz_subsystem import CHAPTER1_QUIZ_BANK

        bad_50hz = replace(
            CHAPTER1_QUIZ_BANK[0],
            question_text="A toy car pulls tape through a 50 Hz ticker-timer.",
        )
        with pytest.raises(ContentGateError) as exc_50hz:
            validate_quiz_questions([bad_50hz], fail_closed=True)
        assert any(v.layer_name == "spec_boundary" for v in exc_50hz.value.report.violations)

        bad_slash = replace(
            CHAPTER1_QUIZ_BANK[1],
            model_solution="- **Speed:** Use v = s/t to compute speed.",
        )
        with pytest.raises(ContentGateError) as exc_slash:
            validate_quiz_questions([bad_slash], fail_closed=True)
        assert any(v.layer_name == "mark_scheme_precision" for v in exc_slash.value.report.violations)


# ===========================================================================
# 2. Catalog Endpoints & Pre-Submission Answer-Key Anti-Leakage
# ===========================================================================


class TestQuizCatalogAndLegacyQuestionEndpoint:
    def test_catalog_never_leaks_answer_keys_or_rubrics_pre_submission(self, authed_client: TestClient):
        resp = authed_client.get(f"/api/quiz/questions?chapter_id={CHAPTER_1_ID}")
        assert resp.status_code == 200
        body = resp.json()
        assert body["chapter_id"] == CHAPTER_1_ID
        assert body["count"] == 12
        assert body["total_marks"] > 20

        forbidden_keys = {
            "correct_option_id",
            "is_correct",
            "isCorrect",
            "numeric_target",
            "expected_value",
            "mark_scheme_points",
            "model_solution",
            "feedback",
        }
        for item in body["questions"]:
            assert forbidden_keys.isdisjoint(set(item.keys()))
            for opt in item.get("options") or []:
                assert forbidden_keys.isdisjoint(set(opt.keys()))

    def test_catalog_filters_by_block_spec_and_question_type(self, authed_client: TestClient):
        r_block = authed_client.get("/api/quiz/questions?block_index=2")
        assert r_block.status_code == 200
        assert r_block.json()["count"] == 3
        assert all(q["block_index"] == 2 for q in r_block.json()["questions"])

        r_spec = authed_client.get("/api/quiz/questions?spec_ref=1.5")
        assert r_spec.status_code == 200
        assert r_spec.json()["count"] >= 2
        assert all("1.5" in q["spec_refs"] for q in r_spec.json()["questions"])

        r_mcq = authed_client.get("/api/quiz/questions?question_type=mcq")
        assert r_mcq.status_code == 200
        assert r_mcq.json()["count"] >= 4
        assert all(q["question_type"] == "mcq" for q in r_mcq.json()["questions"])

    def test_legacy_get_question_serves_canonical_bank_with_dfrac(self, authed_client: TestClient):
        resp = authed_client.get("/api/question?question_index=5")
        assert resp.status_code == 200
        data = resp.json()
        assert data["question_index"] == 5
        assert data["question_id"] == "ch1-q05"
        assert data["max_score"] == 3
        assert r"\dfrac" in data["examiner_hint"] or r"\dfrac" in data["question_text"]
        assert "correct_option_id" not in data
        assert "model_solution" not in data


# ===========================================================================
# 3. Security, Deterministic Grading, Unified RAG Examiner & Circuit Breaker
# ===========================================================================


class TestDeepQuizGradingEngine:
    def test_grade_rejects_mismatched_student_id_with_403(self, authed_client: TestClient):
        resp = authed_client.post(
            "/api/grade",
            json={
                "student_id": "11111111-2222-3333-4444-555555555555",
                "question_id": "ch1-q01",
                "question_index": 1,
                "student_answer": "b",
                "max_score": 1,
                "question_text": "Ignored",
            },
        )
        assert resp.status_code == 403

    def test_mcq_grades_deterministically_without_llm_and_resists_max_score_tampering(
        self, authed_client: TestClient
    ):
        from backend.quiz_subsystem import CHAPTER1_QUIZ_BY_ID

        mcq = CHAPTER1_QUIZ_BY_ID["ch1-q01"]
        wrong_id = next(opt.id for opt in mcq.options if opt.id != mcq.correct_option_id)

        with (
            patch.object(main_mod, "_call_llm_with_fallback") as mock_llm,
            patch.object(main_mod.requests, "post", return_value=_mock_http_response(201, [{}])),
        ):
            r_ok = authed_client.post(
                "/api/grade",
                json={
                    "student_id": AUTH_USER_ID,
                    "chapter_id": CHAPTER_1_ID,
                    "question_id": "ch1-q01",
                    "question_index": 1,
                    "student_answer": mcq.correct_option_id.upper(),
                    # Maliciously inflated client fields MUST be ignored!
                    "max_score": 99,
                    "question_text": "What is 1 + 1?",
                },
            )
            assert r_ok.status_code == 200
            ok_data = r_ok.json()
            assert ok_data["marks_awarded"] == 1
            assert ok_data["total_marks"] == 1
            assert ok_data["grading_mode"] == "deterministic"
            assert ok_data["question_id"] == "ch1-q01"

            r_wrong = authed_client.post(
                "/api/grade",
                json={
                    "student_id": AUTH_USER_ID,
                    "chapter_id": CHAPTER_1_ID,
                    "question_id": "ch1-q01",
                    "question_index": 1,
                    "student_answer": wrong_id,
                    "max_score": 1,
                    "question_text": mcq.question_text,
                },
            )
            assert r_wrong.status_code == 200
            wrong_data = r_wrong.json()
            assert wrong_data["marks_awarded"] == 0
            assert wrong_data["total_marks"] == 1
            mock_llm.assert_not_called()

    def test_calculation_awards_full_marks_for_formula_conversion_and_unit(
        self, authed_client: TestClient
    ):
        # ch1-q02: s = 1.8 km = 1800 m, t = 2.5 min = 150 s => v = 1800 / 150 = 12 m/s (3 marks)
        with patch.object(main_mod.requests, "post", return_value=_mock_http_response(201, [{}])):
            resp = authed_client.post(
                "/api/grade",
                json={
                    "student_id": AUTH_USER_ID,
                    "chapter_id": CHAPTER_1_ID,
                    "question_id": "ch1-q02",
                    "question_index": 2,
                    "student_answer": (
                        "s = 1.8 km = 1800 m, t = 2.5 * 60 = 150 s. "
                        "v = s / t = 1800 / 150 = 12 m/s"
                    ),
                    "max_score": 3,
                    "question_text": "Server authoritative",
                },
            )
        assert resp.status_code == 200
        body = resp.json()
        assert body["marks_awarded"] == 3
        assert body["total_marks"] == 3
        assert len(body["criteria_breakdown"]) == 3
        assert all(c["awarded"] is True for c in body["criteria_breakdown"])

    def test_calculation_enforces_zero_leniency_a1_ceiling_on_wrong_number_or_missing_unit(
        self, authed_client: TestClient
    ):
        # Even if an LLM leniently claims 3/3, wrong final number (1.8 / 2.5 = 0.72 m/s) or
        # missing SI unit ("12") MUST withhold the final A1 accuracy mark!
        def _lenient_llm(*args, **kwargs):
            validator = kwargs.get("validator")
            raw = json.dumps(
                {
                    "marks_awarded": 3,
                    "total_marks": 3,
                    "explanation": "- **Awarded:** Full marks.",
                }
            )
            return (validator(raw) if validator else raw), "gemini-4-hydrogen"

        with (
            patch.object(main_mod, "_call_llm_with_fallback", side_effect=_lenient_llm),
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=[]),
            patch.object(main_mod.requests, "post", return_value=_mock_http_response(201, [{}])),
        ):
            r_wrong_num = authed_client.post(
                "/api/grade",
                json={
                    "student_id": AUTH_USER_ID,
                    "chapter_id": CHAPTER_1_ID,
                    "question_id": "ch1-q02",
                    "question_index": 2,
                    "student_answer": "v = s / t = 1.8 / 2.5 = 0.72 m/s",
                    "max_score": 3,
                    "question_text": "Server authoritative",
                },
            )
            assert r_wrong_num.status_code == 200
            assert r_wrong_num.json()["marks_awarded"] <= 1

            r_no_unit = authed_client.post(
                "/api/grade",
                json={
                    "student_id": AUTH_USER_ID,
                    "chapter_id": CHAPTER_1_ID,
                    "question_id": "ch1-q02",
                    "question_index": 2,
                    "student_answer": "s = 1800, t = 150, v = s / t = 1800 / 150 = 12",
                    "max_score": 3,
                    "question_text": "Server authoritative",
                },
            )
            assert r_no_unit.status_code == 200
            assert r_no_unit.json()["marks_awarded"] == 2

    def test_practical_method_uses_unified_rag_and_degrades_gracefully_on_llm_outage(
        self, authed_client: TestClient
    ):
        rag_chunks = [
            {
                "id": "prc-chunk-1",
                "chapter_id": CHAPTER_1_ID,
                "source_type": "practical",
                "chunk_type": "practical",
                "chunk_index": 0,
                "chunk_text": "[PRC-1.5] Measure distance with a metre ruler at eye level and time with light gates.",
                "source_refs": {"citation_id": "PRC-1.5"},
                "spec_refs": ["1.5"],
                "embedding_model": "nvidia/nemotron-3.5-embed-1b",
                "similarity": 0.91,
            }
        ]
        student_method = (
            "1. Measure distance s between two fiducial marks on the ramp using a metre ruler read at eye level. "
            "2. Release the toy car from rest at the same starting mark while keeping the ramp angle constant. "
            "3. Measure time t using light gates and a card strip (or a stopwatch). "
            "4. Repeat at least three times, discard anomalous readings, calculate mean time, and compute v = s / t."
        )

        # Case A: Unified RAG + AI Examiner succeeds
        def _examiner_llm(*args, **kwargs):
            validator = kwargs.get("validator")
            raw = json.dumps(
                {
                    "marks_awarded": 4,
                    "criteria_awarded": ["M1", "M2", "M3", "M4"],
                    "explanation": (
                        "- **Apparatus [PRC-1.5]:** Named metre ruler read at eye level and light gates.\n"
                        "- **Controls & Repeats:** Released from rest at constant ramp angle with 3 repeats, anomaly check, and mean."
                    ),
                }
            )
            return (validator(raw) if validator else raw), "gemini-4-hydrogen"

        with (
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=list(rag_chunks)) as mock_rag,
            patch.object(main_mod, "_call_llm_with_fallback", side_effect=_examiner_llm),
            patch.object(main_mod.requests, "post", return_value=_mock_http_response(201, [{}])),
        ):
            r_rag = authed_client.post(
                "/api/grade",
                json={
                    "student_id": AUTH_USER_ID,
                    "chapter_id": CHAPTER_1_ID,
                    "question_id": "ch1-q06",
                    "question_index": 6,
                    "student_answer": student_method,
                    "max_score": 4,
                    "question_text": "Describe a ramp method.",
                },
            )
        assert r_rag.status_code == 200
        rag_body = r_rag.json()
        assert rag_body["marks_awarded"] == 4
        assert rag_body["total_marks"] == 4
        assert rag_body["grading_mode"] == "rag_examiner"
        assert rag_body["model_used"] == "gemini-4-hydrogen"
        assert any(s["citation_label"] == "PRC-1.5" for s in rag_body["sources"])
        mock_rag.assert_called_once()
        assert mock_rag.call_args.kwargs.get("chapter_id") == CHAPTER_1_ID

        # Case B: Upstream LLM outage -> deterministic circuit-breaker fallback
        with (
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=list(rag_chunks)),
            patch.object(
                main_mod,
                "_call_llm_with_fallback",
                side_effect=HTTPException(status_code=502, detail="AI unavailable"),
            ),
            patch.object(main_mod.requests, "post", return_value=_mock_http_response(201, [{}])),
        ):
            r_fb = authed_client.post(
                "/api/grade",
                json={
                    "student_id": AUTH_USER_ID,
                    "chapter_id": CHAPTER_1_ID,
                    "question_id": "ch1-q06",
                    "question_index": 6,
                    "student_answer": student_method,
                    "max_score": 4,
                    "question_text": "Describe a ramp method.",
                },
            )
        assert r_fb.status_code == 200
        fb_body = r_fb.json()
        assert fb_body["grading_mode"] == "deterministic_fallback"
        assert fb_body["marks_awarded"] == 4


# ===========================================================================
# 4. Server-Side Attempt Persistence & Tutor Quiz-Mode Grounding
# ===========================================================================


class TestQuizAttemptsPersistenceAndTutorGrounding:
    def test_persists_attempt_with_legacy_schema_fallback_and_lists_owner_attempts(
        self, authed_client: TestClient
    ):
        post_calls: list[dict] = []

        def _fake_post(url, headers=None, json=None, timeout=None):
            post_calls.append(json)
            if len(post_calls) == 1:
                # Simulate pre-mig_9 PostgREST PGRST204 missing column error
                return _mock_http_response(400, {"code": "PGRST204", "message": "Column chapter_id not found"})
            return _mock_http_response(201, [{"id": "att-1"}])

        with (
            patch.object(main_mod, "SUPABASE_URL", "https://example.supabase.co"),
            patch.object(main_mod, "SUPABASE_KEY", "service-secret"),
            patch.object(main_mod.requests, "post", side_effect=_fake_post),
        ):
            resp = authed_client.post(
                "/api/grade",
                json={
                    "student_id": AUTH_USER_ID,
                    "chapter_id": CHAPTER_1_ID,
                    "question_id": "ch1-q04",
                    "question_index": 4,
                    "student_answer": "a",
                    "max_score": 1,
                    "question_text": "Light gates",
                },
            )
        assert resp.status_code == 200
        assert resp.json()["attempt_saved"] is True
        assert len(post_calls) == 2
        assert post_calls[1]["student_id"] == AUTH_USER_ID
        assert "chapter_id" not in post_calls[1]
        assert post_calls[1]["resource_id"] is not None

        get_params_captured: list[dict] = []

        def _fake_get(url, headers=None, params=None, timeout=None):
            get_params_captured.append(dict(params or {}))
            return _mock_http_response(
                200,
                [
                    {
                        "id": "att-1",
                        "student_id": AUTH_USER_ID,
                        "question_id": "ch1-q04",
                        "question_index": 4,
                        "score": 1,
                        "max_score": 1,
                        "created_at": "2026-12-13T07:00:00Z",
                    }
                ],
            )

        with (
            patch.object(main_mod, "SUPABASE_URL", "https://example.supabase.co"),
            patch.object(main_mod, "SUPABASE_KEY", "service-secret"),
            patch.object(main_mod.requests, "get", side_effect=_fake_get),
        ):
            r_list = authed_client.get(f"/api/quiz/attempts?chapter_id={CHAPTER_1_ID}")
        assert r_list.status_code == 200
        assert r_list.json()["count"] == 1
        assert get_params_captured[0]["student_id"] == f"eq.{AUTH_USER_ID}"

    def test_tutor_grounds_quiz_mode_interactive_state_from_server_bank(
        self, authed_client: TestClient
    ):
        captured_prompts: list[str] = []

        def _fake_llm(history, student_prompt, system_prompt, **kwargs):
            captured_prompts.append(system_prompt)
            return (
                "Let's check the ramp setup together [EQ-CH1-01].\n"
                "- **Distance:** Which instrument measures distance $s$ between the marks?\n"
                "What error do light gates remove?",
                "gemini-4-hydrogen",
            )

        with (
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=[]),
            patch.object(main_mod, "_enrich_chunks_with_resource_meta"),
            patch.object(main_mod, "_call_llm_with_fallback", side_effect=_fake_llm),
        ):
            resp = authed_client.post(
                "/api/tutor",
                json={
                    "student_prompt": "Can you give me a small nudge on this quiz question?",
                    "learning_context": {
                        "chapter_id": CHAPTER_1_ID,
                        "interactive_state": {
                            "mode": "quiz",
                            "spec_refs": ["1.5"],
                            "formula_ref": "ch1.average_speed",
                            "quiz": {
                                "question_id": "ch1-q06",
                                "question_index": 6,
                                "question_type": "practical_method",
                                "max_score": 4,
                                "attempt_count": 1,
                                "hint_level": 1,
                            },
                        },
                    },
                },
            )
        assert resp.status_code == 200
        assert len(captured_prompts) == 1
        assert "ch1-q06" in captured_prompts[0]
        assert "never reveal the final answer" in captured_prompts[0].lower()
