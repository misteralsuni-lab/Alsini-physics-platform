# EDUVLE Active Engineering & Curriculum Standards

This document is the single authoritative index of EDUVLE's automated repository guardrails. All checks below fail closed in pre-commit hooks and GitHub Actions CI.

## Fast Feedback Commands

- **Pre-commit / fast local loop (~5s):** `node scripts/guardrails.mjs --fast`
- **Full local verification (includes backend pytest):** `node scripts/guardrails.mjs --full`
- **Install versioned Git pre-commit hook:** `node scripts/install-hooks.mjs`
- **Frontend lint, module boundaries & unit tests:** `npm --prefix frontend run lint`, `npm --prefix frontend run lint:boundaries`, and `npm --prefix frontend run test:unit`
- **Agent browser verification protocol:** [docs/AGENT_BROWSER.md](./AGENT_BROWSER.md)
- **Backend Content Gate CLI:** `py backend/pipeline/content_gate.py --source content/lessons/G9-T1-W1-movement-and-position-slides.md`

## Enforced Guardrails Matrix

| Regression Class | Automated Enforcer | Scope & Policy |
|---|---|---|
| **ADR-0005 Spec-Boundary Leaks** (`50 Hz`, `Hz`, `frequency`, `ticker-timer`, future-unit physics) | `eduvle/no-adr0005-leaks` (ESLint) + `content_gate.py` Layer 1 | Zero future-unit terms in student UI, Marp copy, or RAG chunks; teacher notes allowed only in Teacher/Dev Mode. |
| **ADR-0006 Em Dashes & Scannability** | `eduvle/no-student-em-dash` (ESLint) + `content_gate.py` `L3-EM-DASH` | Zero Unicode em dashes (`—`) in student copy; $\le 35$-word paragraphs, bold-anchor bullets, stacked `\dfrac`. |
| **AuthZ & Privilege Escalation** | `eduvle/no-user-metadata-authz` + `checkBackendSecurity` | Never read `user_metadata` for roles; use `app_metadata.role` via `authHelpers.js`. |
| **XSS & Unsafe DOM Sinks** | `eduvle/no-unsafe-dom-sink` + core `no-eval` / `no-script-url` | Zero `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, `eval`, or `javascript:` URIs. |
| **Secrets & Deployment Hygiene** | `eduvle/no-client-secrets` + `checkTrackedArtifactsAndSecrets` | Zero client server-keys, raw tokens, tracked `.env` / `.vercel` / `inputs/edexcel/`; `render.yaml` secrets use `sync: false`. |
| **Backend URL & CORS Hardening** | `eduvle/no-hardcoded-backend-url` + `checkBackendSecurity` | Use `API_BASE` from `src/lib/apiClient.js`; never set wildcard `allow_origins=["*"]` or omit `safe_error_middleware` / `HTTPBearer`. |
| **Frontend Module Boundaries** | `dependency-cruiser` (`frontend/.dependency-cruiser.cjs`) + `checkFrontendModuleBoundaries` | Zero circular imports in `frontend/src/`; non-hook `src/lib/**` cannot import React/Three/UI; `three` restricted to lazy 3D labs (`RampBench3D*`); `src/components/**` cannot import `src/pages/**`; production code cannot import `dev/` or `*.test.*`. |
| **Backend Import Boundaries** | `checkBackendImportBoundaries` (Python AST) | `backend/pipeline/**` cannot import `backend.main`; `backend/main.py` must use `backend.quiz_subsystem` rather than private quiz internals. |
| **Bloated & Shallow Files** | `eduvle/no-bloated-or-shallow-file` + `checkFileSizeRatchetAndShallowFiles` | New files: FE $\le 500$ lines (tests $\le 600$), BE $\le 600$ (tests $\le 800$), ADRs $\le 60$, `AGENTS.md` $\le 150$. Pre-existing oversized files are capped by `scripts/guardrails-baseline.json` (ratchet down only). Zero 1-export pass-through wrappers or stub `.py` files. |
| **Stale Artifacts & Doc Sprawl** | `checkStandardsHygiene` + `checkTrackedArtifactsAndSecrets` | No `dbg*.mjs`, `build-log.txt`, or unarchived root/top-level `HANDOFF_SESSION_*.md` / `docs/gemini.md`. |

## Active ADRs & Archives

- [ADR-0001: Marp Single Authoring Source](./adr/0001-marp-single-authoring-source.md)
- [ADR-0002: Direct Context & Model-Tagged RAG](./adr/0002-direct-context-and-model-tagged-rag.md)
- [ADR-0003: Calm XP on Student Block Progress](./adr/0003-calm-xp-on-student-block-progress.md)
- [ADR-0004: Client-Side Physics Sim & VMR Debrief](./adr/0004-client-side-physics-sim-and-vmr-debrief.md)
- [ADR-0005: Strict Specification-Boundary Fidelity](./adr/0005-strict-specification-boundary.md)
- [ADR-0006: Student Scannability Standard](./adr/0006-student-scannability-standard.md)
- Historical session handoffs and forensic reports are preserved in `docs/archive/` for audit reference only and are superseded by this document.
