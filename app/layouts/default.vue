<script setup lang="ts">
import type { Locale } from '~/types/content';
const route = useRoute();
const locale = computed<Locale>(() =>
  route.path === '/ru' || route.path.startsWith('/ru/')
    ? 'ru'
    : route.path === '/es' || route.path.startsWith('/es/')
      ? 'es'
      : 'en',
);
useHead(() => ({ htmlAttrs: { lang: locale.value } }));
useResponseHeader('Cache-Control').value = 'no-cache';
const labels = computed(
  () =>
    ({
      en: {
        skip: 'Skip to content',
        about: 'About',
        experience: 'Experience',
        projects: 'Projects',
        portfolio: 'Portfolio',
        skills: 'Skills',
        contact: 'Contact',
        theme: 'Theme',
        light: 'Light',
        dark: 'Dark',
        system: 'System',
        nav: 'Main navigation',
      },
      ru: {
        skip: 'Перейти к содержимому',
        about: 'Обо мне',
        experience: 'Опыт',
        projects: 'Проекты',
        portfolio: 'Портфолио',
        skills: 'Навыки',
        contact: 'Контакты',
        theme: 'Тема',
        light: 'Светлая',
        dark: 'Тёмная',
        system: 'Системная',
        nav: 'Основная навигация',
      },
      es: {
        skip: 'Saltar al contenido',
        about: 'Perfil',
        experience: 'Experiencia',
        projects: 'Proyectos',
        portfolio: 'Portafolio',
        skills: 'Habilidades',
        contact: 'Contacto',
        theme: 'Tema',
        light: 'Claro',
        dark: 'Oscuro',
        system: 'Sistema',
        nav: 'Navegación principal',
      },
    })[locale.value],
);
const isPortfolio = computed(() => route.path.includes('/portfolio'));
const localeRoot = computed(() => (locale.value === 'en' ? '/' : `/${locale.value}/`));
const activePortfolioSlug = computed(() => route.params.slug?.toString());
const availableLocales = useState<Locale[]>('site.availableLocales', () => ['en', 'ru', 'es']);
const languageHref = (code: Locale) => {
  const prefix = code === 'en' ? '' : `/${code}`;
  if (!isPortfolio.value) return code === 'en' ? '/' : `/${code}/`;
  if (activePortfolioSlug.value && availableLocales.value.includes(code))
    return `${prefix}/portfolio/${activePortfolioSlug.value}/`;
  return `${prefix}/portfolio/`;
};
const themeMode = ref('auto');
function setTheme(mode: string) {
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  root.dataset.mode = mode;
  root.dataset.theme = mode === 'auto' ? (media.matches ? 'dark' : 'light') : mode;
  themeMode.value = mode;
  try {
    localStorage.setItem('vz-theme', mode);
  } catch {
    /* storage may be disabled */
  }
}
onMounted(() => {
  let saved = 'auto';
  try {
    saved = localStorage.getItem('vz-theme') || 'auto';
  } catch {
    /* storage may be disabled */
  }
  if (!['light', 'dark', 'auto'].includes(saved)) saved = 'auto';
  setTheme(saved);
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener?.('change', () => {
    if (themeMode.value === 'auto') setTheme('auto');
  });
});
</script>

<template>
  <div class="site-layout">
    <a class="skip" href="#main">{{ labels.skip }}</a>
    <header class="top">
      <div class="top-inner">
        <NuxtLink class="brand" :to="localeRoot"
          ><img class="mark" src="/assets/mark.svg" alt="" width="35" height="35" /><span
            >Viktor Zhokhov</span
          ></NuxtLink
        >
        <nav :aria-label="labels.nav">
          <NuxtLink :to="`${localeRoot}#about`">{{ labels.about }}</NuxtLink><NuxtLink
            :to="`${localeRoot}#experience`"
            >{{ labels.experience }}</NuxtLink
          ><NuxtLink :to="`${localeRoot}#projects`">{{ labels.projects }}</NuxtLink
          ><NuxtLink :to="`${localeRoot}portfolio/`">{{ labels.portfolio }}</NuxtLink
          ><NuxtLink :to="`${localeRoot}#skills`">{{ labels.skills }}</NuxtLink
          ><NuxtLink :to="`${localeRoot}#contact`">{{ labels.contact }}</NuxtLink>
        </nav>
        <div class="settings">
          <div class="langs" aria-label="Language">
            <NuxtLink
              v-for="code in ['en', 'ru', 'es'] as Locale[]"
              :key="code"
              :to="languageHref(code)"
              :aria-current="locale === code ? 'page' : undefined"
              >{{ code.toUpperCase() }}</NuxtLink
            >
          </div>
          <label class="select-control theme-control"
            ><span class="control-icon theme-icons" aria-hidden="true">
              <i data-icon="light"
                ><svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path
                    d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"
                  /></svg
              ></i>
              <i data-icon="dark"
                ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
                  <path d="M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5Z" /></svg
              ></i>
              <i data-icon="auto"
                ><svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                >
                  <rect x="3" y="4" width="18" height="13" rx="2" />
                  <path d="M8 21h8m-4-4v4" /></svg
              ></i> </span
            ><span class="sr-only">{{ labels.theme }}</span
            ><select
              :aria-label="labels.theme"
              :value="themeMode"
              @change="setTheme(($event.target as HTMLSelectElement).value)"
            >
              <option value="light">{{ labels.light }}</option>
              <option value="dark">{{ labels.dark }}</option>
              <option value="auto">{{ labels.system }}</option></select
            ><span class="chevron" aria-hidden="true"
              ><svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m7 10 5 5 5-5" /></svg></span
          ></label>
        </div>
      </div>
    </header>
    <slot />
    <footer>Viktor Zhokhov · Professional portfolio</footer>
  </div>
</template>
