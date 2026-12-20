// Runs before the page is drawn, so the saved theme does not flash.
(() => {
  const root = document.documentElement;
  let saved = null;
  // Storage may be blocked by the browser; the page then follows the system theme.
  try { saved = localStorage.getItem('theme'); } catch { saved = null; }
  const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'dark' : 'light';
  addEventListener('DOMContentLoaded', () => {
    document.getElementById('theme').addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', root.dataset.theme); } catch { /* the choice lasts until the page is closed */ }
    });
  });
})();
