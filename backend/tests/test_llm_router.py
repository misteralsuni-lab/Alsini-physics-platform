"""Mocked unit & integration tests for the EDUVLE AI Tutor LLM router.

Verifies the Gemini 4 Hydrogen primary -> latest Gemini fallbacks ->
NVIDIA NIM -> optional OpenCode Zen fallback chain, Gemini 4 / 3.8
breaking-change compliance, secret redaction, and absence of deprecated
`gemini-2.5-*` or `google-generativeai` references. Zero live network calls.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

_REPO_ROOT = Path(__file__).resolve().parents[2]
_BACKEND_DIR = _REPO_ROOT / "backend"
for _p in (str(_REPO_ROOT), str(_BACKEND_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import backend.main as main_mod  # noqa: E402


@pytest.fixture()
def authed_client():
    """FastAPI TestClient with Supabase auth dependency overridden."""
    main_mod.app.dependency_overrides[main_mod.get_current_user] = lambda: {
        "id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        "email": "student@example.com",
    }
    try:
        yield TestClient(main_mod.app)
    finally:
        main_mod.app.dependency_overrides.clear()


def _make_openai_client(call_log: list[tuple[str, dict]], outcomes: dict[str, object]) -> MagicMock:
    """Create a mocked OpenAI-compatible client recording model calls."""
    client = MagicMock()

    def _create(**kwargs):
        model = kwargs["model"]
        call_log.append(("openai", {"model": model, **kwargs}))
        outcome = outcomes.get(model)
        if isinstance(outcome, BaseException):
            raise outcome
        text = outcome if isinstance(outcome, str) else f"Reply from {model}"
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=text))]
        )

    client.chat.completions.create.side_effect = _create
    return client


def _make_gemini_client(call_log: list[tuple[str, dict]], outcomes: dict[str, object]) -> MagicMock:
    """Create a mocked google-genai client recording generate_content calls."""
    client = MagicMock()

    def _generate_content(*, model, contents, config):
        call_log.append(
            ("gemini", {"model": model, "contents": contents, "config": config})
        )
        outcome = outcomes.get(model)
        if isinstance(outcome, BaseException):
            raise outcome
        text = outcome if isinstance(outcome, str) else f"Reply from {model}"
        return SimpleNamespace(text=text)

    client.models.generate_content.side_effect = _generate_content
    return client


class TestRouterDefaultsAndDeprecationAudit:
    def test_default_model_constants_match_non_deprecated_spec(self):
        assert main_mod.GEMINI_CHAT_MODEL == "gemini-4-hydrogen"
        assert main_mod.GEMINI_THINKING_LEVEL == "medium"
        assert main_mod.GEMINI_FALLBACK_MODEL == "gemini-3.8-flash"
        assert main_mod.GEMINI_LITE_FALLBACK_MODEL == "gemini-3.5-flash-lite"
        assert main_mod.NVIDIA_CHAT_MODEL == "nvidia/nemotron-3.5-super-vl-120b-a12b"
        assert main_mod.NVIDIA_FALLBACK_CHAT_MODEL == "nvidia/nemotron-3.5-bolt-e4b"
        assert main_mod.OPENCODE_ZEN_MODEL == "deepseek-v4.1-flash-free"
        assert main_mod.EMBED_MODEL == "nvidia/nemotron-3.5-embed-1b"

    def test_zero_gemini_2_5_or_legacy_sdk_references_remain(self):
        files_to_check = [
            _REPO_ROOT / "backend" / "main.py",
            _REPO_ROOT / "backend" / "quiz_subsystem.py",
            _REPO_ROOT / "backend" / "requirements.txt",
            _REPO_ROOT / ".env.example",
            _REPO_ROOT / "render.yaml",
            _REPO_ROOT / "docs" / "architecture" / "SYSTEM_ARCHITECTURE.md",
            _REPO_ROOT / "docs" / "architecture" / "RAG_ARCHITECTURE.md",
            _REPO_ROOT / "docs" / "architecture" / "PROJECT_ROADMAP.md",
        ]
        for path in files_to_check:
            text = path.read_text(encoding="utf-8")
            assert "gemini-2.5" not in text.lower(), f"Found deprecated gemini-2.5 in {path}"

        main_text = (_REPO_ROOT / "backend" / "main.py").read_text(encoding="utf-8")
        req_text = (_REPO_ROOT / "backend" / "requirements.txt").read_text(encoding="utf-8")
        assert "google.generativeai" not in main_text
        assert "google-generativeai" not in req_text
        assert "google-genai" in req_text


class TestThinkingLevelValidationAndSanitization:
    def test_env_choice_validates_allowed_thinking_levels(self):
        with patch.dict(os.environ, {"GEMINI_THINKING_LEVEL": "XHIGH"}):
            assert main_mod._env_choice(
                "GEMINI_THINKING_LEVEL", "medium", main_mod.ALLOWED_GEMINI_THINKING_LEVELS
            ) == "xhigh"

        for invalid in ("minimal", "ultra", "0", "bogus"):
            with patch.dict(os.environ, {"GEMINI_THINKING_LEVEL": invalid}):
                assert main_mod._env_choice(
                    "GEMINI_THINKING_LEVEL", "medium", main_mod.ALLOWED_GEMINI_THINKING_LEVELS
                ) == "medium"

    def test_thinking_level_clamps_xhigh_for_non_gemini_4_models(self):
        assert main_mod._resolve_gemini_thinking_level("gemini-4-hydrogen", "xhigh") == "xhigh"
        assert main_mod._resolve_gemini_thinking_level("gemini-3.8-flash", "xhigh") == "high"
        assert main_mod._resolve_gemini_thinking_level("gemini-3.5-flash-lite", "xhigh") == "high"
        assert main_mod._resolve_gemini_thinking_level("gemini-3.8-flash", "medium") == "medium"
        assert main_mod._resolve_gemini_thinking_level("gemini-4-hydrogen", "minimal") == "medium"

    def test_sanitize_error_text_redacts_api_keys(self):
        with patch.object(main_mod, "GEMINI_API_KEY", "test-gemini-secret-xyz"):
            exc = RuntimeError(
                "401 Unauthorized for key=AIzaSyDummySecretValue1234567890 "
                "x-goog-api-key: test-gemini-secret-xyz Bearer tok_abc123"
            )
            redacted = main_mod._sanitize_error_text(exc)
            assert "test-gemini-secret-xyz" not in redacted
            assert "AIzaSyDummySecretValue" not in redacted
            assert "tok_abc123" not in redacted
            assert "[REDACTED]" in redacted


class TestFallbackChainAndRoutingOrder:
    def test_evaluate_routing_priority_order(self):
        with (
            patch.object(main_mod, "gemini_client", MagicMock()),
            patch.object(main_mod, "nvidia_client", MagicMock()),
            patch.object(main_mod, "opencode_zen_client", MagicMock()),
        ):
            assert main_mod.evaluate_routing("hello") == "GEMINI"

        with (
            patch.object(main_mod, "gemini_client", None),
            patch.object(main_mod, "nvidia_client", MagicMock()),
            patch.object(main_mod, "opencode_zen_client", MagicMock()),
        ):
            assert main_mod.evaluate_routing("hello") == "NVIDIA"

        with (
            patch.object(main_mod, "gemini_client", None),
            patch.object(main_mod, "nvidia_client", None),
            patch.object(main_mod, "opencode_zen_client", MagicMock()),
        ):
            assert main_mod.evaluate_routing("hello") == "OPENCODE_ZEN"

        with (
            patch.object(main_mod, "gemini_client", None),
            patch.object(main_mod, "nvidia_client", None),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            assert main_mod.evaluate_routing("hello") == "NONE"

    def test_full_fallback_order_across_all_tiers(self):
        call_log: list[tuple[str, dict]] = []
        gemini_mock = _make_gemini_client(
            call_log,
            {
                "gemini-4-hydrogen": RuntimeError("429 RESOURCE_EXHAUSTED"),
                "gemini-3.8-flash": TimeoutError("Request timed out"),
                "gemini-3.5-flash-lite": RuntimeError("503 Service Unavailable"),
            },
        )
        nvidia_mock = _make_openai_client(
            call_log,
            {
                "nvidia/nemotron-3.5-super-vl-120b-a12b": RuntimeError("500 Internal Error"),
                "nvidia/nemotron-3.5-bolt-e4b": RuntimeError("429 Too Many Requests"),
            },
        )
        opencode_mock = _make_openai_client(
            call_log,
            {"deepseek-v4.1-flash-free": "Hint from OpenCode Zen."},
        )

        with (
            patch.object(main_mod, "gemini_client", gemini_mock),
            patch.object(main_mod, "nvidia_client", nvidia_mock),
            patch.object(main_mod, "opencode_zen_client", opencode_mock),
        ):
            reply, model_used = main_mod._call_llm_with_fallback(
                [], "What is acceleration?", "System prompt"
            )

        assert reply == "Hint from OpenCode Zen."
        assert model_used == "deepseek-v4.1-flash-free"
        assert [entry[1]["model"] for entry in call_log] == [
            "gemini-4-hydrogen",
            "gemini-3.8-flash",
            "gemini-3.5-flash-lite",
            "nvidia/nemotron-3.5-super-vl-120b-a12b",
            "nvidia/nemotron-3.5-bolt-e4b",
            "deepseek-v4.1-flash-free",
        ]

    @pytest.mark.parametrize(
        "tier1_error",
        [
            RuntimeError("429 RESOURCE_EXHAUSTED"),
            RuntimeError("500 INTERNAL"),
            TimeoutError("deadline exceeded"),
            RuntimeError("401 UNAUTHENTICATED"),
        ],
    )
    def test_tier1_failure_falls_back_to_gemini_3_8_flash(self, tier1_error):
        call_log: list[tuple[str, dict]] = []
        gemini_mock = _make_gemini_client(
            call_log,
            {
                "gemini-4-hydrogen": tier1_error,
                "gemini-3.8-flash": "Try $a = \\dfrac{v - u}{t}$.",
            },
        )

        with (
            patch.object(main_mod, "gemini_client", gemini_mock),
            patch.object(main_mod, "nvidia_client", None),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            reply, model_used = main_mod._call_llm_with_fallback(
                [], "Explain acceleration", "System prompt"
            )

        assert model_used == "gemini-3.8-flash"
        assert r"\dfrac{v - u}{t}" in reply
        assert [entry[1]["model"] for entry in call_log] == [
            "gemini-4-hydrogen",
            "gemini-3.8-flash",
        ]

    def test_unset_gemini_key_and_absent_opencode_fall_through_to_nvidia_nim(self):
        call_log: list[tuple[str, dict]] = []
        nvidia_mock = _make_openai_client(
            call_log,
            {"nvidia/nemotron-3.5-super-vl-120b-a12b": "NVIDIA NIM Socratic reply"},
        )

        with (
            patch.object(main_mod, "gemini_client", None),
            patch.object(main_mod, "nvidia_client", nvidia_mock),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            reply, model_used = main_mod._call_llm_with_fallback(
                [], "Help with velocity", "System prompt"
            )

        assert reply == "NVIDIA NIM Socratic reply"
        assert model_used == "nvidia/nemotron-3.5-super-vl-120b-a12b"
        assert [entry[1]["model"] for entry in call_log] == [
            "nvidia/nemotron-3.5-super-vl-120b-a12b"
        ]

    def test_all_providers_failing_raises_503_without_leaking_secrets(self):
        call_log: list[tuple[str, dict]] = []
        gemini_mock = _make_gemini_client(
            call_log,
            {
                "gemini-4-hydrogen": RuntimeError("403 key=AIzaFakeSecretShouldNotLeak"),
                "gemini-3.8-flash": RuntimeError("500 upstream error"),
                "gemini-3.5-flash-lite": RuntimeError("500 upstream error"),
            },
        )
        nvidia_mock = _make_openai_client(
            call_log,
            {
                "nvidia/nemotron-3.5-super-vl-120b-a12b": RuntimeError("503 down"),
                "nvidia/nemotron-3.5-bolt-e4b": RuntimeError("503 down"),
            },
        )

        with (
            patch.object(main_mod, "gemini_client", gemini_mock),
            patch.object(main_mod, "nvidia_client", nvidia_mock),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            with pytest.raises(HTTPException) as exc_info:
                main_mod._call_llm_with_fallback([], "Hi", "System")

        assert exc_info.value.status_code == 503
        assert "AIza" not in exc_info.value.detail
        assert exc_info.value.detail == main_mod.llm_router.LLM_UNAVAILABLE_DETAIL

    def test_all_providers_timeout_returns_clean_504_without_leaking_secrets(self):
        call_log: list[tuple[str, dict]] = []
        gemini_mock = _make_gemini_client(
            call_log,
            {
                "gemini-4-hydrogen": TimeoutError("deadline exceeded key=AIzaFakeSecretTimeout"),
                "gemini-3.8-flash": TimeoutError("Request timed out"),
                "gemini-3.5-flash-lite": TimeoutError("read timeout"),
            },
        )
        nvidia_mock = _make_openai_client(
            call_log,
            {
                "nvidia/nemotron-3.5-super-vl-120b-a12b": TimeoutError("timeout nvapi-FakeSecretTimeout"),
                "nvidia/nemotron-3.5-bolt-e4b": TimeoutError("timed out"),
            },
        )

        with (
            patch.object(main_mod, "gemini_client", gemini_mock),
            patch.object(main_mod, "nvidia_client", nvidia_mock),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            with pytest.raises(HTTPException) as exc_info:
                main_mod._call_llm_with_fallback([], "Hi", "System")

        assert exc_info.value.status_code == 504
        assert exc_info.value.detail == main_mod.llm_router.LLM_TIMEOUT_DETAIL
        for secret in ("AIzaFake", "nvapi-Fake", "Traceback", "TimeoutError:"):
            assert secret not in exc_info.value.detail
        assert [entry[1]["model"] for entry in call_log] == [
            "gemini-4-hydrogen",
            "gemini-3.8-flash",
            "gemini-3.5-flash-lite",
            "nvidia/nemotron-3.5-super-vl-120b-a12b",
            "nvidia/nemotron-3.5-bolt-e4b",
        ]
        expected_timeout = main_mod.LLM_PROVIDER_TIMEOUT_SECONDS
        for kind, payload in call_log:
            if kind == "gemini":
                assert payload["config"].http_options.timeout == int(expected_timeout * 1000)
            else:
                assert payload["timeout"] == expected_timeout

    def test_gemini_timeout_falls_back_to_nvidia_in_strict_tier_order(self):
        call_log: list[tuple[str, dict]] = []
        gemini_mock = _make_gemini_client(
            call_log,
            {
                "gemini-4-hydrogen": TimeoutError("timed out"),
                "gemini-3.8-flash": TimeoutError("timed out"),
                "gemini-3.5-flash-lite": TimeoutError("timed out"),
            },
        )
        nvidia_mock = _make_openai_client(
            call_log,
            {"nvidia/nemotron-3.5-super-vl-120b-a12b": "NVIDIA NIM fallback reply"},
        )

        with (
            patch.object(main_mod, "gemini_client", gemini_mock),
            patch.object(main_mod, "nvidia_client", nvidia_mock),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            reply, model_used = main_mod._call_llm_with_fallback(
                [], "Explain acceleration", "System prompt"
            )

        assert reply == "NVIDIA NIM fallback reply"
        assert model_used == "nvidia/nemotron-3.5-super-vl-120b-a12b"
        assert [entry[1]["model"] for entry in call_log] == [
            "gemini-4-hydrogen",
            "gemini-3.8-flash",
            "gemini-3.5-flash-lite",
            "nvidia/nemotron-3.5-super-vl-120b-a12b",
        ]

    def test_provider_timeout_env_defaults_and_clamps_between_5_and_45(self):
        router = main_mod.llm_router
        with patch.dict(os.environ, {}, clear=True):
            assert router.provider_timeout_seconds() == 18.0
        cases = [
            ("18", 18.0),
            ("5", 5.0),
            ("45", 45.0),
            ("1", 5.0),
            ("999", 45.0),
            ("0", 5.0),
            ("not-a-number", 18.0),
            ("", 18.0),
        ]
        for raw, expected in cases:
            with patch.dict(os.environ, {"LLM_PROVIDER_TIMEOUT_SECONDS": raw}):
                assert router.provider_timeout_seconds() == expected

    def test_provider_clients_and_embedding_receive_bounded_timeout(self):
        router = main_mod.llm_router
        assert main_mod.LLM_PROVIDER_TIMEOUT_SECONDS == 18.0

        with patch.object(router.genai, "Client") as client_cls:
            built = router.build_gemini_client("test-gemini-key", 18.0)
            assert built is client_cls.return_value
            http_options = client_cls.call_args.kwargs["http_options"]
            assert http_options.timeout == 18000

        with patch.object(router, "OpenAI") as openai_cls:
            router.build_openai_compatible_client(
                "https://integrate.api.nvidia.com/v1", "test-key", 18.0
            )
            kwargs = openai_cls.call_args.kwargs
            assert kwargs["timeout"] == 18.0
            assert kwargs["max_retries"] == 0

        fake_embed_client = MagicMock()
        fake_embed_client.embeddings.create.return_value = SimpleNamespace(
            data=[SimpleNamespace(embedding=[0.0] * router.DEFAULT_EMBED_DIM)]
        )
        with patch.dict(os.environ, {"LLM_PROVIDER_TIMEOUT_SECONDS": "12"}):
            router.embed_query("average speed", nvidia_client=fake_embed_client)
        assert fake_embed_client.embeddings.create.call_args.kwargs["timeout"] == 12.0

    def test_timeout_classifier_handles_nested_causes_and_status_codes(self):
        router = main_mod.llm_router
        assert router.is_timeout_error(TimeoutError("deadline exceeded"))

        class ReadTimeout(Exception):
            pass

        assert router.is_timeout_error(ReadTimeout("read timeout"))
        gateway_error = RuntimeError("upstream gateway error")
        gateway_error.status_code = 504
        assert router.is_timeout_error(gateway_error)
        assert not router.is_timeout_error(RuntimeError("500 internal error"))

        try:
            try:
                raise TimeoutError("inner deadline exceeded")
            except TimeoutError as inner:
                raise RuntimeError("outer wrapper") from inner
        except RuntimeError as outer:
            assert router.is_timeout_error(outer)

        assert router.map_provider_failure(TimeoutError("x")).status_code == 504
        assert router.map_provider_failure(RuntimeError("x")).status_code == 503

    def test_no_providers_configured_raises_503(self):
        with (
            patch.object(main_mod, "gemini_client", None),
            patch.object(main_mod, "nvidia_client", None),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            with pytest.raises(HTTPException) as exc_info:
                main_mod._call_llm_with_fallback([], "Hi", "System")
        assert exc_info.value.status_code == 503


class TestGeminiBreakingChangePayloadCompliance:
    def test_gemini_payload_omits_deprecated_sampling_uses_thinking_level_and_ends_on_user(self):
        call_log: list[tuple[str, dict]] = []
        gemini_mock = _make_gemini_client(
            call_log,
            {"gemini-4-hydrogen": "What is the gradient between 2 s and 4 s?"},
        )
        history = [
            main_mod.Message(role="user", content="First question"),
            main_mod.Message(role="assistant", content="First reply"),
        ]

        with (
            patch.object(main_mod, "gemini_client", gemini_mock),
            patch.object(main_mod, "nvidia_client", None),
            patch.object(main_mod, "opencode_zen_client", None),
        ):
            reply, model_used = main_mod._call_llm_with_fallback(
                history,
                "Help me find the speed.",
                "System instructions here.",
                temperature=0.2,
                max_tokens=4096,
            )

        assert model_used == "gemini-4-hydrogen"
        assert "gradient" in reply
        assert len(call_log) == 1

        _, payload = call_log[0]
        config = payload["config"]
        dumped = config.model_dump(mode="json", exclude_none=True)

        assert config.temperature is None
        assert config.top_p is None
        assert config.top_k is None
        assert "temperature" not in dumped
        assert "top_p" not in dumped
        assert "top_k" not in dumped
        assert "thinking_budget" not in dumped.get("thinking_config", {})
        assert dumped["thinking_config"]["thinking_level"].lower() == "medium"
        assert config.system_instruction == "System instructions here."

        contents = payload["contents"]
        assert [c.role for c in contents] == ["user", "model", "user"]
        assert contents[-1].role == "user"

    def test_build_gemini_contents_strips_trailing_model_turn_when_prompt_blank(self):
        history = [
            main_mod.Message(role="user", content="Hello"),
            main_mod.Message(role="model", content="Prefilled assistant turn"),
        ]
        contents = main_mod._build_gemini_contents(history, "   ")
        assert len(contents) == 1
        assert contents[0].role == "user"


class TestTutorEndpointWithGemini4Router:
    def test_api_tutor_serves_gemini_4_hydrogen_with_learning_context_and_dfrac(self, authed_client):
        call_log: list[tuple[str, dict]] = []
        gemini_mock = _make_gemini_client(
            call_log,
            {
                "gemini-4-hydrogen": (
                    "Start by identifying distance $s$ and time $t$, then apply "
                    "$v = \\dfrac{s}{t}$ [EQ-CH1-01]."
                )
            },
        )

        with (
            patch.object(main_mod, "gemini_client", gemini_mock),
            patch.object(main_mod, "nvidia_client", None),
            patch.object(main_mod, "opencode_zen_client", None),
            patch.object(main_mod, "_retrieve_relevant_chunks", return_value=[]),
            patch.object(main_mod, "_enrich_chunks_with_resource_meta"),
        ):
            resp = authed_client.post(
                "/api/tutor",
                json={
                    "student_prompt": "How do I calculate average speed?",
                    "learning_context": {
                        "chapter_id": "b95f8fac-355e-4037-bc1f-2d3b2bf77140",
                        "interactive_state": {
                            "mode": "lesson",
                            "block_slug": "distance-time-graphs-and-average-speed",
                            "spec_refs": ["1.3", "1.4"],
                            "formula_ref": "ch1.average_speed",
                        },
                    },
                },
            )

        assert resp.status_code == 200
        body = resp.json()
        assert set(body.keys()) == {"response", "model_used", "sources"}
        assert body["model_used"] == "gemini-4-hydrogen"
        assert r"\dfrac{s}{t}" in body["response"]
        assert any(s["citation_label"] == "EQ-CH1-01" for s in body["sources"])

        assert len(call_log) == 1
        sys_inst = call_log[0][1]["config"].system_instruction
        assert "Stacked Fractions Only" in sys_inst
        assert "ZPD-Calibrated Socratic Hints" in sys_inst
