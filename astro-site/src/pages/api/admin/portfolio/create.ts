import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { createPortfolioDraft } from '../../../../lib/portfolio';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isTrustedOrigin(request)) return new Response('Forbidden', { status: 403 });
  const identity = getAdminIdentity(request);
  if (!identity) return new Response('Unauthorized', { status: 401 });
  try {
    const form = await request.formData();
    const slug = form.get('slug');
    if (typeof slug !== 'string') return new Response('Enter a project slug.', { status: 400 });
    const page = createPortfolioDraft(slug);
    return Response.redirect(new URL(`/admin/portfolio/${page.id}`, request.url), 303);
  } catch (error) {
    return new Response(error instanceof Error ? error.message : 'Could not create the draft.', { status: 400 });
  }
};
