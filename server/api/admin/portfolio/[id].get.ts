import { getPortfolioPageById, listPortfolioRevisions } from '../../../lib/portfolio';
import { getAdminIdentity } from '../../../lib/admin-auth';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  if (!getAdminIdentity(webRequest(event))) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in to continue.' });
  }
  const id = getRouterParam(event, 'id') ?? '';
  const page = getPortfolioPageById(id);
  if (!page) {
    throw createError({ statusCode: 404, statusMessage: 'Portfolio page not found.' });
  }
  return { page, revisions: listPortfolioRevisions(id) };
});
