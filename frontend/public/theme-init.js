// Runs before the page is painted, so that it never flashes the wrong theme.
// ThemeProvider takes over once the app has loaded and applies the same rule.
(function () {
  var theme = 'light';
  try {
    var flags = JSON.parse(localStorage.getItem('feature-flags') || '{}').flags || {};
    var saved = localStorage.getItem('reqforge-theme');
    var systemIsDark = saved === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var allowed = !flags.dark_mode || flags.dark_mode.enabled !== false;
    if (allowed && (saved === 'dark' || systemIsDark)) theme = 'dark';
  } catch {
    // Storage is unavailable: stay light
  }
  document.documentElement.classList.add(theme);
})();
