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
        home: 'Home',
        language: 'Language',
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
        home: 'Главная',
        language: 'Язык',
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
        home: 'Inicio',
        language: 'Idioma',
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
  if (!isPortfolio.value) {
    return code === 'en' ? '/' : `/${code}/`;
  }
  if (activePortfolioSlug.value && availableLocales.value.includes(code)) {
    return `${prefix}/portfolio/${activePortfolioSlug.value}/`;
  }
  return `${prefix}/portfolio/`;
};
const languageOptions: ReadonlyArray<{ code: Locale; name: string }> = [
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
  { code: 'es', name: 'Español' },
];
const themeMode = ref('auto');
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
const activeMobileMenu = ref<'language' | 'theme' | null>(null);
const languagePicker = ref<HTMLElement | null>(null);
const themePicker = ref<HTMLElement | null>(null);
const languageTrigger = ref<HTMLButtonElement | null>(null);
const themeTrigger = ref<HTMLButtonElement | null>(null);

function pickerFor(menu: 'language' | 'theme') {
  return menu === 'language' ? languagePicker.value : themePicker.value;
}

function triggerFor(menu: 'language' | 'theme') {
  return menu === 'language' ? languageTrigger.value : themeTrigger.value;
}

function openMobileMenu(menu: 'language' | 'theme') {
  activeMobileMenu.value = menu;
  void nextTick(() => {
    const root = pickerFor(menu);
    const selected = root?.querySelector<HTMLButtonElement>(
      '[role="menuitemradio"][aria-checked="true"]',
    );
    const first = root?.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
    (selected ?? first)?.focus();
  });
}

function toggleMobileMenu(menu: 'language' | 'theme') {
  if (activeMobileMenu.value === menu) {
    activeMobileMenu.value = null;
    return;
  }
  openMobileMenu(menu);
}

function closeMobileMenu(restoreFocus = false) {
  const menu = activeMobileMenu.value;
  activeMobileMenu.value = null;
  if (restoreFocus && menu) {
    void nextTick(() => triggerFor(menu)?.focus());
  }
}

function handlePickerTriggerKeydown(event: KeyboardEvent, menu: 'language' | 'theme') {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    openMobileMenu(menu);
  }
}

function handlePickerMenuKeydown(event: KeyboardEvent, menu: 'language' | 'theme') {
  const items = Array.from(
    pickerFor(menu)?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
  );
  const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
  let nextIndex = currentIndex;
  if (event.key === 'ArrowDown') {
    nextIndex = (currentIndex + 1) % items.length;
  } else if (event.key === 'ArrowUp') {
    nextIndex = (currentIndex - 1 + items.length) % items.length;
  } else if (event.key === 'Home') {
    nextIndex = 0;
  } else if (event.key === 'End') {
    nextIndex = items.length - 1;
  } else if (event.key === 'Tab') {
    closeMobileMenu();
    return;
  } else {
    return;
  }
  event.preventDefault();
  items[nextIndex]?.focus();
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && activeMobileMenu.value) {
    event.preventDefault();
    closeMobileMenu(true);
  }
}

function handleDocumentPointerdown(event: PointerEvent) {
  if (
    activeMobileMenu.value &&
    !languagePicker.value?.contains(event.target as Node) &&
    !themePicker.value?.contains(event.target as Node)
  ) {
    closeMobileMenu();
  }
}

function chooseLanguage(code: Locale) {
  closeMobileMenu();
  void navigateTo(languageHref(code));
}

function chooseTheme(mode: 'light' | 'dark' | 'auto') {
  setTheme(mode);
  closeMobileMenu(true);
}

let themeMedia: MediaQueryList | undefined;

function handleSystemThemeChange() {
  if (themeMode.value === 'auto') {
    setTheme('auto');
  }
}

function setTheme(mode: string) {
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
  document.addEventListener('keydown', handleDocumentKeydown);
  document.addEventListener('pointerdown', handleDocumentPointerdown);
  let saved = 'auto';
  try {
    saved = localStorage.getItem('vz-theme') || 'auto';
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
  document.removeEventListener('keydown', handleDocumentKeydown);
  document.removeEventListener('pointerdown', handleDocumentPointerdown);
});
</script>

<template>
  <div class="site-layout">
    <a class="skip" href="#main">{{ labels.skip }}</a>
    <header class="top">
      <div class="top-inner">
        <NuxtLink class="brand" :to="localeRoot"
          ><img class="mark" src="/favicon.svg" alt="" width="35" height="35" /><span
            >Viktor Zhokhov</span
          ></NuxtLink
        >
        <nav class="desktop-nav" :aria-label="labels.nav">
          <NuxtLink :to="`${localeRoot}#about`">{{ labels.about }}</NuxtLink><NuxtLink
            :to="`${localeRoot}#experience`"
            >{{ labels.experience }}</NuxtLink
          ><NuxtLink :to="`${localeRoot}#projects`">{{ labels.projects }}</NuxtLink
          ><NuxtLink :to="`${localeRoot}portfolio/`">{{ labels.portfolio }}</NuxtLink
          ><NuxtLink :to="`${localeRoot}#skills`">{{ labels.skills }}</NuxtLink
          ><NuxtLink :to="`${localeRoot}#contact`">{{ labels.contact }}</NuxtLink>
        </nav>
        <nav class="mobile-nav" :aria-label="labels.nav">
          <NuxtLink :to="localeRoot">{{ labels.home }}</NuxtLink>
          <NuxtLink :to="`${localeRoot}portfolio/`">{{ labels.portfolio }}</NuxtLink>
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
          <div ref="languagePicker" class="mobile-picker language-picker">
            <button
              ref="languageTrigger"
              class="mobile-picker-trigger language-trigger"
              type="button"
              :aria-label="`${labels.language}: ${locale.toUpperCase()}`"
              aria-haspopup="menu"
              aria-controls="mobile-language-menu"
              :aria-expanded="activeMobileMenu === 'language'"
              @click="toggleMobileMenu('language')"
              @keydown="handlePickerTriggerKeydown($event, 'language')"
            >
              <span>{{ locale.toUpperCase() }}</span>
              <span class="picker-chevron" aria-hidden="true" />
            </button>
            <div
              v-show="activeMobileMenu === 'language'"
              id="mobile-language-menu"
              class="mobile-picker-menu"
              role="menu"
              :aria-label="labels.language"
              @keydown="handlePickerMenuKeydown($event, 'language')"
            >
              <button
                v-for="option in languageOptions"
                :key="option.code"
                class="mobile-picker-item"
                type="button"
                role="menuitemradio"
                :aria-checked="locale === option.code"
                @click="chooseLanguage(option.code)"
              >
                <span class="picker-code">{{ option.code.toUpperCase() }}</span>
                <span>{{ option.name }}</span>
              </button>
            </div>
          </div>
          <div ref="themePicker" class="mobile-picker theme-picker">
            <button
              ref="themeTrigger"
              class="mobile-picker-trigger theme-trigger"
              type="button"
              :aria-label="`${labels.theme}: ${currentThemeLabel}`"
              aria-haspopup="menu"
              aria-controls="mobile-theme-menu"
              :aria-expanded="activeMobileMenu === 'theme'"
              @click="toggleMobileMenu('theme')"
              @keydown="handlePickerTriggerKeydown($event, 'theme')"
            >
              <ThemeIcons />
              <span class="picker-chevron" aria-hidden="true" />
            </button>
            <div
              v-show="activeMobileMenu === 'theme'"
              id="mobile-theme-menu"
              class="mobile-picker-menu theme-picker-menu"
              role="menu"
              :aria-label="labels.theme"
              @keydown="handlePickerMenuKeydown($event, 'theme')"
            >
              <button
                v-for="option in themeOptions"
                :key="option.value"
                class="mobile-picker-item"
                type="button"
                role="menuitemradio"
                :aria-checked="themeMode === option.value"
                @click="chooseTheme(option.value)"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
          <label class="select-control theme-control"
            ><ThemeIcons class="control-icon" rounded /><span class="sr-only">{{
              labels.theme
            }}</span
            ><select
              :aria-label="labels.theme"
              :value="themeMode"
              @change="setTheme(($event.target as HTMLSelectElement).value)"
            >
              <option v-for="option in themeOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option></select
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
