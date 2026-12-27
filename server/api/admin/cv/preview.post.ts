import { getAdminIdentity, isTrustedOrigin } from '../../../lib/admin-auth';
import { cvUploadFingerprint, storeCvImportPreview, storeCvPreview } from '../../../lib/cv-admin';
import { getCvDocument, previewCvBatchImport, previewCvImport } from '../../../lib/cv';
import { readCvFormData, readCvUpload } from '../../../lib/cv-upload';
import { webRequest } from '../../../lib/runtime';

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
    const upload = await readCvUpload(await readCvFormData(request));
    const preview =
      upload.kind === 'batch'
        ? previewCvBatchImport(upload.sources)
        : previewCvImport(upload.locale, upload.markdown);
    if (!preview.ok) {
      return Response.json({ ...preview }, { status: 422 });
    }
    const projections =
      upload.kind === 'batch'
        ? (preview.projections ?? {})
        : preview.projection
          ? { [upload.locale]: preview.projection }
          : {};
    const previews = Object.entries(projections).map(([locale, projection]) => ({
      locale,
      url: `/admin/cv/preview/${storeCvPreview(identity.email, locale as 'en' | 'ru' | 'es', projection)}/`,
    }));
    const parts =
      upload.kind === 'batch'
        ? Object.entries(upload.sources).map(([locale, markdown]) => ({
            locale: locale as 'en' | 'ru' | 'es',
            markdown,
          }))
        : [{ locale: upload.locale, markdown: upload.markdown }];
    const previewId = storeCvImportPreview(
      identity.email,
      cvUploadFingerprint(parts),
      getCvDocument().revision,
    );
    return {
      ok: true,
      changedBlockCount: preview.changedBlockCount ?? 0,
      structureChanged: preview.structureChanged,
      previews,
      previewId,
    };
  } catch (error) {
    return Response.json(
      {
        ok: false,
        errors: [error instanceof Error ? error.message : 'Could not preview this Markdown file.'],
      },
      { status: 400 },
    );
  }
});
