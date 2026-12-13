"""Track 3 Shallow-Module Deletion-Test Audit & Module-Depth Boundary Tests (ADR-0007).

Enforces Ousterhout's Shallow-Module Deletion-Test Audit across EDUVLE:
  1. Verifies zero-caller shallow wrappers, duplicate legacy runtimes, and starter
     boilerplate files remain deleted from the repository.
  2. Verifies legacy full-JSON context dump (`fetch_forces_and_motion_data` and
     `TARGET_RESOURCE_ID`) is eliminated from `backend/main.py` in favor of
     `backend/quiz_subsystem.py` + Unified RAG.
  3. Verifies `backend.quiz_subsystem` exposes a narrow public interface (`__all__`)
     encapsulating deep Chapter 1 assessment invariants.
  4. Verifies FastAPI attaches defense-in-depth HTTP security headers on responses.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
for _p in (str(REPO_ROOT), str(BACKEND_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import backend.main as main_mod  # noqa: E402


PRUNED_SHALLOW_OR_DEAD_PATHS: tuple[str, ...] = (
    "backend/server.js",
    "backend/package.json",
    "backend/package-lock.json",
    "backend/resource_ingestion.py",
    "scripts/ingest_pipeline.js",
    "frontend/src/components/Sidebar.jsx",
    "frontend/src/components/NoiseOverlay.jsx",
    "frontend/src/App.css",
    "frontend/src/assets/react.svg",
    "frontend/src/assets/vite.svg",
)


class TestShallowModuleDeletionAudit:
    @pytest.mark.parametrize("rel_path", PRUNED_SHALLOW_OR_DEAD_PATHS)
    def test_failed_deletion_test_module_is_removed(self, rel_path: str):
        target = REPO_ROOT / Path(rel_path)
        assert not target.exists(), (
            f"Shallow/dead module '{rel_path}' failed the Deletion Test (ADR-0007) "
            f"and must remain deleted."
        )

    def test_legacy_full_json_grading_dump_removed_from_main(self):
        assert not hasattr(main_mod, "fetch_forces_and_motion_data"), (
            "fetch_forces_and_motion_data() is a shallow full-JSON dump; "
            "/api/grade must delegate to backend.quiz_subsystem + Unified RAG."
        )
        assert not hasattr(main_mod, "TARGET_RESOURCE_ID"), (
            "Hardcoded TARGET_RESOURCE_ID singleton must be removed from backend/main.py."
        )

    def test_deep_quiz_subsystem_exposes_narrow_interface_hiding_rich_domain(self):
        import backend.quiz_subsystem as qs

        assert hasattr(qs, "__all__"), "quiz_subsystem must define an explicit narrow __all__."
        assert 5 <= len(qs.__all__) <= 10, (
            f"Deep module should expose a narrow interface (5..10 exports), got {len(qs.__all__)}: {qs.__all__}"
        )
        catalog = qs.get_chapter_quiz_catalog()
        assert len(catalog["questions"]) == 12


class TestFastApiSecurityHeaders:
    def test_health_and_api_responses_carry_security_headers(self):
        main_mod.app.dependency_overrides[main_mod.get_current_user] = lambda: {
            "id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
            "email": "student@example.com",
        }
        try:
            client = TestClient(main_mod.app)
            health_resp = client.get("/health")
            assert health_resp.status_code == 200
            assert health_resp.headers.get("X-Content-Type-Options") == "nosniff"
            assert health_resp.headers.get("X-Frame-Options") == "DENY"
            assert health_resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
            assert "camera=()" in (health_resp.headers.get("Permissions-Policy") or "")

            api_resp = client.get("/api/quiz/questions")
            assert api_resp.status_code == 200
            assert api_resp.headers.get("X-Content-Type-Options") == "nosniff"
            assert api_resp.headers.get("Cache-Control") == "no-store"
        finally:
            main_mod.app.dependency_overrides.clear()
