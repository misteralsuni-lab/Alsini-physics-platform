/**
 * Cold-start resilient AI Tutor transport helpers.
 *
 * - `prewarmBackendHealth`: silent, best-effort GET /health with an in-memory
 *   4-minute cooldown per tab so the Render backend can wake before a student
 *   asks a question, with zero UI flicker or console noise.
 * - `sendTutorRequestWithColdStartRetry`: authenticated POST /api/tutor with a
 *   single honest retry after a network error, timeout, or 502/503/504 wake-up
 *   response (never retries 400/401/403/422).
 */

const DEFAULT_PREWARM_COOLDOWN_MS = 240000;
const DEFAULT_PREWARM_TIMEOUT_MS = 8000;
const DEFAULT_FIRST_TIMEOUT_MS = 22000;
const DEFAULT_RETRY_TIMEOUT_MS = 35000;
const DEFAULT_RETRY_DELAY_MS = 1500;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

const PREWARM_TIMESTAMPS = new Map();

const TIMEOUT_MESSAGE =
  'The physics tutor took too long to respond. Please try again in a moment.';
const NETWORK_MESSAGE =
  'Could not reach the physics tutor. Check your connection and try again.';

/**
 * Resolve a configured backend base URL from an explicit value or Vite env.
 * Returns an empty string when no backend URL is configured.
 */
export function resolveTutorBaseUrl(baseUrl) {
  const envUrl =
    import.meta.env && typeof import.meta.env.VITE_API_URL === 'string'
      ? import.meta.env.VITE_API_URL
      : '';
  const configured = typeof baseUrl === 'string' && baseUrl.trim() ? baseUrl : envUrl;
  return String(configured || '').trim().replace(/\/+$/, '');
}

/** Test-only helper: clears the in-memory pre-warm cooldown timestamps. */
export function resetPrewarmCooldownForTests() {
  PREWARM_TIMESTAMPS.clear();
}

function createRequestError(name, message, extra = {}) {
  const error = new Error(message);
  error.name = name;
  Object.assign(error, extra);
  return error;
}

function createAbortError() {
  return createRequestError('AbortError', 'Request cancelled.', { isAbort: true });
}

function linkAbortSignal(controller, externalSignal) {
  if (!externalSignal) return () => {};
  if (externalSignal.aborted) {
    controller.abort();
    return () => {};
  }
  const onAbort = () => controller.abort();
  externalSignal.addEventListener('abort', onAbort, { once: true });
  return () => externalSignal.removeEventListener('abort', onAbort);
}

function waitForRetry(delayMs, externalSignal) {
  return new Promise((resolve, reject) => {
    if (externalSignal?.aborted) {
      reject(createAbortError());
      return;
    }
    const cleanup = () => {
      externalSignal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, Math.max(0, delayMs));
    externalSignal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Silent, best-effort backend pre-warm (GET /health). Never rejects, never
 * logs, and pings at most once per cooldown window for each base URL.
 */
export async function prewarmBackendHealth({
  baseUrl,
  fetchImpl,
  cooldownMs = DEFAULT_PREWARM_COOLDOWN_MS,
  timeoutMs = DEFAULT_PREWARM_TIMEOUT_MS,
} = {}) {
  const resolvedBaseUrl = resolveTutorBaseUrl(baseUrl);
  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!resolvedBaseUrl || !doFetch) return false;

  const now = Date.now();
  const lastPrewarmAt = PREWARM_TIMESTAMPS.get(resolvedBaseUrl) || 0;
  if (now - lastPrewarmAt < cooldownMs) return false;
  PREWARM_TIMESTAMPS.set(resolvedBaseUrl, now);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1, timeoutMs));
  try {
    const response = await doFetch(`${resolvedBaseUrl}/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    return Boolean(response?.ok);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithTimeout({ url, init, timeoutMs, fetchImpl, externalSignal }) {
  if (externalSignal?.aborted) throw createAbortError();
  const controller = new AbortController();
  const unlinkExternal = linkAbortSignal(controller, externalSignal);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(1, timeoutMs));

  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (externalSignal?.aborted) throw createAbortError();
    if (typeof error?.status === 'number') throw error;
    if (timedOut || error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      throw createRequestError('TutorTimeoutError', TIMEOUT_MESSAGE, {
        code: 'TIMEOUT',
        isTimeout: true,
      });
    }
    throw createRequestError('TutorNetworkError', NETWORK_MESSAGE, {
      code: 'NETWORK_ERROR',
      isNetworkError: true,
    });
  } finally {
    clearTimeout(timer);
    unlinkExternal();
  }
}

function isRetryableStatus(status) {
  return RETRYABLE_STATUSES.has(status);
}

function isRetryableThrownError(error) {
  if (!error || error.isAbort) return false;
  if (typeof error.status === 'number') return isRetryableStatus(error.status);
  return Boolean(
    error.isTimeout ||
      error.isNetworkError ||
      error.name === 'TimeoutError' ||
      error.name === 'TutorTimeoutError' ||
      error.name === 'NetworkError' ||
      error.name === 'TutorNetworkError'
  );
}

/**
 * Send the authenticated POST /api/tutor request with one transparent retry
 * when the first attempt is interrupted by a Render wake-up (network error,
 * timeout, or 502/503/504). Calls `onWaking` once before waiting and retrying.
 */
export async function sendTutorRequestWithColdStartRetry({
  url,
  init = {},
  fetchImpl,
  onWaking,
  firstTimeoutMs = DEFAULT_FIRST_TIMEOUT_MS,
  retryTimeoutMs = DEFAULT_RETRY_TIMEOUT_MS,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
}) {
  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!doFetch) {
    throw createRequestError('TutorNetworkError', NETWORK_MESSAGE, {
      code: 'NETWORK_ERROR',
      isNetworkError: true,
    });
  }
  const { signal: externalSignal, ...restInit } = init || {};
  const requestInit = { ...restInit, method: restInit.method || 'POST' };

  try {
    const firstResponse = await fetchWithTimeout({
      url,
      init: requestInit,
      timeoutMs: firstTimeoutMs,
      fetchImpl: doFetch,
      externalSignal,
    });
    if (!isRetryableStatus(firstResponse?.status)) return firstResponse;
  } catch (error) {
    if (!isRetryableThrownError(error)) throw error;
  }

  try {
    onWaking?.();
  } catch {
    // A UI status callback must never block a recovery attempt.
  }
  await waitForRetry(retryDelayMs, externalSignal);
  return fetchWithTimeout({
    url,
    init: requestInit,
    timeoutMs: retryTimeoutMs,
    fetchImpl: doFetch,
    externalSignal,
  });
}
