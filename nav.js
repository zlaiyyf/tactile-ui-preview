(() => {
  const html = document.documentElement;
  const saved = localStorage.getItem('preview_theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initial = saved || (prefersDark ? 'dark' : 'light');

  function applyTheme(mode) {
    html.classList.remove('light', 'dark');
    html.classList.add(mode);
    localStorage.setItem('preview_theme', mode);
    const btn = document.getElementById('global-theme-btn');
    if (btn) btn.textContent = mode === 'dark' ? '切换浅色' : '切换深色';
    window.dispatchEvent(new Event('themechange'));
  }

  applyTheme(initial);

  window.addEventListener('DOMContentLoaded', () => {
    const isHome = document.body.dataset.page === 'home';
    const bar = document.createElement('div');
    bar.className = 'mobile-topbar';
    bar.innerHTML = isHome
      ? `<span style="color: var(--muted-foreground); letter-spacing: 0.06em;">MOBILE PREVIEW</span>
         <button id="global-theme-btn" type="button">${html.classList.contains('dark') ? '切换浅色' : '切换深色'}</button>`
      : `<a href="./index.html">← 全部原型</a>
         <button id="global-theme-btn" type="button">${html.classList.contains('dark') ? '切换浅色' : '切换深色'}</button>`;

    document.body.prepend(bar);
    document.getElementById('global-theme-btn').addEventListener('click', () => {
      applyTheme(html.classList.contains('dark') ? 'light' : 'dark');
    });
  });
})();
