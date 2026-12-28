import { readLimitedFormData } from '../../../lib/form-data';
import { basename } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { getAdminIdentity, isTrustedOrigin } from '../../../lib/admin-auth';
import { portfolioImageMaxBytes, validatePortfolioImage } from '../../../lib/portfolio-image';
import { storePortfolioAsset } from '../../../lib/portfolio';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  const request = webRequest(event);
  if (!isTrustedOrigin(request)) {
    return Response.json({ ok: false, message: 'Forbidden.' }, { status: 403 });
  }
  const identity = getAdminIdentity(request);
  if (!identity) {
    return Response.json({ ok: false, message: 'Sign in again.' }, { status: 401 });
  }
  try {
    const form = await readLimitedFormData(request, portfolioImageMaxBytes + 64 * 1024);
    const file = form.get('image');
    if (!(file instanceof File)) {
      throw new Error('Choose an image to upload.');
    }
    if (file.size < 16 || file.size > portfolioImageMaxBytes) {
      throw new Error('Images must be at most 8 MiB.');
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const image = validatePortfolioImage(bytes);
    const id = randomUUID();
    const rawName =
      basename(file.name || 'portfolio-image')
        // eslint-disable-next-line no-control-regex -- Remove control characters from uploaded filenames.
        .replace(/[\x00-\x1f\x7f]/g, '')
        .slice(0, 180) || 'portfolio-image';
    const checksum = createHash('sha256').update(bytes).digest('hex');
    storePortfolioAsset(
      {
        id,
        mimeType: image.mimeType,
        originalName: rawName,
        width: image.width,
        height: image.height,
        byteSize: bytes.length,
        checksum,
        bytes,
      },
      identity.email,
    );
    return {
      ok: true,
      id,
      mimeType: image.mimeType,
      width: image.width,
      height: image.height,
      byteSize: bytes.length,
      checksum,
    };
  } catch (error) {
    return Response.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : 'Could not upload this image.',
      },
      { status: 400 },
    );
  }
});
