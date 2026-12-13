# ADR-0007: Shallow-Module Deletion-Test Audit and Deep Quiz Subsystem

- **Status:** Accepted
- **Date:** 2026-12-13
- **Tracking Issue:** `#35`

## Decision

1. **Enforce Ousterhout Module Depth & Deletion-Test Hygiene:** Eliminate zero-caller shallow wrappers, duplicate legacy runtimes, and ungrounded full-JSON dumps across `backend/`, `scripts/`, and `frontend/src/` (`backend/server.js`, `backend/package.json`, `backend/package-lock.json`, `backend/resource_ingestion.py`, `scripts/ingest_pipeline.js`, `frontend/src/components/Sidebar.jsx`, `frontend/src/components/NoiseOverlay.jsx`, `frontend/src/App.css`, `frontend/src/assets/react.svg`, `frontend/src/assets/vite.svg`, and `fetch_forces_and_motion_data` / `TARGET_RESOURCE_ID` in `backend/main.py`). Enforce these boundaries automatically via `backend/tests/test_track3_shallow_module_audit.py`.
2. **Encapsulate Assessment in One Deep Quiz Subsystem (`backend/quiz_subsystem.py`):** Expose a narrow server-authoritative interface (`get_chapter_quiz_catalog`, `get_single_quiz_question`, `resolve_quiz_question_for_tutor`, `grade_quiz_submission`, `list_student_quiz_attempts`, `validate_chapter1_quiz_bank`) that hides:
   - A 12-question Edexcel 4PH1/4XPH1 Chapter 1 exam bank covering all 8 specification points (`1.3–1.10`) across `mcq`, `calculation`, and `structured` / `practical_method` archetypes, verified fail-closed by `backend/pipeline/content_gate.py` ([ADR-0005](./0005-strict-specification-boundary.md), [ADR-0006](./0006-student-scannability-standard.md)).
   - Pre-submission anti-leakage (never transmitting answer keys, numeric targets, or mark-scheme rubrics in catalog responses) and server-side rubric authority (ignoring client-tampered `max_score` or `question_text` on canonical bank items).
   - Two-tier hybrid marking: sub-5ms deterministic grading for `mcq` and clear numeric-with-SI-unit working, plus Unified RAG (`match_chapter_chunks`) AI Examiner rubric evaluation clamped by a zero-leniency deterministic numerical/unit A1 ceiling and backed by a deterministic multi-criterion circuit-breaker fallback when upstream LLMs are unavailable.
   - Server-authoritative persistence into RLS-hardened `public.quiz_attempts` (`migrations/mig_9_deep_quiz_attempts_hardening.sql`) and live `InteractiveState` (`mode="quiz"`) Socratic grounding in `/api/tutor`.

## Considered Options

- **Keep legacy Express `server.js`, unreferenced VLE components, and full-JSON `/api/grade` alongside FastAPI:** Rejected because dead/shallow modules widen the attack and maintenance surface (unauthenticated `/api/chat`, client-writable `quiz_attempts` scores, and ~8 KB full-JSON prompt bloat without Unified RAG citations).
- **Pure LLM-only grading without deterministic physics verification or fallback:** Rejected because LLMs alone add unnecessary latency on 1-mark MCQs, can hallucinate arithmetic leniency on Edexcel A1 accuracy marks, and fail hard during upstream provider outages.
- **Client-side quiz marking with answer keys bundled in frontend JS:** Rejected because shipping answer keys and writing scores directly from the browser allows trivial DevTools answer inspection and score tampering.
