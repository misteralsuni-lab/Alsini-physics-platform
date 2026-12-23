/**
 * Shared CSP-safe Dark/Light theme helpers for EDUVLE calm surfaces.
 * Pure JS (Node unit-test safe: guards window/document/localStorage).
 */

export const THEME_STORAGE_KEY = 'eduvle.theme';
export const VALID_THEMES = Object.freeze(['dark', 'light']);

export function normalizeTheme(value) {
  return value === 'light' || value === 'dark' ? value : null;
}

export function isCalmThemeRoute(pathname = '') {
  if (typeof pathname !== 'string') return false;
  return (
    pathname === '/dev/hero-calm' ||
    pathname.startsWith('/dev/hero-calm/') ||
    pathname === '/dev/dashboard-calm' ||
    pathname.startsWith('/dev/dashboard-calm/')
  );
}

export function getStoredTheme(
  storage = typeof window !== 'undefined' ? window.localStorage : null
) {
  if (!storage || typeof storage.getItem !== 'function') return null;
  try {
    return normalizeTheme(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function resolveInitialTheme({
  storedTheme,
  pathname,
  prefersLight,
  storage,
  matchMediaFn,
} = {}) {
  const stored =
    storedTheme !== undefined
      ? normalizeTheme(storedTheme)
      : getStoredTheme(storage);
  if (stored) return stored;

  const currentPath =
    pathname !== undefined
      ? pathname
      : typeof window !== 'undefined'
        ? window.location?.pathname || ''
        : '';

  if (isCalmThemeRoute(currentPath)) {
    let osLight = prefersLight;
    if (osLight === undefined) {
      const mm =
        matchMediaFn ||
        (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          ? window.matchMedia.bind(window)
          : null);
      try {
        osLight = Boolean(mm && mm('(prefers-color-scheme: light)').matches);
      } catch {
        osLight = false;
      }
    }
    if (osLight) return 'light';
  }

  return 'dark';
}

export function applyTheme(
  theme,
  {
    root = typeof document !== 'undefined' ? document.documentElement : null,
    storage = typeof window !== 'undefined' ? window.localStorage : null,
    persist = true,
  } = {}
) {
  const valid = normalizeTheme(theme) || 'dark';
  if (root && root.dataset) {
    root.dataset.theme = valid;
  }
  if (persist && storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(THEME_STORAGE_KEY, valid);
    } catch {
      // Ignore storage errors (e.g. blocked site data); DOM state still applies.
    }
  }
  return valid;
}

export function toggleThemeValue(currentTheme) {
  return currentTheme === 'light' ? 'dark' : 'light';
}
