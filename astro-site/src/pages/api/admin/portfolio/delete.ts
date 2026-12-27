import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { deletePortfolioPage, getPortfolioPageById } from '../../../../lib/portfolio';

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const { request } = context;
  if (!isTrustedOrigin(request)) return new Response('Forbidden', { status: 403 });
  const identity = getAdminIdentity(request);
  if (!identity) return new Response('Unauthorized', { status: 401 });
  try {
    const form = await request.formData();
    const id = form.get('id');
    if (typeof id !== 'string') return new Response('Missing page ID.', { status: 400 });
    const page = getPortfolioPageById(id);
    if (!page) return new Response('Page not found.', { status: 404 });
    deletePortfolioPage(id, identity.email);
    await context.cache.invalidate({ tags: ['portfolio:index', `portfolio:${page.slug}`] });
    return Response.redirect(new URL('/admin/portfolio?deleted=1', request.url), 303);
  } catch {
    return new Response('Could not delete the portfolio page.', { status: 400 });
  }
};
