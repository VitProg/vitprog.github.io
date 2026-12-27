import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { getCvDocument } from '../../../../lib/cv';
import { restoreCvRevision } from '../../../../lib/cv-admin';

export const prerender = false;

const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };

export const POST: APIRoute = async ({ request, cache }) => {
  if (!isTrustedOrigin(request)) {
    return Response.json({ ok: false, message: 'Request could not be completed.' }, { status: 403, headers });
  }
  const identity = getAdminIdentity(request);
  if (!identity) return Response.json({ ok: false, message: 'Sign in to continue.' }, { status: 401, headers });

  let revisionId = '';
  try {
    const form = await request.formData();
    const value = form.get('revisionId');
    if (typeof value !== 'string') throw new Error('Choose a revision to restore.');
    revisionId = value;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Choose a revision to restore.';
    return Response.json({ ok: false, message }, { status: 400, headers });
  }

  try {
    restoreCvRevision(revisionId, identity.email);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not restore this revision.';
    return Response.json({ ok: false, message }, { status: 422, headers });
  }
  const revision = getCvDocument().revision;
  if (cache.enabled) {
    try {
      await cache.invalidate({ tags: ['cv:main'] });
    } catch {
      return Response.json({ ok: true, revision, cacheWarning: 'Restored successfully, but cache invalidation needs attention.' }, { headers });
    }
  }
  return Response.json({ ok: true, revision }, { headers });
};
