import { getPortfolioPage, isPortfolioLocale } from '../../../lib/portfolio';
import { getCachedPublished } from '../../../lib/published-cache';

export default defineEventHandler((event) => {
  const locale = getQuery(event).locale;
  if (!isPortfolioLocale(locale))
    throw createError({ statusCode: 400, statusMessage: 'Unsupported locale.' });
  const slug = getRouterParam(event, 'slug') ?? '';
  const page = getCachedPublished(`published:portfolio:page:${slug}:${locale}`, () =>
    getPortfolioPage(slug, locale),
  );
  if (!page) throw createError({ statusCode: 404, statusMessage: 'Portfolio page not found.' });
  setHeader(event, 'Cache-Control', 'no-cache');
  return page;
});
