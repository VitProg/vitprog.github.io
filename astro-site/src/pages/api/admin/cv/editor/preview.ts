import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../../lib/admin-auth';
import { cvProjectionToMarkdown } from '../../../../../lib/cv-editor';
import { cvEditorFingerprint, storeCvImportPreview, storeCvPreview } from '../../../../../lib/cv-admin';
import { getCvDocument, previewCvEditorProjection } from '../../../../../lib/cv';

export const prerender = false;

const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };
const maxRequestBytes = 2 * 1024 * 1024;

export const POST: APIRoute = async ({ request }) => {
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
    const baseRevision = body.baseRevision;
    if (typeof baseRevision !== 'number' || !Number.isSafeInteger(baseRevision) || baseRevision < 1) {
      return Response.json({ ok: false, errors: ['Refresh the editor before previewing changes.'] }, { status: 400, headers });
    }
    const currentRevision = getCvDocument().revision;
    if (baseRevision !== currentRevision) {
      return Response.json({ ok: false, errors: ['The CV changed after this editor was opened. Refresh it before previewing changes.'] }, { status: 409, headers });
    }
    const { locale, projection } = cvProjectionToMarkdown(body.locale, body.projection);
    const preview = previewCvEditorProjection(locale, projection);
    if (!preview.ok || !preview.projection) {
      return Response.json({ ok: false, errors: preview.errors }, { status: 422, headers });
    }

    const previewUrl = `/admin/cv/preview/${storeCvPreview(identity.email, locale, preview.projection)}/`;
    const previewId = storeCvImportPreview(
      identity.email,
      cvEditorFingerprint(locale, JSON.stringify(projection)),
      currentRevision,
    );
    return Response.json({
      ok: true,
      changedBlockCount: preview.changedBlockCount ?? 0,
      structureChanged: preview.structureChanged,
      previews: [{ locale, url: previewUrl }],
      previewId,
    }, { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not preview these CV changes.';
    return Response.json({ ok: false, errors: [message] }, { status: 400, headers });
  }
};
