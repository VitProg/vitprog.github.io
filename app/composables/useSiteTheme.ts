import type { ComputedRef } from 'vue';

export type SiteThemeMode = 'light' | 'dark' | 'auto';

export function useSiteTheme(labels: ComputedRef<{ light: string; dark: string; system: string }>) {
  const themeMode = ref<SiteThemeMode>('auto');
  const themeOptions = computed(
    () =>
      [
        { value: 'light', label: labels.value.light },
        { value: 'dark', label: labels.value.dark },
        { value: 'auto', label: labels.value.system },
      ] as const,
  );
  const currentThemeLabel = computed(
    () =>
      themeOptions.value.find((option) => option.value === themeMode.value)?.label ??
      labels.value.system,
  );
  let themeMedia: MediaQueryList | undefined;

  function handleSystemThemeChange() {
    if (themeMode.value === 'auto') {
      setTheme('auto');
    }
  }

  function setTheme(mode: SiteThemeMode) {
    const root = document.documentElement;
    root.dataset.mode = mode;
    root.dataset.theme = mode === 'auto' ? (themeMedia?.matches ? 'dark' : 'light') : mode;
    themeMode.value = mode;
    try {
      localStorage.setItem('vz-theme', mode);
    } catch {
      /* storage may be disabled */
    }
  }
  onMounted(() => {
    let saved: SiteThemeMode = 'auto';
    try {
      const stored = localStorage.getItem('vz-theme');
      saved = stored === 'light' || stored === 'dark' ? stored : 'auto';
    } catch {
      /* storage may be disabled */
    }
    if (!['light', 'dark', 'auto'].includes(saved)) {
      saved = 'auto';
    }
    themeMedia = window.matchMedia('(prefers-color-scheme: dark)');
    setTheme(saved);
    themeMedia.addEventListener?.('change', handleSystemThemeChange);
  });
  onBeforeUnmount(() => {
    themeMedia?.removeEventListener?.('change', handleSystemThemeChange);
  });

  return { themeMode, themeOptions, currentThemeLabel, setTheme };
}
