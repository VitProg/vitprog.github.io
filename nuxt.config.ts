export default defineNuxtConfig({
  compatibilityDate: '2026-12-27',
  devtools: { enabled: true },
  modules: ['@pinia/nuxt', '@nuxt/eslint'],
  ssr: true,
  nitro: { preset: 'node-server' },
  app: { head: { htmlAttrs: { lang: 'en' } } },
  runtimeConfig: { public: { siteUrl: 'https://vikbite.eu' } },
  css: ['~/assets/css/site.css'],
  typescript: { strict: true, typeCheck: false },
});
