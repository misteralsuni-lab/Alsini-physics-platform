/**
 * Security-hardened authentication helpers for EDUVLE student sign-in/sign-up.
 * Covers strict input normalization, PII masking, open-redirect prevention,
 * OAuth callback sanitization, and non-enumerating error mapping.
 */

export const OTP_LENGTH = 6;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_EMAIL_LENGTH = 254;

const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_CODE_REGEX = /^\d{6}$/;
const TEACHER_DEV_ALLOWED_ROLES = new Set(['admin', 'teacher']);

/**
 * Authorize access to Teacher / Dev Mode UI and provenance overlays.
 *
 * Security boundary (fail-closed):
 * - NEVER reads `user.user_metadata` because any signed-in student can mutate
 *   their own `user_metadata` via `supabase.auth.updateUser()`.
 * - Grants access ONLY when `user?.app_metadata?.role` (server/service-role
 *   managed JWT claim) is `"admin"` or `"teacher"` (case-insensitive), OR when
 *   explicitly running in local development (`isDev === true`).
 */
export function canUseTeacherDevMode(user, isDev = false) {
  if (isDev === true) return true;
  if (!user || typeof user !== 'object') return false;
  const appMetadata = user.app_metadata;
  if (!appMetadata || typeof appMetadata !== 'object') return false;
  const rawRole = appMetadata.role;
  if (typeof rawRole !== 'string') return false;
  return TEACHER_DEV_ALLOWED_ROLES.has(rawRole.trim().toLowerCase());
}

/**
 * Resolve effective Teacher / Dev Mode state from authorization + requested preference.
 * Forces Student Mode (`false`) whenever the account is not authorized, even if a
 * stale or manually edited localStorage preference requests Teacher / Dev Mode.
 */
export function resolveTeacherDevMode(user, isDev = false, requested = false) {
  return canUseTeacherDevMode(user, isDev) && requested === true;
}

/**
 * Parse `VITE_OPEN_PREVIEW_MODE` fail-closed.
 * Returns `true` ONLY when `env?.VITE_OPEN_PREVIEW_MODE === 'true'`.
 * Unset, empty, `'false'`, `'0'`, or non-string values evaluate to `false`.
 */
export function isOpenPreviewMode(env = import.meta?.env) {
  return env?.VITE_OPEN_PREVIEW_MODE === 'true';
}

const PREVIEW_PROGRESS_PREFIX = 'eduvle.preview.blockProgress.';

/**
 * Read temporary guest Learning Block completion & Calm XP from localStorage
 * during Open Preview Mode (never touches Supabase `student_block_progress`).
 */
export function readPreviewBlockProgress(chapterId) {
  if (!chapterId || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${PREVIEW_PROGRESS_PREFIX}${chapterId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Persist temporary guest Learning Block completion & Calm XP in localStorage
 * during Open Preview Mode (zero network or DB writes).
 */
export function writePreviewBlockProgress(chapterId, progressMap) {
  if (!chapterId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${PREVIEW_PROGRESS_PREFIX}${chapterId}`,
      JSON.stringify(progressMap || {})
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

/**
 * Determine whether the current visitor is browsing as an unauthenticated
 * Open Preview guest (never grants Teacher/Dev Mode or backend API tokens).
 */
export function isPreviewGuestSession(session, openPreview = false) {
  return !session && openPreview === true;
}

/**
 * Authorize access to the `/dashboard` Studio workspace.
 * Authenticated users always have access; unauthenticated visitors are permitted
 * ONLY when `openPreview === true`.
 */
export function canAccessStudio(session, openPreview = false) {
  return Boolean(session) || openPreview === true;
}

/**
 * Resolve the root `/` route view.
 * `/` always renders the Calm Hero landing page for all visitors (guests and
 * signed-in users alike), even when `VITE_OPEN_PREVIEW_MODE=true`.
 */
export function resolveHomeRoute() {
  return 'hero';
}

/**
 * Resolve the Hero primary call-to-action destination and label.
 * - Signed-in learners route directly to `/dashboard` ("Open Studio").
 * - Guests in Open Preview Mode route directly to `/dashboard` ("Try Chapter 1 Free").
 * - Guests without Open Preview route to `previewTarget` (defaults to `/auth`).
 */
export function getHeroPrimaryCta(session, openPreview = false, previewTarget = '/auth') {
  if (session) {
    return { to: '/dashboard', label: 'Open Studio' };
  }
  return {
    to: openPreview === true ? '/dashboard' : previewTarget,
    label: 'Try Chapter 1 Free',
  };
}

/**
 * Authorize access to the standalone `/dev/ramp-lab` route.
 * Requires server-managed `app_metadata.role === 'admin'`, local `DEV`, or
 * explicit `openPreview === true` (strict boolean).
 */
export function canAccessRampLabRoute(session, isDev = false, openPreview = false) {
  return (
    session?.user?.app_metadata?.role === 'admin' ||
    isDev === true ||
    openPreview === true
  );
}

/**
 * Normalize an email identifier without mutating user intent beyond trim/lowercase.
 */
export function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

/**
 * Strict client-side email format check (supplements native input[type="email"]).
 */
export function isValidEmail(value) {
  const normalized = normalizeEmail(value);
  if (!normalized || normalized.length > MAX_EMAIL_LENGTH) return false;
  return STRICT_EMAIL_REGEX.test(normalized);
}

/**
 * Mask an email address before displaying it in status banners or UI copy
 * so full PII is not surfaced verbatim in screen labels.
 */
export function maskEmail(value) {
  const normalized = normalizeEmail(value);
  const atIndex = normalized.indexOf('@');
  if (atIndex <= 0 || atIndex === normalized.length - 1) {
    return 'your email';
  }

  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  const visiblePrefix = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visiblePrefix}***@${domain}`;
}

/**
 * Sanitize OTP input while preserving leading zeros and allowing users to paste
 * formatted codes such as "123 456" or "123-456".
 */
export function sanitizeOtpInput(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\D/g, '').slice(0, OTP_LENGTH);
}

/**
 * Validate a 6-digit numeric OTP code string (leading zeros preserved).
 */
export function isValidOtpCode(code) {
  return typeof code === 'string' && OTP_CODE_REGEX.test(code);
}

/**
 * Validate password length against NIST SP 800-63B / secure web guidelines:
 * minimum 8 characters (12+ recommended), high upper bound (128), all printable
 * characters allowed without rigid character-class bans.
 */
export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, message: '' };
}

/**
 * Prevent Open Redirect (CWE-601): allow only same-origin relative paths
 * beginning with a single forward slash and free of backslashes or control chars.
 */
export function getSafeRedirectPath(candidate, fallback = '/dashboard') {
  if (typeof candidate !== 'string') return fallback;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (/[\r\n\t\\]/.test(trimmed)) return fallback;
  if (/^\/(?:auth|update-password)(?:[/?#]|$)/i.test(trimmed)) return fallback;
  return trimmed;
}

/**
 * Construct an origin-locked auth redirect URL for Supabase OAuth/recovery callbacks.
 */
export function buildAuthCallbackUrl(origin, pathname = '/auth') {
  if (typeof origin !== 'string' || !origin) return pathname;
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  const safePath = pathname.startsWith('/') && !pathname.startsWith('//') ? pathname : '/auth';
  return `${cleanOrigin}${safePath}`;
}

/**
 * Parse OAuth / PKCE callback parameters safely.
 * Never reflects raw `error_description` into the UI (prevents content spoofing
 * and phishing via crafted callback URLs).
 */
export function parseOAuthCallbackState(search = '', hash = '') {
  const queryParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const errorCode = (
    queryParams.get('error') ||
    queryParams.get('error_code') ||
    hashParams.get('error') ||
    hashParams.get('error_code') ||
    ''
  )
    .trim()
    .toLowerCase();

  const hasAuthCode = Boolean(queryParams.get('code'));
  const hasSensitiveParams =
    hasAuthCode ||
    Boolean(errorCode) ||
    queryParams.has('error_description') ||
    hashParams.has('error_description') ||
    hashParams.has('access_token') ||
    hashParams.has('refresh_token');

  if (!errorCode) {
    return {
      isExchangingCode: hasAuthCode,
      errorMessage: null,
      hasSensitiveParams,
    };
  }

  let errorMessage =
    'Sign-in could not be completed. Please try again or use a 6-digit email code.';
  if (errorCode === 'access_denied') {
    errorMessage =
      'Google Sign-In was cancelled. You can try again or sign in with a 6-digit email code.';
  } else if (errorCode === 'otp_expired' || errorCode === 'expired_token') {
    errorMessage = 'That sign-in link has expired. Request a fresh 6-digit code below.';
  } else if (errorCode === 'server_error' || errorCode === 'temporarily_unavailable') {
    errorMessage =
      'The sign-in provider is temporarily unavailable. Try again or use a 6-digit email code.';
  }

  return {
    isExchangingCode: false,
    errorMessage,
    hasSensitiveParams,
  };
}

/**
 * Map Supabase Auth errors to safe, actionable, non-enumerating student messages.
 */
export function mapSupabaseAuthError(error, context = 'general') {
  const status = typeof error?.status === 'number' ? error.status : null;
  const code = typeof error?.code === 'string' ? error.code.toLowerCase() : '';
  const rawMessage = typeof error?.message === 'string' ? error.message.toLowerCase() : '';

  const isRateLimited =
    status === 429 ||
    code.includes('rate_limit') ||
    rawMessage.includes('rate limit') ||
    rawMessage.includes('too many requests') ||
    rawMessage.includes('for security purposes, you can only request this after');

  if (isRateLimited) {
    return 'Too many attempts right now. Please wait about a minute and try again.';
  }

  if (rawMessage.includes('failed to fetch') || rawMessage.includes('network')) {
    return 'Network connection error. Check your internet connection and try again.';
  }

  switch (context) {
    case 'oauth_google':
      if (
        code.includes('provider_disabled') ||
        rawMessage.includes('provider is not enabled') ||
        rawMessage.includes('unsupported provider')
      ) {
        return 'Google Sign-In is not enabled on this server yet. Sign in with a 6-digit email code below.';
      }
      return 'Could not start Google Sign-In. Please try again or use a 6-digit email code.';

    case 'otp_send':
      if (rawMessage.includes('invalid email') || code === 'email_address_invalid') {
        return 'Enter a valid email address in the format you@example.com.';
      }
      if (code === 'signup_disabled' || rawMessage.includes('signups not allowed')) {
        return 'New account sign-ups are currently disabled. Contact your teacher for access.';
      }
      return 'We could not send a code right now. Please check your email address and try again.';

    case 'otp_verify':
      return 'That 6-digit code is invalid or expired. Check your latest email or request a new code.';

    case 'password_signin':
      // Intentionally generic to prevent account enumeration.
      return 'Invalid email or password. Double-check your details, or sign in with a 6-digit email code.';

    case 'password_signup':
      if (code === 'weak_password' || rawMessage.includes('password should be at least')) {
        return `Choose a stronger password with at least ${MIN_PASSWORD_LENGTH} characters (a longer passphrase or password manager is recommended).`;
      }
      if (code === 'signup_disabled' || rawMessage.includes('signups not allowed')) {
        return 'New account sign-ups are currently disabled. Contact your teacher for access.';
      }
      // Avoid confirming whether an account already exists for that email.
      return 'We could not create an account with those details. Try signing in with a 6-digit email code instead.';

    case 'password_reset':
      return 'We could not send a recovery email right now. Please wait a moment and try again.';

    case 'password_update':
      if (code === 'same_password' || rawMessage.includes('different from the old password')) {
        return 'Choose a new password that is different from your previous password.';
      }
      if (code === 'weak_password' || rawMessage.includes('password should be at least')) {
        return `Choose a stronger password with at least ${MIN_PASSWORD_LENGTH} characters.`;
      }
      if (status === 401 || rawMessage.includes('session missing') || rawMessage.includes('expired')) {
        return 'Your password reset link has expired. Request a new reset link from the sign-in page.';
      }
      return 'Could not update your password. Please try again or request a fresh reset link.';

    default:
      return 'Authentication could not be completed. Please try again.';
  }
}
