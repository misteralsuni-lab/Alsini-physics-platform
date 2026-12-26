"""Multi-provider LLM router, history normalization, and query-embedding client.

Deep module: encapsulates provider client construction, Gemini 4 -> latest
Gemini fallbacks -> NVIDIA NIM -> optional OpenCode Zen routing, Gemini
thinking-level clamping, chat/Gemini turn normalization, secret-safe failure
logging, and NVIDIA NIM query embeddings.
"""
from __future__ import annotations

import logging
import os
from typing import Any, Callable, List, Optional

from fastapi import HTTPException
from google import genai
from google.genai import types as genai_types
from openai import OpenAI

try:
    from backend.api_models import Message
    from backend.auth_viewer import sanitize_error_text
except ImportError:
    from api_models import Message  # type: ignore[no-redef]
    from auth_viewer import sanitize_error_text  # type: ignore[no-redef]

logger = logging.getLogger("alsini.backend")

ALLOWED_GEMINI_THINKING_LEVELS = frozenset({"low", "medium", "high", "xhigh"})

DEFAULT_GEMINI_CHAT_MODEL = "gemini-4-hydrogen"
DEFAULT_GEMINI_THINKING_LEVEL = "medium"
DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.8-flash"
DEFAULT_GEMINI_LITE_FALLBACK_MODEL = "gemini-3.5-flash-lite"
DEFAULT_NVIDIA_CHAT_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b"
DEFAULT_NVIDIA_FALLBACK_CHAT_MODEL = "nvidia/nemotron-3.5-bolt-e4b"
DEFAULT_OPENCODE_ZEN_MODEL = "deepseek-v4.1-flash-free"
DEFAULT_EMBED_MODEL = "nvidia/nemotron-3.5-embed-1b"
DEFAULT_EMBED_DIM = 1024

# Per-provider request timeout: fail over quickly instead of stalling ~60s.
DEFAULT_PROVIDER_TIMEOUT_SECONDS = 18.0
MIN_PROVIDER_TIMEOUT_SECONDS = 5.0
MAX_PROVIDER_TIMEOUT_SECONDS = 45.0
LLM_TIMEOUT_DETAIL = "The AI tutor took too long to respond. Please try again in a moment."
LLM_UNAVAILABLE_DETAIL = "AI service is temporarily unavailable. Please try again shortly."

_TIMEOUT_TYPE_NAMES = frozenset({
    "TimeoutError", "ReadTimeout", "ConnectTimeout", "WriteTimeout",
    "PoolTimeout", "TimeoutException", "APITimeoutError", "DeadlineExceeded",
})
_TIMEOUT_STATUS_CODES = frozenset({408, 504})


# ---------------------------------------------------------------------------
# Bounded environment parsing helpers
# ---------------------------------------------------------------------------


def env_str(name: str, default: str = "") -> str:
    """Return a trimmed environment variable string or default if unset/blank."""
    value = os.getenv(name)
    if value is None:
        return default
    stripped = value.strip()
    return stripped if stripped else default


def env_float(name: str, default: float, min_val: float, max_val: float) -> float:
    """Parse a bounded float environment variable safely."""
    raw = env_str(name)
    if not raw:
        return default
    try:
        parsed = float(raw)
    except ValueError:
        return default
    return max(min_val, min(max_val, parsed))


def env_choice(name: str, default: str, allowed: frozenset[str]) -> str:
    """Return a validated lowercase enum env var or default if unset/invalid."""
    raw = env_str(name, default).lower()
    if raw in allowed:
        return raw
    logger.warning("Invalid %s=%r; falling back to default %r.", name, raw[:32], default)
    return default


def provider_timeout_seconds() -> float:
    """Return the bounded per-provider request timeout (LLM_PROVIDER_TIMEOUT_SECONDS)."""
    return env_float(
        "LLM_PROVIDER_TIMEOUT_SECONDS",
        DEFAULT_PROVIDER_TIMEOUT_SECONDS,
        MIN_PROVIDER_TIMEOUT_SECONDS,
        MAX_PROVIDER_TIMEOUT_SECONDS,
    )


def is_timeout_error(exc: BaseException, _seen: Optional[set[int]] = None) -> bool:
    """Return True when an exception chain represents an upstream timeout."""
    if isinstance(exc, TimeoutError):
        return True
    seen = _seen if _seen is not None else set()
    if id(exc) in seen:
        return False
    seen.add(id(exc))
    for attr in ("__cause__", "__context__"):
        nested = getattr(exc, attr, None)
        if isinstance(nested, BaseException) and is_timeout_error(nested, seen):
            return True
    if any(cls.__name__ in _TIMEOUT_TYPE_NAMES for cls in type(exc).__mro__):
        return True
    if getattr(exc, "status_code", None) in _TIMEOUT_STATUS_CODES:
        return True
    response = getattr(exc, "response", None)
    if getattr(response, "status_code", None) in _TIMEOUT_STATUS_CODES:
        return True
    message = str(exc).lower()
    return any(token in message for token in ("timed out", "timeout", "deadline exceeded"))


def map_provider_failure(exc: Exception) -> HTTPException:
    """Map provider/runtime failures to clean, secret-free HTTP errors."""
    if isinstance(exc, HTTPException):
        return exc
    if is_timeout_error(exc):
        return HTTPException(status_code=504, detail=LLM_TIMEOUT_DETAIL)
    return HTTPException(status_code=503, detail=LLM_UNAVAILABLE_DETAIL)


# ---------------------------------------------------------------------------
# Provider client builders (single attempt / max_retries=0 for fast failover)
# ---------------------------------------------------------------------------


def _build_gemini_http_options(
    timeout_seconds: Optional[float],
) -> Optional[genai_types.HttpOptions]:
    if timeout_seconds is None:
        return None
    http_kwargs: dict[str, Any] = {"timeout": max(100, int(timeout_seconds * 1000))}
    if hasattr(genai_types, "HttpRetryOptions"):
        http_kwargs["retry_options"] = genai_types.HttpRetryOptions(attempts=1)
    return genai_types.HttpOptions(**http_kwargs)


def build_gemini_client(
    api_key: Optional[str],
    timeout_seconds: float,
    sanitize_fn: Callable[[Exception], str] = sanitize_error_text,
) -> Optional[genai.Client]:
    """Initialize google-genai client with bounded timeout and single-attempt failover."""
    if not api_key:
        return None
    try:
        return genai.Client(
            api_key=api_key,
            http_options=_build_gemini_http_options(timeout_seconds),
        )
    except Exception as exc:
        logger.warning(
            "Failed to initialize Gemini client (%s); Gemini tiers disabled.",
            sanitize_fn(exc),
        )
        return None


def build_openai_compatible_client(
    base_url: str,
    api_key: Optional[str],
    timeout_seconds: float,
) -> Optional[OpenAI]:
    if not api_key:
        return None
    return OpenAI(
        base_url=base_url,
        api_key=api_key,
        timeout=timeout_seconds,
        max_retries=0,
    )


# ---------------------------------------------------------------------------
# Routing, history normalization, and thinking-level clamping
# ---------------------------------------------------------------------------


def evaluate_routing(
    prompt: str,
    *,
    gemini_client: Any,
    nvidia_client: Any,
    opencode_zen_client: Any,
) -> str:
    """Return the highest-priority configured LLM provider name."""
    _ = prompt
    if gemini_client:
        return "GEMINI"
    if nvidia_client:
        return "NVIDIA"
    if opencode_zen_client:
        return "OPENCODE_ZEN"
    return "NONE"


def build_chat_messages(history: Optional[List[Message]], user_prompt: str) -> list[dict[str, str]]:
    """Convert chat history + current prompt into OpenAI-style chat messages."""
    messages: list[dict[str, str]] = []
    for msg in history or []:
        content = (msg.content or "").strip()
        if not content:
            continue
        messages.append({
            "role": "user" if msg.role == "user" else "assistant",
            "content": content,
        })
    messages.append({"role": "user", "content": user_prompt})
    return messages


def resolve_gemini_thinking_level(
    model_name: str,
    configured_level: Optional[str] = None,
    *,
    default_level: str = DEFAULT_GEMINI_THINKING_LEVEL,
) -> str:
    """Validate and clamp thinking_level for the target Gemini model."""
    level = (configured_level if configured_level is not None else default_level).strip().lower()
    if level not in ALLOWED_GEMINI_THINKING_LEVELS:
        level = "medium"
    if level == "xhigh" and not model_name.lower().startswith("gemini-4"):
        return "high"
    return level


def build_gemini_contents(
    history: Optional[List[Message]],
    user_prompt: str,
) -> list[genai_types.Content]:
    """Build Gemini Content turns guaranteed never to end on a model turn."""
    contents: list[genai_types.Content] = []
    for msg in history or []:
        content = (msg.content or "").strip()
        if not content:
            continue
        role = "user" if msg.role == "user" else "model"
        contents.append(
            genai_types.Content(
                role=role,
                parts=[genai_types.Part.from_text(text=content)],
            )
        )

    prompt_text = (user_prompt or "").strip()
    if prompt_text:
        contents.append(
            genai_types.Content(
                role="user",
                parts=[genai_types.Part.from_text(text=prompt_text)],
            )
        )
    else:
        while contents and contents[-1].role == "model":
            contents.pop()
        if not contents:
            raise ValueError("Cannot send empty prompt to Gemini.")

    return contents


# ---------------------------------------------------------------------------
# Provider adapters & multi-tier fallback
# ---------------------------------------------------------------------------


def _call_opencode_zen(
    opencode_zen_client: Any,
    model_name: str,
    messages: list[dict[str, str]],
    system_prompt: str,
    *,
    temperature: float,
    max_tokens: int,
    timeout_seconds: float,
) -> tuple[str, str]:
    full_messages = [{"role": "system", "content": system_prompt}] + messages
    response = opencode_zen_client.chat.completions.create(
        model=model_name,
        messages=full_messages,
        temperature=temperature,
        max_tokens=max_tokens,
        timeout=timeout_seconds,
    )
    content = (response.choices[0].message.content or "").strip()
    if not content:
        raise RuntimeError("OpenCode Zen returned empty response")
    logger.info("[LLM] Served reply via provider=OPENCODE_ZEN model=%s", model_name)
    return content, model_name


def _call_nvidia(
    nvidia_client: Any,
    candidate_models: list[str],
    messages: list[dict[str, str]],
    system_prompt: str,
    *,
    temperature: float,
    max_tokens: int,
    timeout_seconds: float,
    sanitize_fn: Callable[[Exception], str],
) -> tuple[str, str]:
    full_messages = [{"role": "system", "content": system_prompt}] + messages
    deduped = [m for m in dict.fromkeys(candidate_models) if m]
    last_exc: Optional[Exception] = None

    for model_name in deduped:
        try:
            response = nvidia_client.chat.completions.create(
                model=model_name,
                messages=full_messages,
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=timeout_seconds,
            )
            content = (response.choices[0].message.content or "").strip()
            if not content:
                raise RuntimeError(f"NVIDIA model {model_name} returned empty response")
            logger.info("[LLM] Served reply via provider=NVIDIA model=%s", model_name)
            return content, model_name
        except Exception as exc:
            last_exc = exc
            logger.warning(
                "NVIDIA model %s failed (%s); trying next NVIDIA model if available.",
                model_name,
                sanitize_fn(exc),
            )

    if last_exc is not None:
        raise last_exc
    raise RuntimeError("No NVIDIA chat model configured")


def _call_gemini(
    gemini_client: Any,
    candidate_models: list[str],
    thinking_level_setting: str,
    history: Optional[List[Message]],
    user_prompt: str,
    system_prompt: str,
    *,
    timeout_seconds: Optional[float] = None,
    sanitize_fn: Callable[[Exception], str],
) -> tuple[str, str]:
    """Call Gemini models in priority order using google-genai ThinkingConfig."""
    if not gemini_client:
        raise RuntimeError("Gemini client is not configured")

    deduped = [m.strip() for m in dict.fromkeys(candidate_models) if m and m.strip()]
    if not deduped:
        raise RuntimeError("No Gemini chat model configured")

    contents = build_gemini_contents(history, user_prompt)
    http_options = _build_gemini_http_options(timeout_seconds)
    last_exc: Optional[Exception] = None

    for model_name in deduped:
        thinking_level = resolve_gemini_thinking_level(model_name, thinking_level_setting)
        try:
            config = genai_types.GenerateContentConfig(
                system_instruction=system_prompt,
                thinking_config=genai_types.ThinkingConfig(
                    thinking_level=thinking_level,
                ),
                http_options=http_options,
            )
            result = gemini_client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
            try:
                reply_text = (result.text or "").strip()
            except (ValueError, AttributeError) as exc:
                raise RuntimeError(f"Gemini model {model_name} response had no text content") from exc
            if not reply_text:
                raise RuntimeError(f"Gemini model {model_name} returned empty response")
            logger.info(
                "[LLM] Served reply via provider=GEMINI model=%s thinking_level=%s",
                model_name,
                thinking_level,
            )
            return reply_text, model_name
        except Exception as exc:
            last_exc = exc
            logger.warning(
                "Gemini model %s failed (%s); trying next Gemini model if available.",
                model_name,
                sanitize_fn(exc),
            )

    if last_exc is not None:
        raise last_exc
    raise RuntimeError("No Gemini chat model configured")


def call_llm_with_fallback(
    history: Optional[List[Message]],
    user_prompt: str,
    system_prompt: str,
    *,
    gemini_client: Any,
    nvidia_client: Any,
    opencode_zen_client: Any,
    gemini_models: list[str],
    gemini_thinking_level: str,
    nvidia_models: list[str],
    opencode_zen_model: str,
    timeout_seconds: float,
    temperature: float = 0.2,
    max_tokens: int = 4096,
    validator: Optional[Callable[[str], Any]] = None,
    sanitize_fn: Callable[[Exception], str] = sanitize_error_text,
) -> tuple[Any, str]:
    """Execute an LLM request across providers in strict priority order.

    Gemini (Tier 1 -> Tier 2) -> NVIDIA NIM (Tier 3) -> optional OpenCode Zen
    (Tier 4). Never leaks raw upstream error details or secrets to callers.
    """
    providers: list[str] = []
    if gemini_client:
        providers.append("GEMINI")
    if nvidia_client:
        providers.append("NVIDIA")
    if opencode_zen_client:
        providers.append("OPENCODE_ZEN")

    if not providers:
        raise HTTPException(status_code=503, detail="AI service is not configured.")

    messages = build_chat_messages(history, user_prompt)
    timed_out_providers = 0

    for provider in providers:
        try:
            if provider == "GEMINI":
                raw_reply, model_used = _call_gemini(
                    gemini_client,
                    gemini_models,
                    gemini_thinking_level,
                    history,
                    user_prompt,
                    system_prompt,
                    timeout_seconds=timeout_seconds,
                    sanitize_fn=sanitize_fn,
                )
            elif provider == "NVIDIA":
                raw_reply, model_used = _call_nvidia(
                    nvidia_client,
                    nvidia_models,
                    messages,
                    system_prompt,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout_seconds=timeout_seconds,
                    sanitize_fn=sanitize_fn,
                )
            else:
                raw_reply, model_used = _call_opencode_zen(
                    opencode_zen_client,
                    opencode_zen_model,
                    messages,
                    system_prompt,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout_seconds=timeout_seconds,
                )

            if validator is not None:
                return validator(raw_reply), model_used
            return raw_reply, model_used
        except Exception as exc:
            if is_timeout_error(exc):
                timed_out_providers += 1
            logger.warning(
                "LLM provider %s failed (%s); falling back if another provider is available.",
                provider,
                sanitize_fn(exc),
            )

    if timed_out_providers == len(providers):
        raise HTTPException(status_code=504, detail=LLM_TIMEOUT_DETAIL)
    raise HTTPException(status_code=503, detail=LLM_UNAVAILABLE_DETAIL)


# ---------------------------------------------------------------------------
# Query embedding & pgvector serialization
# ---------------------------------------------------------------------------


def embed_query(
    text: str,
    *,
    nvidia_client: Any,
    embed_model: str = DEFAULT_EMBED_MODEL,
    embed_dim: int = DEFAULT_EMBED_DIM,
) -> list[float]:
    """Embed a natural-language query via the active NVIDIA NIM embedding model."""
    if not nvidia_client:
        raise HTTPException(status_code=503, detail="Embedding service is not configured.")

    kwargs: dict[str, Any] = {
        "model": embed_model,
        "input": text,
        "encoding_format": "float",
        "extra_body": {"input_type": "query", "truncate": "END"},
        "timeout": provider_timeout_seconds(),
    }
    if "nemotron-3.5-embed" in embed_model.lower():
        kwargs["dimensions"] = embed_dim

    resp = nvidia_client.embeddings.create(**kwargs)
    vec = resp.data[0].embedding
    if len(vec) != embed_dim:
        raise ValueError(f"Embedding dimension mismatch: expected {embed_dim}, got {len(vec)}")
    return vec


def vector_to_pg_str(vec: list[float]) -> str:
    """Convert a float list to a pgvector literal: [0.1,0.2,...]"""
    return f"[{','.join(str(round(v, 8)) for v in vec)}]"
