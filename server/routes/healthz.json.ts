import { getCvDocument } from '../lib/cv';

export default defineEventHandler((event) => {
  try {
    const cv = getCvDocument();
    if (
      cv.content.schemaVersion !== 2 ||
      !cv.content.locales.en?.name ||
      !cv.content.locales.ru?.name ||
      !cv.content.locales.es?.name
    ) {
      throw new Error('CV is unavailable.');
    }
    setHeader(event, 'Cache-Control', 'no-store');
    return { status: 'ok' };
  } catch {
    setResponseStatus(event, 503);
    return { status: 'unavailable' };
  }
});
