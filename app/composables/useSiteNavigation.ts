import type { Locale } from '~/types/content';

export function useSiteNavigation() {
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
  return { locale, labels, localeRoot, languageHref, languageOptions };
}
