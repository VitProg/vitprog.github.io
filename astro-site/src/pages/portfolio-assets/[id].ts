import type { APIRoute } from 'astro';
import { getAdminIdentity } from '../../lib/admin-auth';
import { getPortfolioAsset } from '../../lib/portfolio';

export const prerender = false;

export const GET: APIRoute = ({ params, request }) => {
  const id = params.id ?? '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return new Response(null, { status: 404 });
  const preview = new URL(request.url).searchParams.get('preview') === '1';
  if (preview && !getAdminIdentity(request)) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const asset = getPortfolioAsset(id, preview);
  if (!asset) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const etag = `"${asset.checksum}"`;
  if (!preview && request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'public, max-age=0, must-revalidate' } });
  return new Response(new Uint8Array(asset.bytes), {
    headers: {
      'Content-Type': asset.mimeType,
      'Content-Length': String(asset.byteSize),
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-site',
      ETag: etag,
      'Cache-Control': preview ? 'no-store' : 'public, max-age=0, must-revalidate',
      ...(preview ? { 'Content-Disposition': 'inline' } : {}),
    },
  });
};
