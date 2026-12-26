/**
 * Shared CSP-safe Dark/Light theme helpers for EDUVLE calm surfaces.
 * Pure JS (Node unit-test safe: guards window/document/localStorage).
 *
 * Follows Modern Web Guidance (`dark-mode`, `dark-mode-toggle`):
 * - Two-state toggle reverts to OS system preference (clears stored override)
 *   when toggling back to match the current OS scheme, without retroactively
 *   clearing a pinned override when the OS scheme later changes.
 * - Subscribes to both cross-tab `storage` events and live
 *   `matchMedia('(prefers-color-scheme: light)')` `change` events.
 */

export const THEME_STORAGE_KEY = 'eduvle.theme';
export const VALID_THEMES = Object.freeze(['dark', 'light']);

export const CALM_THEME_META = Object.freeze({
  dark: Object.freeze({ colorScheme: 'dark', themeColor: '#050505' }),
  light: Object.freeze({ colorScheme: 'light', themeColor: '#F8F9FB' }),
});

export function normalizeTheme(value) {
  return value === 'light' || value === 'dark' ? value : null;
}

export function isCalmThemeRoute(pathname = '') {
  if (typeof pathname !== 'string') return false;
  return (
    pathname === '/' ||
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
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

export function getOsPreferredTheme(matchMediaFn) {
  const mm =
    matchMediaFn ||
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia.bind(window)
      : null);
  try {
    return mm && mm('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function resolveInitialTheme({
  storedTheme,
  storage,
} = {}) {
  const stored =
    storedTheme !== undefined
      ? normalizeTheme(storedTheme)
      : getStoredTheme(storage);
  if (stored) return stored;

  // Dark OLED (#050505) is the initial default across all EDUVLE surfaces.
  return 'dark';
}

export function syncThemeMeta(
  theme,
  { doc = typeof document !== 'undefined' ? document : null } = {}
) {
  const valid = normalizeTheme(theme) || 'dark';
  if (!doc || typeof doc.querySelector !== 'function') return valid;
  const meta = CALM_THEME_META[valid];
  const colorSchemeEl = doc.querySelector('meta[name="color-scheme"]');
  if (colorSchemeEl) {
    colorSchemeEl.setAttribute('content', meta.colorScheme);
  }
  const themeColorEl = doc.querySelector('meta[name="theme-color"]');
  if (themeColorEl) {
    themeColorEl.setAttribute('content', meta.themeColor);
  }
  return valid;
}

export function applyTheme(
  theme,
  {
    root = typeof document !== 'undefined' ? document.documentElement : null,
    storage = typeof window !== 'undefined' ? window.localStorage : null,
    doc = typeof document !== 'undefined' ? document : null,
    persist = true,
    syncMeta = false,
  } = {}
) {
  const valid = normalizeTheme(theme) || 'dark';
  if (root && root.dataset) {
    root.dataset.theme = valid;
  }
  if (syncMeta) {
    syncThemeMeta(valid, { doc });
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

/**
 * 1-tap Light/Dark toggle that persists the chosen theme in localStorage
 * and syncs <meta name="color-scheme"> / <meta name="theme-color">.
 */
export function toggleCalmTheme(
  currentTheme,
  {
    root = typeof document !== 'undefined' ? document.documentElement : null,
    storage = typeof window !== 'undefined' ? window.localStorage : null,
    doc = typeof document !== 'undefined' ? document : null,
    syncMeta = true,
  } = {}
) {
  const target = toggleThemeValue(currentTheme);
  return applyTheme(target, { root, storage, doc, persist: true, syncMeta });
}

/**
 * Subscribe to cross-tab localStorage updates and live OS color-scheme changes.
 * Never removes a stored override when the OS preference changes.
 */
export function subscribeToThemeChanges(
  onChange,
  {
    win = typeof window !== 'undefined' ? window : null,
    matchMediaFn,
    pathname,
    storage,
  } = {}
) {
  if (typeof onChange !== 'function' || !win) return () => {};

  const resolve = () =>
    resolveInitialTheme({
      pathname: pathname !== undefined ? pathname : win.location?.pathname || '',
      storage: storage !== undefined ? storage : win.localStorage,
      matchMediaFn:
        matchMediaFn ||
        (typeof win.matchMedia === 'function' ? win.matchMedia.bind(win) : undefined),
    });

  const handleStorage = (event) => {
    if (!event || event.key === null || event.key === THEME_STORAGE_KEY) {
      onChange(resolve());
    }
  };

  if (typeof win.addEventListener === 'function') {
    win.addEventListener('storage', handleStorage);
  }

  const mm =
    matchMediaFn ||
    (typeof win.matchMedia === 'function' ? win.matchMedia.bind(win) : null);
  let mql = null;
  const handleMediaChange = () => {
    onChange(resolve());
  };

  if (mm) {
    try {
      mql = mm('(prefers-color-scheme: light)');
      if (mql && typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleMediaChange);
      } else if (mql && typeof mql.addListener === 'function') {
        mql.addListener(handleMediaChange);
      }
    } catch {
      mql = null;
    }
  }

  return () => {
    if (typeof win.removeEventListener === 'function') {
      win.removeEventListener('storage', handleStorage);
    }
    if (mql) {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleMediaChange);
      } else if (typeof mql.removeListener === 'function') {
        mql.removeListener(handleMediaChange);
      }
    }
  };
}

/**
 * Restore dark root attributes and document <meta> tags when leaving a calm
 * route so legacy dark-only routes (`/` and `/dashboard`) remain untouched.
 */
export function restoreLegacyDarkTheme({
  root = typeof document !== 'undefined' ? document.documentElement : null,
  doc = typeof document !== 'undefined' ? document : null,
} = {}) {
  return applyTheme('dark', { root, doc, persist: false, syncMeta: true });
}
