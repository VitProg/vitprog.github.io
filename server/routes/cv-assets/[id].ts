import { getAdminIdentity } from '../../lib/admin-auth';
import { getCvDocument } from '../../lib/cv';
import { experienceAssetIds } from '../../lib/cv-media';
import { listPublishedRecommendations } from '../../lib/recommendations';
import { getPortfolioAsset } from '../../lib/portfolio';
import { webRequest } from '../../lib/runtime';

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const request = webRequest(event);
  const admin = Boolean(getAdminIdentity(request));
  const referenced = Object.values(getCvDocument().content.locales).some(
    (locale) =>
      experienceAssetIds(locale.experience).includes(id) ||
      locale.certifications.some((item) => item.imageAssetId === id),
  );
  if (
    !referenced &&
    !admin &&
    !listPublishedRecommendations().some((item) => item.avatarAssetId === id)
  ) {
    throw createError({ statusCode: 404 });
  }
  const image = getPortfolioAsset(id, true);
  if (!image) {
    throw createError({ statusCode: 404 });
  }
  setHeader(event, 'Content-Type', image.mimeType);
  setHeader(event, 'X-Content-Type-Options', 'nosniff');
  setHeader(event, 'Cache-Control', admin ? 'no-store' : 'public, max-age=0, must-revalidate');
  setHeader(event, 'Cross-Origin-Resource-Policy', 'same-site');
  return new Uint8Array(image.bytes);
});
