export default defineNuxtPlugin((nuxtApp) => {
  let observer: IntersectionObserver | undefined;
  const setupReveals = () => {
    observer?.disconnect();
    if (
      !import.meta.client ||
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const elements = document.querySelectorAll<HTMLElement>('#main .reveal');
    if (!elements.length) {
      return;
    }
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        element.classList.toggle('is-visible', entry.isIntersecting);
        element.classList.toggle(
          'is-above',
          !entry.isIntersecting && entry.boundingClientRect.top < 0,
        );
      }
      document.documentElement.classList.add('reveal-active');
    });
    elements.forEach((element) => observer?.observe(element));
  };
  nuxtApp.hook('page:finish', setupReveals);
  if (import.meta.client) {
    nuxtApp.hook('app:mounted', setupReveals);
  }
});
