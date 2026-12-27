import { getAdminIdentity, isTrustedOrigin } from '../../../lib/admin-auth';
import { getCvDocument } from '../../../lib/cv';
import { restoreCvRevision } from '../../../lib/cv-admin';
import { webRequest } from '../../../lib/runtime';
import { invalidatePublishedCache } from '../../../lib/published-cache';

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  const request = webRequest(event);
  if (!isTrustedOrigin(request)) {
    return Response.json(
      { ok: false, message: 'Request could not be completed.' },
      { status: 403 },
    );
  }
  const identity = getAdminIdentity(request);
  if (!identity) {
    return Response.json({ ok: false, message: 'Sign in to continue.' }, { status: 401 });
  }
  let revisionId: string;
  try {
    const form = await request.formData();
    const value = form.get('revisionId');
    if (typeof value !== 'string') {
      throw new Error('Choose a revision to restore.');
    }
    revisionId = value;
  } catch (error) {
    return Response.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : 'Choose a revision to restore.',
      },
      { status: 400 },
    );
  }
  try {
    restoreCvRevision(revisionId, identity.email);
    invalidatePublishedCache('published:cv:');
    return { ok: true, revision: getCvDocument().revision };
  } catch (error) {
    return Response.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : 'Could not restore this revision.',
      },
      { status: 422 },
    );
  }
});
