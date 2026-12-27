import { getAdminIdentity } from '../../../../lib/admin-auth';
import { getCvPreview } from '../../../../lib/cv-admin';
import { webRequest } from '../../../../lib/runtime';

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  const identity = getAdminIdentity(webRequest(event));
  if (!identity) {
    throw createError({ statusCode: 404, statusMessage: 'Preview not found.' });
  }
  const preview = getCvPreview(getRouterParam(event, 'id') ?? '', identity.email);
  if (!preview) {
    throw createError({ statusCode: 404, statusMessage: 'Preview not found.' });
  }
  return { projection: preview.projection, locale: preview.locale };
});
