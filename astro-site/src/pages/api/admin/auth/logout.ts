import type { APIRoute } from 'astro';
import { isTrustedOrigin, revokeAdminSession, sessionCookie } from '../../../../lib/admin-auth';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isTrustedOrigin(request)) return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  revokeAdminSession(request);
  return new Response(null, {
    status: 204,
    headers: { 'Cache-Control': 'no-store', 'Set-Cookie': sessionCookie('', 0) },
  });
};
