import { sendRedirect } from 'h3';
import { getAdminIdentity, isTrustedOrigin } from '../../../lib/admin-auth';
import { savePortfolioPage } from '../../../lib/portfolio';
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
    const raw = form.get('pageJson');
    if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > 1024 * 1024) {
      throw createError({
        statusCode: 413,
        statusMessage: 'Page JSON is missing or exceeds 1 MiB.',
      });
    }
    const page = savePortfolioPage(JSON.parse(raw), identity.email);
    invalidatePublishedCache('published:portfolio:');
    return sendRedirect(event, `/admin/portfolio/${page.id}?saved=1`, 303);
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    return new Response(
      error instanceof Error ? error.message : 'Could not save the portfolio page.',
      {
        status: 400,
        headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
      },
    );
  }
});
