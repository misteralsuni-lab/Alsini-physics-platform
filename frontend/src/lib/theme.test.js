import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_STORAGE_KEY,
  normalizeTheme,
  isCalmThemeRoute,
  getStoredTheme,
  resolveInitialTheme,
  applyTheme,
  toggleThemeValue,
} from './theme.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: (key) => store.delete(key),
  };
}

describe('shared CSP-safe theme helpers (src/lib/theme.js)', () => {
  it('allow-lists dark and light themes and rejects invalid input', () => {
    assert.equal(normalizeTheme('dark'), 'dark');
    assert.equal(normalizeTheme('light'), 'light');
    assert.equal(normalizeTheme('auto'), null);
    assert.equal(normalizeTheme(''), null);
    assert.equal(normalizeTheme('<script>'), null);
    assert.equal(normalizeTheme(null), null);
  });

  it('reads stored theme safely and handles throwing storage', () => {
    const mem = createMemoryStorage({ [THEME_STORAGE_KEY]: 'light' });
    assert.equal(getStoredTheme(mem), 'light');

    const bad = createMemoryStorage({ [THEME_STORAGE_KEY]: 'neon' });
    assert.equal(getStoredTheme(bad), null);

    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
    };
    assert.equal(getStoredTheme(blocked), null);
  });

  it('resolves initial theme: defaults to dark on legacy routes, respects stored or calm-route OS light preference', () => {
    assert.equal(resolveInitialTheme({ storedTheme: null, pathname: '/', prefersLight: true }), 'dark');
    assert.equal(resolveInitialTheme({ storedTheme: null, pathname: '/dashboard', prefersLight: true }), 'dark');
    assert.equal(resolveInitialTheme({ storedTheme: null, pathname: '/dev/hero-calm', prefersLight: true }), 'light');
    assert.equal(resolveInitialTheme({ storedTheme: null, pathname: '/dev/hero-calm', prefersLight: false }), 'dark');
    assert.equal(resolveInitialTheme({ storedTheme: 'light', pathname: '/', prefersLight: false }), 'light');
    assert.equal(resolveInitialTheme({ storedTheme: 'dark', pathname: '/dev/hero-calm', prefersLight: true }), 'dark');
  });

  it('identifies calm theme routes accurately', () => {
    assert.equal(isCalmThemeRoute('/dev/hero-calm'), true);
    assert.equal(isCalmThemeRoute('/dev/dashboard-calm'), true);
    assert.equal(isCalmThemeRoute('/'), false);
    assert.equal(isCalmThemeRoute('/dashboard'), false);
  });

  it('applyTheme updates root data-theme, persists valid values, and degrades gracefully on blocked storage', () => {
    const fakeRoot = { dataset: {} };
    const mem = createMemoryStorage();

    const appliedLight = applyTheme('light', { root: fakeRoot, storage: mem });
    assert.equal(appliedLight, 'light');
    assert.equal(fakeRoot.dataset.theme, 'light');
    assert.equal(mem.getItem(THEME_STORAGE_KEY), 'light');

    const appliedFallback = applyTheme('invalid', { root: fakeRoot, storage: mem });
    assert.equal(appliedFallback, 'dark');
    assert.equal(fakeRoot.dataset.theme, 'dark');
    assert.equal(mem.getItem(THEME_STORAGE_KEY), 'dark');

    const blocked = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    assert.equal(applyTheme('light', { root: fakeRoot, storage: blocked }), 'light');
    assert.equal(fakeRoot.dataset.theme, 'light');
  });

  it('toggleThemeValue switches cleanly between dark and light', () => {
    assert.equal(toggleThemeValue('dark'), 'light');
    assert.equal(toggleThemeValue('light'), 'dark');
  });
});
