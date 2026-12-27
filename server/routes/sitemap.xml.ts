import { listPublishedPortfolioRoutes } from '../lib/portfolio';

const origin = 'https://vikbite.eu';

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export default defineEventHandler((event) => {
  const paths = new Set(['/', '/ru/', '/es/', '/portfolio/', '/recommendations/']);
  for (const route of listPublishedPortfolioRoutes()) {
    paths.add(route.path);
    if (route.locale !== 'en') {
      paths.add(`/${route.locale}/portfolio/`);
    }
  }
  const entries = [...paths].map(
    (path) => `<url><loc>${escapeXml(new URL(path, origin).href)}</loc></url>`,
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8');
  setHeader(event, 'Cache-Control', 'no-cache');
  return xml;
});
