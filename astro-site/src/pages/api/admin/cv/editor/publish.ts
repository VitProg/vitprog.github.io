import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../../lib/admin-auth';
import { cvProjectionToMarkdown } from '../../../../../lib/cv-editor';
import { consumeCvImportPreview, cvEditorFingerprint } from '../../../../../lib/cv-admin';
import { getCvDocument, previewCvEditorProjection, publishCvEditorProjection } from '../../../../../lib/cv';

export const prerender = false;

const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };
const maxRequestBytes = 2 * 1024 * 1024;

export const POST: APIRoute = async ({ request, cache }) => {
  if (!isTrustedOrigin(request)) {
    return Response.json({ ok: false, errors: ['Request could not be completed.'] }, { status: 403, headers });
  }
  const identity = getAdminIdentity(request);
  if (!identity) return Response.json({ ok: false, errors: ['Sign in to continue.'] }, { status: 401, headers });

  try {
    if (Number(request.headers.get('content-length') ?? 0) > maxRequestBytes) {
      return Response.json({ ok: false, errors: ['CV editor request is too large.'] }, { status: 413, headers });
    }
    const raw = await request.text();
    if (Buffer.byteLength(raw, 'utf8') > maxRequestBytes) {
      return Response.json({ ok: false, errors: ['CV editor request is too large.'] }, { status: 413, headers });
    }
    const body = JSON.parse(raw) as Record<string, unknown>;
    const { locale, projection, markdown } = cvProjectionToMarkdown(body.locale, body.projection);
    const baseRevision = body.baseRevision;
    if (typeof baseRevision !== 'number' || !Number.isSafeInteger(baseRevision) || baseRevision < 1) {
      return Response.json({ ok: false, errors: ['Refresh the editor before publishing changes.'] }, { status: 400, headers });
    }
    const currentRevision = getCvDocument().revision;
    if (baseRevision !== currentRevision) {
      return Response.json({ ok: false, errors: ['The CV changed after this editor was opened. Refresh it before publishing changes.'] }, { status: 409, headers });
    }
    const previewId = typeof body.previewId === 'string' ? body.previewId : '';
    const preview = previewCvEditorProjection(locale, projection);
    if (!preview.ok) return Response.json({ ok: false, errors: preview.errors }, { status: 422, headers });

    const fingerprint = cvEditorFingerprint(locale, JSON.stringify(projection));
    if (!consumeCvImportPreview(previewId, identity.email, fingerprint, currentRevision)) {
      return Response.json({ ok: false, errors: ['Preview expired or no longer matches these changes. Preview the CV again before publishing.'] }, { status: 409, headers });
    }

    let published;
    try {
      published = publishCvEditorProjection(locale, projection, markdown, identity.email);
    } catch {
      return Response.json({ ok: false, errors: ['The CV could not be published. The published version is unchanged.'] }, { status: 500, headers });
    }

    if (cache.enabled) {
      try {
        await cache.invalidate({ tags: ['cv:main'] });
      } catch {
        return Response.json({ ok: true, revision: published.revision, updatedAt: published.updatedAt, cacheWarning: 'Published successfully, but cache invalidation needs attention.' }, { headers });
      }
    }
    return Response.json({ ok: true, revision: published.revision, updatedAt: published.updatedAt }, { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not publish these CV changes.';
    return Response.json({ ok: false, errors: [message] }, { status: 400, headers });
  }
};
