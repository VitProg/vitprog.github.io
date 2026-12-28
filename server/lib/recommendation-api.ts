import { getAdminIdentity, isTrustedOrigin, type AdminIdentity } from './admin-auth';
import { RecommendationValidationError } from './recommendations';

const MAX_JSON_BYTES = 64 * 1024;

export function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function authorizeRecommendationRequest(
  request: Request,
  mutation = false,
): AdminIdentity | Response {
  const identity = getAdminIdentity(request);
  if (!identity) {
    return jsonResponse({ error: 'Sign in required.' }, 401);
  }
  if (mutation && !isTrustedOrigin(request)) {
    return jsonResponse({ error: 'Request origin was rejected.' }, 403);
  }
  return identity;
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const headerLength = Number(request.headers.get('content-length') ?? 0);
  if (headerLength > MAX_JSON_BYTES) {
    throw new RecommendationValidationError('Request is too large.');
  }
  if (!request.body) {
    throw new RecommendationValidationError('Request body is required.');
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > MAX_JSON_BYTES) {
      await reader.cancel();
      throw new RecommendationValidationError('Request is too large.');
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new RecommendationValidationError('Request body must be valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new RecommendationValidationError('Request body must be a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

export function recommendationInputFrom(value: Record<string, unknown>) {
  for (const key of ['avatarAssetId', 'authorProfileUrl', 'relationship']) {
    if (value[key] !== undefined && typeof value[key] !== 'string') {
      throw new RecommendationValidationError('Invalid author details.');
    }
  }
  if (
    typeof value.authorName !== 'string' ||
    typeof value.text !== 'string' ||
    typeof value.locale !== 'string' ||
    typeof value.linkedinUrl !== 'string' ||
    (value.authorRole !== undefined &&
      value.authorRole !== null &&
      typeof value.authorRole !== 'string') ||
    (value.date !== undefined && value.date !== null && typeof value.date !== 'string')
  ) {
    throw new RecommendationValidationError('Recommendation fields have invalid types.');
  }
  return {
    avatarAssetId: value.avatarAssetId as string | undefined,
    authorProfileUrl: value.authorProfileUrl as string | undefined,
    relationship: value.relationship as string | undefined,
    authorName: value.authorName,
    authorRole: value.authorRole as string | null | undefined,
    text: value.text,
    locale: value.locale as 'en' | 'ru' | 'es',
    linkedinUrl: value.linkedinUrl,
    date: value.date as string | null | undefined,
  };
}

export function errorResponse(error: unknown): Response {
  if (error instanceof RecommendationValidationError) {
    return jsonResponse({ error: error.message }, 400);
  }
  return jsonResponse({ error: 'Could not save this recommendation.' }, 500);
}
