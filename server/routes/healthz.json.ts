import { getCvDocument } from '../lib/cv';

export default defineEventHandler((event) => {
  try {
    const cv = getCvDocument();
    if (!cv.content || !cv.content.profile) throw new Error('CV is unavailable.');
    setHeader(event, 'Cache-Control', 'no-store');
    return { status: 'ok' };
  } catch {
    setResponseStatus(event, 503);
    return { status: 'unavailable' };
  }
});
