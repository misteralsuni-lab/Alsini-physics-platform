import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_STORAGE_KEY,
  CALM_THEME_META,
  normalizeTheme,
  isCalmThemeRoute,
  getStoredTheme,
  resolveInitialTheme,
  syncThemeMeta,
  applyTheme,
  toggleThemeValue,
  toggleCalmTheme,
  subscribeToThemeChanges,
  restoreLegacyDarkTheme,
} from './theme.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: (key) => store.delete(key),
  };
}

function createMockDoc() {
  const attrs = {
    'meta[name="color-scheme"]': { content: 'dark' },
    'meta[name="theme-color"]': { content: '#050505' },
  };
  return {
    attrs,
    querySelector(selector) {
      if (!attrs[selector]) return null;
      return {
        setAttribute(name, val) {
          attrs[selector][name] = val;
        },
        getAttribute(name) {
          return attrs[selector][name];
        },
      };
    },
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

  it('resolves initial theme: defaults to Dark OLED (#050505) unless a valid stored preference exists', () => {
    assert.equal(resolveInitialTheme({ storedTheme: null, pathname: '/' }), 'dark');
    assert.equal(resolveInitialTheme({ storedTheme: null, pathname: '/dashboard' }), 'dark');
    assert.equal(resolveInitialTheme({ storedTheme: null, pathname: '/dev/hero-calm' }), 'dark');
    assert.equal(resolveInitialTheme({ storedTheme: 'light', pathname: '/dev/hero-calm' }), 'light');
    assert.equal(resolveInitialTheme({ storedTheme: 'dark', pathname: '/dev/hero-calm' }), 'dark');
  });

  it('identifies calm theme routes accurately', () => {
    assert.equal(isCalmThemeRoute('/'), true);
    assert.equal(isCalmThemeRoute('/dashboard'), true);
    assert.equal(isCalmThemeRoute('/dashboard/unit/1/chapter/2'), true);
    assert.equal(isCalmThemeRoute('/dev/hero-calm'), true);
    assert.equal(isCalmThemeRoute('/dev/dashboard-calm'), true);
    assert.equal(isCalmThemeRoute('/auth'), false);
    assert.equal(isCalmThemeRoute('/privacy'), false);
    assert.equal(isCalmThemeRoute('/update-password'), false);
  });

  it('applyTheme updates root data-theme, persists valid values, syncs meta when requested, and degrades gracefully on blocked storage', () => {
    const fakeRoot = { dataset: {} };
    const mem = createMemoryStorage();
    const doc = createMockDoc();

    const appliedLight = applyTheme('light', { root: fakeRoot, storage: mem, doc, syncMeta: true });
    assert.equal(appliedLight, 'light');
    assert.equal(fakeRoot.dataset.theme, 'light');
    assert.equal(mem.getItem(THEME_STORAGE_KEY), 'light');
    assert.equal(doc.attrs['meta[name="color-scheme"]'].content, CALM_THEME_META.light.colorScheme);
    assert.equal(doc.attrs['meta[name="theme-color"]'].content, CALM_THEME_META.light.themeColor);

    const appliedFallback = applyTheme('invalid', { root: fakeRoot, storage: mem, doc, syncMeta: true });
    assert.equal(appliedFallback, 'dark');
    assert.equal(fakeRoot.dataset.theme, 'dark');
    assert.equal(mem.getItem(THEME_STORAGE_KEY), 'dark');
    assert.equal(doc.attrs['meta[name="theme-color"]'].content, CALM_THEME_META.dark.themeColor);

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

  it('toggleCalmTheme toggles between Dark OLED and Light Mineral Indigo and persists selection', () => {
    const fakeRoot = { dataset: {} };
    const mem = createMemoryStorage();
    const doc = createMockDoc();

    const toLight = toggleCalmTheme('dark', { root: fakeRoot, storage: mem, doc });
    assert.equal(toLight, 'light');
    assert.equal(mem.getItem(THEME_STORAGE_KEY), 'light');
    assert.equal(fakeRoot.dataset.theme, 'light');
    assert.equal(doc.attrs['meta[name="theme-color"]'].content, '#F8F9FB');

    const backToDark = toggleCalmTheme('light', { root: fakeRoot, storage: mem, doc });
    assert.equal(backToDark, 'dark');
    assert.equal(mem.getItem(THEME_STORAGE_KEY), 'dark');
    assert.equal(fakeRoot.dataset.theme, 'dark');
    assert.equal(doc.attrs['meta[name="theme-color"]'].content, '#050505');
  });

  it('subscribeToThemeChanges syncs cross-tab storage events and cleans up listeners', () => {
    let storageListener = null;
    const mem = createMemoryStorage();

    const fakeWin = {
      location: { pathname: '/dev/hero-calm' },
      localStorage: mem,
      addEventListener(type, fn) {
        if (type === 'storage') storageListener = fn;
      },
      removeEventListener(type, fn) {
        if (type === 'storage' && storageListener === fn) storageListener = null;
      },
    };

    const observed = [];
    const unsubscribe = subscribeToThemeChanges((next) => observed.push(next), { win: fakeWin });

    mem.setItem(THEME_STORAGE_KEY, 'light');
    storageListener({ key: THEME_STORAGE_KEY });
    assert.deepEqual(observed, ['light']);

    mem.setItem(THEME_STORAGE_KEY, 'dark');
    storageListener({ key: THEME_STORAGE_KEY });
    assert.deepEqual(observed, ['light', 'dark']);

    unsubscribe();
    assert.equal(storageListener, null);
  });

  it('syncThemeMeta and restoreLegacyDarkTheme restore dark defaults without mutating storage', () => {
    const fakeRoot = { dataset: { theme: 'light' } };
    const doc = createMockDoc();
    syncThemeMeta('light', { doc });
    assert.equal(doc.attrs['meta[name="color-scheme"]'].content, 'light');

    const restored = restoreLegacyDarkTheme({ root: fakeRoot, doc });
    assert.equal(restored, 'dark');
    assert.equal(fakeRoot.dataset.theme, 'dark');
    assert.equal(doc.attrs['meta[name="color-scheme"]'].content, 'dark');
    assert.equal(doc.attrs['meta[name="theme-color"]'].content, '#050505');
  });
});
