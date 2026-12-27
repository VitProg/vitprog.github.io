import { getAdminIdentity, isTrustedOrigin } from '../../../lib/admin-auth';
import {
  getCvDocument,
  publishCvBatchImport,
  publishCvImport,
  previewCvBatchImport,
  previewCvImport,
} from '../../../lib/cv';
import { consumeCvImportPreview, cvUploadFingerprint } from '../../../lib/cv-admin';
import { readCvFormData, readCvUpload } from '../../../lib/cv-upload';
import { webRequest } from '../../../lib/runtime';
import { invalidatePublishedCache } from '../../../lib/published-cache';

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
  let upload;
  let previewId: string;
  try {
    const form = await readCvFormData(request);
    upload = await readCvUpload(form);
    previewId = String(form.get('previewId') ?? '');
  } catch (error) {
    return Response.json(
      {
        ok: false,
        errors: [
          error instanceof Error ? error.message : 'Could not read the uploaded Markdown file.',
        ],
      },
      { status: 400 },
    );
  }
  const parts =
    upload.kind === 'batch'
      ? Object.entries(upload.sources).map(([locale, markdown]) => ({
          locale: locale as 'en' | 'ru' | 'es',
          markdown,
        }))
      : [{ locale: upload.locale, markdown: upload.markdown }];
  if (
    !consumeCvImportPreview(
      previewId,
      identity.email,
      cvUploadFingerprint(parts),
      getCvDocument().revision,
    )
  ) {
    return Response.json(
      {
        ok: false,
        errors: [
          'Preview expired or no longer matches these files. Preview the upload again before publishing.',
        ],
      },
      { status: 409 },
    );
  }
  const preview =
    upload.kind === 'batch'
      ? previewCvBatchImport(upload.sources)
      : previewCvImport(upload.locale, upload.markdown);
  if (!preview.ok) {
    return Response.json({ ok: false, errors: preview.errors }, { status: 422 });
  }
  try {
    const published =
      upload.kind === 'batch'
        ? publishCvBatchImport(upload.sources, identity.email)
        : publishCvImport(upload.locale, upload.markdown, identity.email);
    invalidatePublishedCache('published:cv:');
    return { ok: true, revision: published.revision, updatedAt: published.updatedAt };
  } catch {
    return Response.json(
      { ok: false, errors: ['The CV could not be published. The published version is unchanged.'] },
      { status: 500 },
    );
  }
});
