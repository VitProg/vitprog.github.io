import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { cvProjectionToMarkdown } from '../../../../lib/cv-editor';
import { consumeCvImportPreview, cvEditorFingerprint } from '../../../../lib/cv-admin';
import {
  getCvDocument,
  previewCvEditorProjection,
  publishCvEditorProjection,
} from '../../../../lib/cv';
import { webRequest } from '../../../../lib/runtime';
import { invalidatePublishedCache } from '../../../../lib/published-cache';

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
    const { locale, projection, markdown } = cvProjectionToMarkdown(body.locale, body.projection);
    const baseRevision = body.baseRevision;
    if (
      typeof baseRevision !== 'number' ||
      !Number.isSafeInteger(baseRevision) ||
      baseRevision < 1
    ) {
      return Response.json(
        { ok: false, errors: ['Refresh the editor before publishing changes.'] },
        { status: 400 },
      );
    }
    const currentRevision = getCvDocument().revision;
    if (baseRevision !== currentRevision) {
      return Response.json(
        {
          ok: false,
          errors: [
            'The CV changed after this editor was opened. Refresh it before publishing changes.',
          ],
        },
        { status: 409 },
      );
    }
    const previewId = typeof body.previewId === 'string' ? body.previewId : '';
    const preview = previewCvEditorProjection(locale, projection);
    if (!preview.ok) {
      return Response.json({ ok: false, errors: preview.errors }, { status: 422 });
    }
    if (
      !consumeCvImportPreview(
        previewId,
        identity.email,
        cvEditorFingerprint(locale, JSON.stringify(projection)),
        currentRevision,
      )
    ) {
      return Response.json(
        {
          ok: false,
          errors: [
            'Preview expired or no longer matches these changes. Preview the CV again before publishing.',
          ],
        },
        { status: 409 },
      );
    }
    try {
      const published = publishCvEditorProjection(locale, projection, markdown, identity.email);
      invalidatePublishedCache('published:cv:');
      return { ok: true, revision: published.revision, updatedAt: published.updatedAt };
    } catch {
      return Response.json(
        {
          ok: false,
          errors: ['The CV could not be published. The published version is unchanged.'],
        },
        { status: 500 },
      );
    }
  } catch (error) {
    return Response.json(
      {
        ok: false,
        errors: [error instanceof Error ? error.message : 'Could not publish these CV changes.'],
      },
      { status: 400 },
    );
  }
});
