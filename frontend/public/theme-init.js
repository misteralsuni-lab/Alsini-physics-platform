(function () {
  var STORAGE_KEY = 'eduvle.theme';
  try {
    var pathname = window.location && window.location.pathname ? window.location.pathname : '';
    var isCalmRoute =
      pathname === '/' ||
      pathname === '/dashboard' ||
      pathname.indexOf('/dashboard/') === 0 ||
      pathname === '/dev/hero-calm' ||
      pathname.indexOf('/dev/hero-calm/') === 0 ||
      pathname === '/dev/dashboard-calm' ||
      pathname.indexOf('/dev/dashboard-calm/') === 0;
    var stored = window.localStorage.getItem(STORAGE_KEY);
    // Dark OLED (#050505) is the initial default unless the user explicitly persisted Light.
    var theme = stored === 'light' || stored === 'dark' ? stored : 'dark';
    document.documentElement.dataset.theme = theme;
    if (isCalmRoute) {
      var cs = document.querySelector('meta[name="color-scheme"]');
      if (cs) cs.setAttribute('content', theme);
      var tc = document.querySelector('meta[name="theme-color"]');
      if (tc) tc.setAttribute('content', theme === 'light' ? '#F8F9FB' : '#050505');
    }
  } catch {
    document.documentElement.dataset.theme = 'dark';
  }
})();
