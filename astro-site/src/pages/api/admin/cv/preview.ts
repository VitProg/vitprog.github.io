import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { cvUploadFingerprint, storeCvImportPreview, storeCvPreview } from '../../../../lib/cv-admin';
import { getCvDocument, previewCvBatchImport, previewCvImport } from '../../../../lib/cv';
import { readCvFormData, readCvUpload } from '../../../../lib/cv-upload';

export const prerender = false;

const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };

export const POST: APIRoute = async ({ request }) => {
  if (!isTrustedOrigin(request)) {
    return Response.json({ ok: false, errors: ['Request could not be completed.'] }, { status: 403, headers });
  }
  const identity = getAdminIdentity(request);
  if (!identity) return Response.json({ ok: false, errors: ['Sign in to continue.'] }, { status: 401, headers });

  try {
    const upload = await readCvUpload(await readCvFormData(request));
    const preview = upload.kind === 'batch'
      ? previewCvBatchImport(upload.sources)
      : previewCvImport(upload.locale, upload.markdown);
    if (!preview.ok) return Response.json({ ok: false, ...preview }, { status: 422, headers });

    const projections = upload.kind === 'batch'
      ? (preview.projections ?? {})
      : preview.projection ? { [upload.locale]: preview.projection } : {};
    const links = Object.entries(projections).map(([locale, projection]) => {
      const id = storeCvPreview(identity.email, locale as 'en' | 'ru' | 'es', projection);
      return { locale, url: `/admin/cv/preview/${id}/` };
    });
    const parts = upload.kind === 'batch'
      ? Object.entries(upload.sources).map(([locale, markdown]) => ({ locale: locale as 'en' | 'ru' | 'es', markdown }))
      : [{ locale: upload.locale, markdown: upload.markdown }];
    const previewId = storeCvImportPreview(identity.email, cvUploadFingerprint(parts), getCvDocument().revision);

    return Response.json({
      ok: true,
      changedBlockCount: preview.changedBlockCount ?? 0,
      structureChanged: preview.structureChanged,
      previews: links,
      previewId,
    }, { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not preview this Markdown file.';
    return Response.json({ ok: false, errors: [message] }, { status: 400, headers });
  }
};
