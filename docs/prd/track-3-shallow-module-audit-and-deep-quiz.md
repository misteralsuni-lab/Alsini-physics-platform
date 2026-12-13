# PRD: Track 3 — Shallow-Module Deletion-Test Audit & Deep Quiz Subsystem (Chapter 1)

- **Tracking Issue:** [#35](https://github.com/misteralsuni-lab/Alsini-physics-platform/issues/35)
- **Parent Vertical Slice PRD:** [chapter-1-vertical-slice.md](./chapter-1-vertical-slice.md)
- **Architecture Decision Records:** [ADR-0005](../adr/0005-strict-specification-boundary.md), [ADR-0006](../adr/0006-student-scannability-standard.md), [ADR-0007](../adr/0007-shallow-module-audit-and-deep-quiz-subsystem.md)
- **Visual & Accessibility Standards:** [DESIGN.md](../../DESIGN.md), Modern Web Guidance (`forms`, `accessibility`, `security`)

---

## 1. Shallow-Module Deletion-Test Audit Matrix

Every repository module was evaluated against John Ousterhout's depth metric (*encapsulated domain functionality ÷ public interface complexity*) and the **Deletion Test** (*does removing or collapsing the module eliminate interface/security/maintenance cost without losing active capability?*):

| Module / Symbol | Audit Finding | Verdict |
|---|---|---|
| `backend/server.js`, `backend/package.json`, `backend/package-lock.json` | 90-line legacy Express port-5000 wrapper exposing unauthenticated `/api/chat` via deprecated `@google/generative-ai`; 0 callers | **DELETE** |
| `backend/resource_ingestion.py` | 65-line dead script calling deprecated `gemini-2.0-flash` and overwriting `resources.content` directly; 0 callers | **DELETE** |
| `scripts/ingest_pipeline.js` | Dead MinerU mock script that silently inserts placeholder rows into live `resources`/`activities` on HTTP 404; 0 callers | **DELETE** |
| `frontend/src/components/Sidebar.jsx` | 205-line pre-Studio legacy sidebar superseded by `StudioShell` + `IconRail` + `InnerSideMenu`; 0 callers | **DELETE** |
| `frontend/src/components/NoiseOverlay.jsx` | 14-line unused decorative SVG turbulence filter violating `DESIGN.md` Rule #8; 0 callers | **DELETE** |
| `frontend/src/App.css`, `frontend/src/assets/react.svg`, `frontend/src/assets/vite.svg` | Unreferenced Vite starter scaffold artifacts; 0 callers | **DELETE** |
| `fetch_forces_and_motion_data()` + `TARGET_RESOURCE_ID` in `backend/main.py` | Shallow hardcoded full-JSON dump bypassing Unified RAG and `content_gate.py` | **COLLAPSE & DELETE** (replaced by `backend/quiz_subsystem.py` + Unified RAG) |
| `GET /api/question` + `POST /api/grade` in `backend/main.py` | 13-line single-question stub + client-trusting grader | **DEEPEN** into `backend/quiz_subsystem.py` |
| `frontend/src/components/QuizEngine.jsx` | Legacy pre-Studio single-question card with client-side DB writes, hardcoded `"Graded by Llama-3.3-70b-instruct"` badge, and `GraphDraw JSON` placeholder | **DEEPEN & MODERNIZE** (`QuizEngine.jsx` + `chapter1QuizLogic.js`) |
| `backend/chapter_context.py`, `backend/pipeline/content_gate.py`, `backend/pipeline/marp_parser.py`, `backend/pipeline/chapter1_unified_ingestion.py` | Narrow interfaces encapsulating strict telemetry schemas, 4-layer Content Gate, and deterministic UUIDv5 Unified RAG ingestion | **KEEP & EXTEND** (`QuizTelemetry`, `validate_quiz_bank`) |

---

## 2. Deep Quiz Subsystem Specification (Edexcel 4PH1/4XPH1 Specs `1.3–1.10`)

### 2.1 Question Bank Coverage & Boundary Guarantees
- **12 Canonical Questions** (`ch1-q01` through `ch1-q12`), **3 per Learning Block**, covering **all 8 Chapter 1 specs (`1.3–1.10`)**:
  - **Block 1 (`1.3`, `1.4`):** `ch1-q01` (`mcq`, curved $d\text{-}t$ gradient), `ch1-q02` (`calculation`, $v = \dfrac{s}{t}$ with SI conversion), `ch1-q03` (`structured`, $d\text{-}t$ slope vs. horizontal interpretation).
  - **Block 2 (`1.5`, `1.6`):** `ch1-q04` (`mcq`, light gates + card strip removing reaction-time error), `ch1-q05` (`calculation`, $a = \dfrac{v - u}{t}$ from rest), `ch1-q06` (`practical_method`, 4-mark Spec `1.5` ramp investigation method).
  - **Block 3 (`1.7`, `1.8`, `1.9`):** `ch1-q07` (`mcq`, horizontal $v\text{-}t$ line above zero = constant velocity), `ch1-q08` (`calculation`, $v\text{-}t$ gradient deceleration), `ch1-q09` (`calculation`, composite triangle + rectangle $v\text{-}t$ area).
  - **Block 4 (`1.10`):** `ch1-q10` (`mcq`, rearranging $v^2 = u^2 + 2as$ for $s$), `ch1-q11` (`calculation`, braking distance $s = \dfrac{v^2 - u^2}{2a}$), `ch1-q12` (`calculation`, final speed $v = \sqrt{u^2 + 2as}$).
- **Fail-Closed Content Gate:** Validated across all 4 layers of `backend/pipeline/content_gate.py` (zero `1.1`/`1.13`, zero `50 Hz`/`Hz`/`frequency`/`ticker-timer`/Ch. 2 forces, 100% stacked `\dfrac` LaTeX, scannable bullet/paragraph caps, zero XSS or prompt-injection sinks).

### 2.2 Server-Authoritative Grading & Security Architecture
- **Pre-Submission Key Protection:** `GET /api/quiz/questions` and `GET /api/question` strip `correct_option_id`, `numeric_target`, `mark_scheme_points`, and `model_solution`.
- **Tamper-Proof Rubric Resolution:** `POST /api/grade` verifies `student_id == authenticated_user.id` (`403` on mismatch) and resolves `max_score`, `question_text`, and `mark_scheme_points` strictly from the server-owned `CHAPTER1_QUIZ_BANK` whenever `question_id` (or Chapter 1 `question_index`) matches.
- **Hybrid Two-Tier Marking + Circuit-Breaker Degradation:**
  - `mcq`: Instant deterministic server-side evaluation (`<1 ms`) with distractor-specific misconception diagnostics.
  - `calculation`: Deterministic physics parser checks formula (`M1`), SI conversion/substitution (`M2`), and exact numerical value + required SI unit (`A1`). Even when Unified RAG + LLM evaluates unconventional algebraic steps, the deterministic `A1` numerical + SI-unit check acts as an unbypassable ceiling (never awarding `A1` for wrong numbers or missing units). Falls back deterministically if all LLM tiers fail.
  - `structured` / `practical_method`: Unified RAG (`match_chapter_chunks`) + AI Examiner rubric grading returning per-criterion breakdown and scannable bullets, with deterministic concept-group rubric fallback on upstream LLM outage.
- **Database Schema (`migrations/mig_9_deep_quiz_attempts_hardening.sql`):** Non-destructively extends `public.quiz_attempts` (`chapter_id`, `question_id`, `spec_refs`, `grading_mode`, `criteria_breakdown`, nullable `resource_id`), adds `(student_id, chapter_id, created_at DESC)` composite index, and hardens RLS.
- **HTTP Security Headers:** FastAPI attaches `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `Cache-Control: no-store` on `/api/*`.

---

## 3. Verification Plan

### Automated Red-Green-Refactor & Security Checks
- **Backend Unit & Integration Tests (`pytest backend/tests/ -q`):**
  - `test_track3_shallow_module_audit.py` — verifies removal of dead/shallow modules, removal of `fetch_forces_and_motion_data`, and presence of FastAPI HTTP security headers.
  - `test_mig_9_quiz_schema.py` — verifies non-destructive idempotent DDL, indexes, constraints, and owner-scoped RLS on `public.quiz_attempts`.
  - `test_quiz_subsystem.py` — verifies 4-layer Content Gate across all 12 questions, answer-key non-leakage, IDOR `403` protection, tamper-proof `max_score` enforcement, deterministic MCQ/numeric/unit grading, Unified RAG AI Examiner rubric grading, deterministic circuit-breaker fallback, server-side `quiz_attempts` persistence, and `/api/tutor` `mode="quiz"` grounding.
- **Frontend Unit Tests (`node --test frontend/src/lib/*.test.js`):**
  - `chapter1QuizLogic.test.js` — verifies pure filtering, draft preservation, mastery summaries, `InteractiveState` (`mode: 'quiz'`) builder, validation timing rules, and Student vs. Teacher/Dev Mode provenance formatting.
- **Static & Production Build Checks:**
  - `python backend/pipeline/content_gate.py --check-quiz-bank --json` (`0` violations)
  - `npm run lint -- --max-warnings=0` (`0` errors, `0` warnings)
  - `npm run build` (`0` errors)
