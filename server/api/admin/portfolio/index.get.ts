import { listAdminPortfolioPages } from '../../../lib/portfolio';
import { getAdminIdentity } from '../../../lib/admin-auth';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  if (!getAdminIdentity(webRequest(event))) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in to continue.' });
  }
  return { pages: listAdminPortfolioPages() };
});
