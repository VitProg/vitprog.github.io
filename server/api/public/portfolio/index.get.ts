import { isPortfolioLocale, listPortfolioPages } from '../../../lib/portfolio';
import { getCachedPublished } from '../../../lib/published-cache';

export default defineEventHandler((event) => {
  const locale = getQuery(event).locale;
  if (!isPortfolioLocale(locale))
    throw createError({ statusCode: 400, statusMessage: 'Unsupported locale.' });
  setHeader(event, 'Cache-Control', 'no-cache');
  const pages = getCachedPublished(`published:portfolio:index:${locale}`, () =>
    listPortfolioPages(locale),
  );
  return { pages };
});
