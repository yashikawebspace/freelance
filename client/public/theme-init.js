// Applies the saved colour scheme before React mounts (no flash of the wrong theme).
// External file, not inline, so the strict CSP (script-src 'self') still applies.
(function () {
  try {
    var mode = localStorage.getItem('mui-mode') || 'light';
    if (mode === 'system') mode = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.classList.add(mode === 'dark' ? 'dark' : 'light');
  } catch (e) {
    document.documentElement.classList.add('light');
  }
})();
