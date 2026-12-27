import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { restorePortfolioRevision } from '../../../../lib/portfolio';

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const { request } = context;
  if (!isTrustedOrigin(request)) return new Response('Forbidden', { status: 403 });
  const identity = getAdminIdentity(request);
  if (!identity) return new Response('Unauthorized', { status: 401 });
  try {
    const form = await request.formData();
    const pageId = form.get('pageId'); const revisionId = form.get('revisionId');
    if (typeof pageId !== 'string' || typeof revisionId !== 'string') return new Response('Revision selection is invalid.', { status: 400 });
    const page = restorePortfolioRevision(pageId, revisionId, identity.email);
    await context.cache.invalidate({ tags: ['portfolio:index', `portfolio:${page.slug}`] });
    return Response.redirect(new URL(`/admin/portfolio/${page.id}?restored=1`, request.url), 303);
  } catch (error) {
    return new Response(error instanceof Error ? error.message : 'Could not restore the page revision.', { status: 400 });
  }
};
