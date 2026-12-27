import { sendRedirect } from 'h3';
import { getAdminIdentity, isTrustedOrigin } from '../../../lib/admin-auth';
import { restorePortfolioRevision } from '../../../lib/portfolio';
import { webRequest } from '../../../lib/runtime';
import { invalidatePublishedCache } from '../../../lib/published-cache';

export default defineEventHandler(async (event) => {
  const request = webRequest(event);
  if (!isTrustedOrigin(request)) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' });
  }
  const identity = getAdminIdentity(request);
  if (!identity) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });
  }
  try {
    const form = await request.formData();
    const pageId = form.get('pageId');
    const revisionId = form.get('revisionId');
    if (typeof pageId !== 'string' || typeof revisionId !== 'string') {
      throw createError({ statusCode: 400, statusMessage: 'Revision selection is invalid.' });
    }
    const page = restorePortfolioRevision(pageId, revisionId, identity.email);
    invalidatePublishedCache('published:portfolio:');
    return sendRedirect(event, `/admin/portfolio/${page.id}?restored=1`, 303);
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 400,
      statusMessage:
        error instanceof Error ? error.message : 'Could not restore the page revision.',
    });
  }
});
