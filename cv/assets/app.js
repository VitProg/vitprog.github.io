(() => {
  const root = document.documentElement;
  const theme = document.getElementById('theme');
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const applyTheme = (mode) => {
    if (!['light', 'dark', 'auto'].includes(mode)) mode = 'auto';
    root.dataset.mode = mode;
    root.dataset.theme = mode === 'auto' ? (media.matches ? 'dark' : 'light') : mode;
    if (theme) theme.value = mode;
  };
  applyTheme(root.dataset.mode || 'auto');
  theme?.addEventListener('change', () => {
    applyTheme(theme.value);
    try { localStorage.setItem('vz-theme', theme.value); } catch {}
  });
  media.addEventListener('change', () => {
    if (root.dataset.mode === 'auto') applyTheme('auto');
  });
  document.getElementById('language')?.addEventListener('change', (event) => {
    const path = event.target.value;
    if (['/', '/es/', '/ru/'].includes(path)) window.location.assign(path);
  });
  document.getElementById('print')?.addEventListener('click', () => window.print());
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const blocks = document.querySelectorAll('.job, .project, .details section, .about');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => entry.target.classList.toggle('is-visible', entry.isIntersecting));
    }, { threshold: 0, rootMargin: '0px 0px -16px 0px' });
    blocks.forEach(block => {
      block.classList.add('reveal');
      if (block.getBoundingClientRect().top < window.innerHeight) block.classList.add('is-visible');
      observer.observe(block);
    });
    root.classList.add('reveal-active');
  }
})();
