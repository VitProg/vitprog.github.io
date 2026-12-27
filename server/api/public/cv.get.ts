import { getPublishedCv, isLocale } from '../../lib/cv';
import { getCachedPublished } from '../../lib/published-cache';

export default defineEventHandler((event) => {
  const locale = getQuery(event).locale;
  if (!isLocale(locale))
    throw createError({ statusCode: 400, statusMessage: 'Unsupported locale.' });
  setHeader(event, 'Cache-Control', 'no-cache');
  return getCachedPublished(`published:cv:${locale}`, () => getPublishedCv(locale));
});
