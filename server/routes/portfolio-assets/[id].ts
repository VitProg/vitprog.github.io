import { publishAssetFile, assetFilePath, createReadStream } from '../../lib/asset-files';
import { getAdminIdentity } from '../../lib/admin-auth';
import { getPortfolioAsset } from '../../lib/portfolio';
import { webRequest } from '../../lib/runtime';

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id') ?? '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw createError({ statusCode: 404 });
  }
  const request = webRequest(event);
  const preview = getQuery(event).preview === '1';
  if (preview && !getAdminIdentity(request)) {
    throw createError({ statusCode: 404 });
  }
  const asset = getPortfolioAsset(id, preview);
  if (!asset) {
    throw createError({ statusCode: 404 });
  }
  if (!preview) {
    return sendRedirect(event, publishAssetFile(id, asset.mimeType), 302);
  }
  const etag = `"${asset.checksum}"`;
  if (!preview && request.headers.get('if-none-match') === etag) {
    setHeader(event, 'ETag', etag);
    setHeader(event, 'Cache-Control', 'public, max-age=0, must-revalidate');
    setResponseStatus(event, 304);
    return null;
  }
  setHeader(event, 'Content-Type', asset.mimeType);
  setHeader(event, 'Content-Length', asset.byteSize);
  setHeader(event, 'X-Content-Type-Options', 'nosniff');
  setHeader(event, 'Cross-Origin-Resource-Policy', 'same-site');
  setHeader(event, 'ETag', etag);
  setHeader(event, 'Cache-Control', preview ? 'no-store' : 'public, max-age=0, must-revalidate');
  if (preview) {
    setHeader(event, 'Content-Disposition', 'inline');
  }
  return sendStream(event, createReadStream(assetFilePath(id)));
});
