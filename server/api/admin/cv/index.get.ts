import { getDb, initDatabase } from '../../../lib/db';
import { getCvDocument, getPublishedCv } from '../../../lib/cv';
import { listCvRevisions } from '../../../lib/cv-admin';
import { getAdminIdentity } from '../../../lib/admin-auth';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  if (!getAdminIdentity(webRequest(event))) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in to continue.' });
  }
  const document = getCvDocument();
  initDatabase();
  const rows = getDb()
    .prepare('SELECT locale, source_markdown AS markdown FROM cv_sources ORDER BY locale')
    .all() as Array<{ locale: string; markdown: string }>;
  const sources = Object.fromEntries(rows.map((row) => [row.locale, row.markdown]));
  const projections = {
    en: getPublishedCv('en'),
    ru: getPublishedCv('ru'),
    es: getPublishedCv('es'),
  };
  return { document, sources, projections, revisions: listCvRevisions() };
});
