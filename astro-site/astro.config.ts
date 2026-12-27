import { defineConfig, memoryCache } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://vikbite.eu',
  output: 'server',
  adapter: node({ mode: 'standalone', bodySizeLimit: 9 * 1024 * 1024 }),
  integrations: [react()],
  cache: {
    provider: memoryCache(),
  },
});
