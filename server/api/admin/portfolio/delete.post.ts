import { sendRedirect } from 'h3';
import { getAdminIdentity, isTrustedOrigin } from '../../../lib/admin-auth';
import { deletePortfolioPage, getPortfolioPageById } from '../../../lib/portfolio';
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
    const id = form.get('id');
    if (typeof id !== 'string') {
      throw createError({ statusCode: 400, statusMessage: 'Missing page ID.' });
    }
    if (!getPortfolioPageById(id)) {
      throw createError({ statusCode: 404, statusMessage: 'Page not found.' });
    }
    deletePortfolioPage(id, identity.email);
    invalidatePublishedCache('published:portfolio:');
    return sendRedirect(event, '/admin/portfolio?deleted=1', 303);
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({ statusCode: 400, statusMessage: 'Could not delete the portfolio page.' });
  }
});
