import type { APIRoute } from 'astro';
import { getAdminIdentity, isTrustedOrigin } from '../../../../lib/admin-auth';
import { getCvDocument, publishCvBatchImport, publishCvImport, previewCvBatchImport, previewCvImport } from '../../../../lib/cv';
import { consumeCvImportPreview, cvUploadFingerprint } from '../../../../lib/cv-admin';
import { readCvFormData, readCvUpload } from '../../../../lib/cv-upload';

export const prerender = false;

const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };

export const POST: APIRoute = async ({ request, cache }) => {
  if (!isTrustedOrigin(request)) {
    return Response.json({ ok: false, errors: ['Request could not be completed.'] }, { status: 403, headers });
  }
  const identity = getAdminIdentity(request);
  if (!identity) return Response.json({ ok: false, errors: ['Sign in to continue.'] }, { status: 401, headers });

  let upload;
  let previewId = '';
  try {
    const form = await readCvFormData(request);
    upload = await readCvUpload(form);
    previewId = String(form.get('previewId') ?? '');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not read the uploaded Markdown file.';
    return Response.json({ ok: false, errors: [message] }, { status: 400, headers });
  }

  const parts = upload.kind === 'batch'
    ? Object.entries(upload.sources).map(([locale, markdown]) => ({ locale: locale as 'en' | 'ru' | 'es', markdown }))
    : [{ locale: upload.locale, markdown: upload.markdown }];
  if (!consumeCvImportPreview(previewId, identity.email, cvUploadFingerprint(parts), getCvDocument().revision)) {
    return Response.json({ ok: false, errors: ['Preview expired or no longer matches these files. Preview the upload again before publishing.'] }, { status: 409, headers });
  }

  const preview = upload.kind === 'batch'
    ? previewCvBatchImport(upload.sources)
    : previewCvImport(upload.locale, upload.markdown);
  if (!preview.ok) return Response.json({ ok: false, errors: preview.errors }, { status: 422, headers });

  let published;
  try {
    published = upload.kind === 'batch'
      ? publishCvBatchImport(upload.sources, identity.email)
      : publishCvImport(upload.locale, upload.markdown, identity.email);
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
};
