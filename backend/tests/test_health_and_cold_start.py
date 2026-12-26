"""Cold-start hardening tests for GET/HEAD /health and /api/tutor error mapping.

Covers:
  - GET and HEAD /health return HTTP 200 with zero DB/LLM/network work and
    defense-in-depth security headers.
  - /api/tutor maps provider timeouts to clean HTTP 504 and exhausted or
    unconfigured providers to HTTP 503, without leaking keys or stack traces.
  - /api/tutor, /api/grade, /api/search and /api/search/hybrid stay strictly
    authenticated (HTTP 401 reserved for auth failures).
"""
from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

_REPO_ROOT = Path(__file__).resolve().parents[2]
_BACKEND_DIR = _REPO_ROOT / "backend"
for _p in (str(_REPO_ROOT), str(_BACKEND_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import backend.main as main_mod  # noqa: E402

HEALTH_PAYLOAD = {"status": "OK", "message": "FastAPI Backend is running"}


@pytest.fixture()
def authed_client():
    main_mod.app.dependency_overrides[main_mod.get_current_user] = lambda: {
        "id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        "email": "student@example.com",
    }
    try:
        yield TestClient(main_mod.app)
    finally:
        main_mod.app.dependency_overrides.clear()


@pytest.fixture()
def anon_client():
    main_mod.app.dependency_overrides.clear()
    return TestClient(main_mod.app)


class TestHealthEndpoint:
    def test_get_health_returns_200_payload_without_db_or_llm_work(self, anon_client):
        with (
            patch.object(main_mod, "_call_llm_with_fallback") as mock_llm,
            patch.object(main_mod, "_retrieve_relevant_chunks") as mock_rag,
            patch.object(main_mod.requests, "get") as mock_get,
            patch.object(main_mod.requests, "post") as mock_post,
        ):
            resp = anon_client.get("/health")

        assert resp.status_code == 200
        assert resp.json() == HEALTH_PAYLOAD
        assert resp.headers.get("X-Content-Type-Options") == "nosniff"
        assert resp.headers.get("X-Frame-Options") == "DENY"
        assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
        assert "camera=()" in (resp.headers.get("Permissions-Policy") or "")
        mock_llm.assert_not_called()
        mock_rag.assert_not_called()
        mock_get.assert_not_called()
        mock_post.assert_not_called()

    def test_head_health_returns_200_empty_body_and_security_headers(self, anon_client):
        resp = anon_client.head("/health")
        assert resp.status_code == 200
        assert resp.content == b""
        assert resp.headers.get("X-Content-Type-Options") == "nosniff"
        assert resp.headers.get("X-Frame-Options") == "DENY"
        assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"

    def test_health_response_contains_no_sensitive_configuration(self, anon_client):
        body = anon_client.get("/health").text.lower()
        for token in (
            "supabase",
            "database",
            "api_key",
            "secret",
            "token",
            "gemini",
            "nvidia",
            "opencode",
        ):
            assert token not in body


class TestTutorFailureMapping:
    def test_tutor_provider_timeout_maps_to_clean_504(self, authed_client):
        with (
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=[]),
            patch.object(main_mod, "_enrich_chunks_with_resource_meta"),
            patch.object(
                main_mod,
                "_call_llm_with_fallback",
                side_effect=TimeoutError("upstream timed out key=AIzaFakeSecretTutorTimeout"),
            ),
        ):
            resp = authed_client.post(
                "/api/tutor",
                json={"student_prompt": "Explain speed."},
            )

        assert resp.status_code == 504
        assert resp.json() == {"detail": main_mod.llm_router.LLM_TIMEOUT_DETAIL}
        assert "AIza" not in resp.text
        assert "Traceback" not in resp.text

    def test_tutor_all_providers_unavailable_maps_to_clean_503(self, authed_client):
        with (
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=[]),
            patch.object(main_mod, "_enrich_chunks_with_resource_meta"),
            patch.object(
                main_mod,
                "_call_llm_with_fallback",
                side_effect=RuntimeError("upstream down nvapi-FakeSecretTutorDown"),
            ),
        ):
            resp = authed_client.post(
                "/api/tutor",
                json={"student_prompt": "Explain velocity."},
            )

        assert resp.status_code == 503
        assert resp.json() == {"detail": main_mod.llm_router.LLM_UNAVAILABLE_DETAIL}
        assert "nvapi" not in resp.text
        assert "Traceback" not in resp.text

    def test_tutor_router_504_http_exception_is_preserved(self, authed_client):
        with (
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=[]),
            patch.object(main_mod, "_enrich_chunks_with_resource_meta"),
            patch.object(
                main_mod,
                "_call_llm_with_fallback",
                side_effect=HTTPException(
                    status_code=504, detail=main_mod.llm_router.LLM_TIMEOUT_DETAIL
                ),
            ),
        ):
            resp = authed_client.post(
                "/api/tutor",
                json={"student_prompt": "Explain displacement."},
            )
        assert resp.status_code == 504
        assert resp.json() == {"detail": main_mod.llm_router.LLM_TIMEOUT_DETAIL}

    def test_tutor_retrieval_embedding_timeout_maps_to_clean_504(self, authed_client):
        with patch.object(
            main_mod,
            "_retrieve_relevant_chunks",
            side_effect=TimeoutError("embedding timed out key=AIzaFakeSecretEmbedTimeout"),
        ):
            resp = authed_client.post(
                "/api/tutor",
                json={"student_prompt": "Explain acceleration."},
            )

        assert resp.status_code == 504
        assert resp.json() == {"detail": main_mod.llm_router.LLM_TIMEOUT_DETAIL}
        assert "AIza" not in resp.text
        assert "Traceback" not in resp.text

    def test_tutor_router_503_http_exception_is_preserved(self, authed_client):
        with (
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=[]),
            patch.object(main_mod, "_enrich_chunks_with_resource_meta"),
            patch.object(
                main_mod,
                "_call_llm_with_fallback",
                side_effect=HTTPException(
                    status_code=503, detail=main_mod.llm_router.LLM_UNAVAILABLE_DETAIL
                ),
            ),
        ):
            resp = authed_client.post(
                "/api/tutor",
                json={"student_prompt": "Explain displacement."},
            )
        assert resp.status_code == 503

    def test_tutor_with_no_providers_configured_returns_clean_503(self, authed_client):
        with (
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=[]),
            patch.object(main_mod, "_enrich_chunks_with_resource_meta"),
            patch.object(main_mod, "gemini_client", None),
            patch.object(main_mod, "nvidia_client", None),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            resp = authed_client.post("/api/tutor", json={"student_prompt": "Hi"})
        assert resp.status_code == 503
        assert resp.json() == {"detail": "AI service is not configured."}
        assert "Traceback" not in resp.text

    @pytest.mark.parametrize(
        ("method", "path", "payload"),
        [
            ("post", "/api/tutor", {"student_prompt": "Hello"}),
            ("post", "/api/grade", {}),
            ("post", "/api/search", {}),
            ("post", "/api/search/hybrid", {}),
        ],
    )
    def test_protected_routes_reject_unauthenticated_requests(
        self, anon_client, method, path, payload
    ):
        with patch.object(main_mod, "_call_llm_with_fallback") as mock_llm:
            resp = getattr(anon_client, method)(path, json=payload)
        assert resp.status_code == 401
        assert resp.json().get("detail") == "Not authenticated"
        mock_llm.assert_not_called()
