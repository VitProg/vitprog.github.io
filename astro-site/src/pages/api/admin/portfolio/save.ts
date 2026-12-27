import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { savePortfolioPage } from '../../../../lib/portfolio';

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const { request } = context;
  if (!isTrustedOrigin(request)) return new Response('Forbidden', { status: 403 });
  const identity = getAdminIdentity(request);
  if (!identity) return new Response('Unauthorized', { status: 401 });
  try {
    const form = await request.formData();
    const raw = form.get('pageJson');
    if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > 1024 * 1024) return new Response('Page JSON is missing or exceeds 1 MiB.', { status: 413 });
    const page = savePortfolioPage(JSON.parse(raw), identity.email);
    await context.cache.invalidate({ tags: ['portfolio:index', `portfolio:${page.slug}`] });
    return Response.redirect(new URL(`/admin/portfolio/${page.id}?saved=1`, request.url), 303);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save the portfolio page.';
    return new Response(message, { status: 400, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
  }
};
