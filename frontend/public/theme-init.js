(function () {
  var STORAGE_KEY = 'eduvle.theme';
  try {
    var stored = window.localStorage.getItem(STORAGE_KEY);
    var theme = stored === 'light' || stored === 'dark' ? stored : null;
    if (!theme) {
      var pathname = window.location && window.location.pathname ? window.location.pathname : '';
      var isCalmRoute =
        pathname === '/dev/hero-calm' ||
        pathname.indexOf('/dev/hero-calm/') === 0 ||
        pathname === '/dev/dashboard-calm' ||
        pathname.indexOf('/dev/dashboard-calm/') === 0;
      var prefersLight =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: light)').matches;
      theme = isCalmRoute && prefersLight ? 'light' : 'dark';
    }
    document.documentElement.dataset.theme = theme;
  } catch {
    document.documentElement.dataset.theme = 'dark';
  }
})();
