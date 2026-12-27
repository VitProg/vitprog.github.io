export const prerender = false;

import { getCvDocument } from '@/lib/cv';

export function GET() {
  try {
    const cv = getCvDocument();
    if (!cv.content || !cv.content.profile) throw new Error('CV is unavailable.');
    return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ status: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
