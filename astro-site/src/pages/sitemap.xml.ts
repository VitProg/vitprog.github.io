import type { APIRoute } from 'astro';
import { listPublishedPortfolioRoutes } from '@/lib/portfolio';

const origin = 'https://vikbite.eu';

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export const GET: APIRoute = () => {
  const portfolio = listPublishedPortfolioRoutes();
  const paths = new Set(['/', '/ru/', '/es/', '/portfolio/', '/recommendations/']);
  for (const route of portfolio) {
    paths.add(route.path);
    if (route.locale !== 'en') paths.add(`/${route.locale}/portfolio/`);
  }

  const entries = [...paths].map((path) => `<url><loc>${escapeXml(new URL(path, origin).href)}</loc></url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-cache' } });
};
