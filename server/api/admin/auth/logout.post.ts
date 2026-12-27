import { isTrustedOrigin, revokeAdminSession, sessionCookie } from '../../../lib/admin-auth';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  const request = webRequest(event);
  if (!isTrustedOrigin(request)) {
    return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  revokeAdminSession(request);
  setHeader(event, 'Set-Cookie', sessionCookie('', 0));
  setResponseStatus(event, 204);
  return null;
});
