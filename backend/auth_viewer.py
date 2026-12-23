"""Authentication, strict app_metadata role resolution, and ownership guards.

Deep module: encapsulates Supabase Auth JWT/access-token verification,
authoritative role extraction strictly from `app_metadata.role`, student
ownership enforcement (IDOR protection), and secret-redacting log sanitization.
"""
from __future__ import annotations

from dataclasses import dataclass
import logging
import re
from typing import Any, Callable, Optional, Sequence

from fastapi import HTTPException
import requests

logger = logging.getLogger("alsini.backend")

ELEVATED_ROLES = frozenset({"teacher", "admin"})
DEFAULT_VIEWER_ROLE = "student"


@dataclass(frozen=True)
class ViewerIdentity:
    """Server-verified viewer identity derived from Supabase Auth."""

    user_id: str
    email: Optional[str]
    role: str
    is_elevated: bool


def sanitize_error_text(exc: Exception, secrets: Sequence[Optional[str]] = ()) -> str:
    """Return a secret-redacted short description suitable for server logs."""
    msg = str(exc)
    for secret in secrets:
        if secret:
            msg = msg.replace(secret, "[REDACTED]")
    msg = re.sub(r"(Bearer\s+)[A-Za-z0-9._-]+", r"\1[REDACTED]", msg, flags=re.IGNORECASE)
    msg = re.sub(r"([?&]key=)[^&\s]+", r"\1[REDACTED]", msg, flags=re.IGNORECASE)
    msg = re.sub(r"(x-goog-api-key\s*[:=]\s*)\S+", r"\1[REDACTED]", msg, flags=re.IGNORECASE)
    msg = re.sub(r"AIza[A-Za-z0-9_-]{20,}", "[REDACTED]", msg)
    return f"{type(exc).__name__}: {msg[:180]}" if msg else type(exc).__name__


def extract_viewer_role(user: Optional[dict[str, Any]]) -> str:
    """Extract normalized viewer role strictly from trusted `app_metadata.role`.

    Never reads client-editable profile claims; falls back fail-closed to
    `student` when `app_metadata.role` is missing or malformed.
    """
    if not isinstance(user, dict):
        return DEFAULT_VIEWER_ROLE
    app_meta = user.get("app_metadata")
    if not isinstance(app_meta, dict):
        return DEFAULT_VIEWER_ROLE
    raw_role = app_meta.get("role")
    if not isinstance(raw_role, str):
        return DEFAULT_VIEWER_ROLE
    normalized = raw_role.strip().lower()
    return normalized if normalized else DEFAULT_VIEWER_ROLE


def is_elevated_viewer(user: Optional[dict[str, Any]]) -> bool:
    """True only when trusted `app_metadata.role` grants teacher/admin authority."""
    return extract_viewer_role(user) in ELEVATED_ROLES


def resolve_authenticated_viewer(user: Optional[dict[str, Any]]) -> ViewerIdentity:
    """Build a verified ViewerIdentity from a Supabase Auth user dict."""
    if not isinstance(user, dict) or not str(user.get("id") or "").strip():
        raise HTTPException(
            status_code=401,
            detail="Authentication service returned no user identity.",
        )
    role = extract_viewer_role(user)
    raw_email = user.get("email")
    email = str(raw_email).strip() if isinstance(raw_email, str) and raw_email.strip() else None
    return ViewerIdentity(
        user_id=str(user["id"]).strip(),
        email=email,
        role=role,
        is_elevated=role in ELEVATED_ROLES,
    )


def require_student_ownership(
    authenticated_user: dict[str, Any],
    target_student_id: str,
    *,
    allow_elevated: bool = False,
) -> str:
    """Enforce owner-scoped access (fail-closed 403 on mismatched student_id)."""
    viewer = resolve_authenticated_viewer(authenticated_user)
    requested_id = str(target_student_id or "").strip()
    if requested_id == viewer.user_id:
        return viewer.user_id
    if allow_elevated and viewer.is_elevated:
        return viewer.user_id
    raise HTTPException(
        status_code=403,
        detail="student_id must match the authenticated user.",
    )


def verify_supabase_access_token(
    raw_token: Optional[str],
    *,
    supabase_url: Optional[str],
    supabase_anon_key: Optional[str],
    supabase_key: Optional[str],
    requests_get_fn: Callable[..., Any] = requests.get,
    secrets_to_redact: Sequence[Optional[str]] = (),
) -> dict[str, Any]:
    """Validate a Supabase bearer token against Supabase Auth and return its user.

    Delegates verification to `/auth/v1/user` so both legacy and asymmetric JWT
    signing keys remain supported. Maps upstream availability failures to 503 so
    provider outages are never misreported as invalid student credentials.
    """
    server_apikey = supabase_anon_key or supabase_key
    if not supabase_url or not server_apikey:
        raise HTTPException(status_code=503, detail="Authentication service is not configured.")

    token = (raw_token or "").strip()
    if not token:
        raise HTTPException(status_code=401, detail="A valid Supabase access token is required.")

    try:
        response = requests_get_fn(
            f"{supabase_url.rstrip('/')}/auth/v1/user",
            headers={
                "apikey": server_apikey,
                "Authorization": f"Bearer {token}",
            },
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning(
            "Auth service request error: %s",
            sanitize_error_text(exc, secrets_to_redact),
        )
        raise HTTPException(status_code=503, detail="Authentication service is unavailable.") from exc

    if response.status_code in (401, 403):
        body_lower = (response.text or "")[:300].lower()
        if "invalid api key" in body_lower or "no api key" in body_lower:
            logger.error("Supabase auth rejected server apikey (status %s).", response.status_code)
            raise HTTPException(status_code=503, detail="Authentication service configuration error.")
        raise HTTPException(status_code=401, detail="A valid Supabase access token is required.")

    if response.status_code == 404 or response.status_code == 429 or response.status_code >= 500:
        logger.warning("Supabase auth upstream returned status %s.", response.status_code)
        raise HTTPException(status_code=503, detail="Authentication service is unavailable.")

    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="A valid Supabase access token is required.")

    try:
        user = response.json()
    except ValueError as exc:
        logger.warning("Supabase auth returned non-JSON body on 200 OK.")
        raise HTTPException(
            status_code=503,
            detail="Authentication service returned an invalid response.",
        ) from exc

    if not isinstance(user, dict) or not user.get("id"):
        raise HTTPException(status_code=401, detail="Authentication service returned no user identity.")
    return user
