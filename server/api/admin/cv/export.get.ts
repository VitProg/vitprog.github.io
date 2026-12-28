import { getAdminIdentity } from '../../../lib/admin-auth';
import { isLocale } from '../../../lib/content-locales';
import { cvExportMarkdown, cvExportSchemaUrl, getCvExport } from '../../../lib/cv-export';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  if (!getAdminIdentity(webRequest(event))) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in to continue.' });
  }
  const { locale, variant, format } = getQuery(event);
  if (
    !isLocale(locale) ||
    (variant !== 'full' && variant !== 'short') ||
    (format !== 'md' && format !== 'json')
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Choose a language, version and format.' });
  }
  const document = await getCvExport(locale, variant);
  const filename = `Viktor_Zhokhov_${locale.toUpperCase()}${variant === 'short' ? '_short' : ''}.${format}`;
  setHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`);
  setHeader(event, 'X-Content-Type-Options', 'nosniff');
  if (format === 'json') {
    setHeader(event, 'Content-Type', 'application/json; charset=utf-8');
    setHeader(event, 'Link', `<${cvExportSchemaUrl}>; rel="describedby"`);
    return `${JSON.stringify(document, null, 2)}\n`;
  }
  setHeader(event, 'Content-Type', 'text/markdown; charset=utf-8');
  return cvExportMarkdown(document);
});
