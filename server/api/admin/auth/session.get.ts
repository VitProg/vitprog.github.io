import { getAdminIdentity } from '../../../lib/admin-auth';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  const identity = getAdminIdentity(webRequest(event));
  if (!identity) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in required.' });
  }
  return { email: identity.email };
});
