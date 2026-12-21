// Runs before the page is drawn, so the saved theme does not flash.
(() => {
  const root = document.documentElement;
  let saved = null;
  // Storage may be blocked by the browser; the page then stays dark.
  try { saved = localStorage.getItem('theme'); } catch { saved = null; }
  // Dark is the default whatever the system theme is; only the visitor's own choice of light changes it.
  root.dataset.theme = saved === 'light' ? 'light' : 'dark';
  addEventListener('DOMContentLoaded', () => {
    document.getElementById('theme').addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', root.dataset.theme); } catch { /* the choice lasts until the page is closed */ }
    });
  });
})();
