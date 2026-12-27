import { sendRedirect } from 'h3';
import { getAdminIdentity, isTrustedOrigin } from '../../../lib/admin-auth';
import { createPortfolioDraft } from '../../../lib/portfolio';
import { webRequest } from '../../../lib/runtime';
import { invalidatePublishedCache } from '../../../lib/published-cache';

export default defineEventHandler(async (event) => {
  const request = webRequest(event);
  if (!isTrustedOrigin(request)) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' });
  }
  if (!getAdminIdentity(request)) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });
  }
  try {
    const form = await request.formData();
    const slug = form.get('slug');
    if (typeof slug !== 'string') {
      throw createError({ statusCode: 400, statusMessage: 'Enter a project slug.' });
    }
    const page = createPortfolioDraft(slug);
    invalidatePublishedCache('published:portfolio:');
    return sendRedirect(event, `/admin/portfolio/${page.id}`, 303);
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 400,
      statusMessage: error instanceof Error ? error.message : 'Could not create the draft.',
    });
  }
});
