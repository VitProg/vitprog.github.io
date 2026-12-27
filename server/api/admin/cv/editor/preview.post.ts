import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { cvProjectionToMarkdown } from '../../../../lib/cv-editor';
import {
  cvEditorFingerprint,
  storeCvImportPreview,
  storeCvPreview,
} from '../../../../lib/cv-admin';
import { getCvDocument, previewCvEditorProjection } from '../../../../lib/cv';
import { webRequest } from '../../../../lib/runtime';

const MAX_BYTES = 2 * 1024 * 1024;

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  const request = webRequest(event);
  if (!isTrustedOrigin(request)) {
    return Response.json(
      { ok: false, errors: ['Request could not be completed.'] },
      { status: 403 },
    );
  }
  const identity = getAdminIdentity(request);
  if (!identity) {
    return Response.json({ ok: false, errors: ['Sign in to continue.'] }, { status: 401 });
  }
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) {
      return Response.json(
        { ok: false, errors: ['CV editor request is too large.'] },
        { status: 413 },
      );
    }
    const raw = await request.text();
    if (Buffer.byteLength(raw, 'utf8') > MAX_BYTES) {
      return Response.json(
        { ok: false, errors: ['CV editor request is too large.'] },
        { status: 413 },
      );
    }
    const body = JSON.parse(raw) as Record<string, unknown>;
    const baseRevision = body.baseRevision;
    if (
      typeof baseRevision !== 'number' ||
      !Number.isSafeInteger(baseRevision) ||
      baseRevision < 1
    ) {
      return Response.json(
        { ok: false, errors: ['Refresh the editor before previewing changes.'] },
        { status: 400 },
      );
    }
    const currentRevision = getCvDocument().revision;
    if (baseRevision !== currentRevision) {
      return Response.json(
        {
          ok: false,
          errors: [
            'The CV changed after this editor was opened. Refresh it before previewing changes.',
          ],
        },
        { status: 409 },
      );
    }
    const { locale, projection } = cvProjectionToMarkdown(body.locale, body.projection);
    const preview = previewCvEditorProjection(locale, projection);
    if (!preview.ok || !preview.projection) {
      return Response.json({ ok: false, errors: preview.errors }, { status: 422 });
    }
    const previewUrl = `/admin/cv/preview/${storeCvPreview(identity.email, locale, preview.projection)}/`;
    const previewId = storeCvImportPreview(
      identity.email,
      cvEditorFingerprint(locale, JSON.stringify(projection)),
      currentRevision,
    );
    return {
      ok: true,
      changedBlockCount: preview.changedBlockCount ?? 0,
      structureChanged: preview.structureChanged,
      previews: [{ locale, url: previewUrl }],
      previewId,
    };
  } catch (error) {
    return Response.json(
      {
        ok: false,
        errors: [error instanceof Error ? error.message : 'Could not preview these CV changes.'],
      },
      { status: 400 },
    );
  }
});
