import type { APIRoute } from 'astro';
import {
  deleteRecommendation,
  RecommendationValidationError,
  setRecommendationVisibility,
  updateRecommendation,
} from '../../../../lib/recommendations';
import {
  authorizeRecommendationRequest,
  errorResponse,
  jsonResponse,
  readJsonObject,
  recommendationInputFrom,
} from '../../../../lib/recommendation-api';

export const prerender = false;

export const PUT: APIRoute = async ({ params, request, cache }) => {
  const authorized = authorizeRecommendationRequest(request, true);
  if (authorized instanceof Response) return authorized;
  try {
    const body = await readJsonObject(request);
    const recommendation = updateRecommendation(params.id ?? '', recommendationInputFrom(body), authorized.email);
    if (cache.enabled) await cache.invalidate({ tags: ['recommendations'] });
    return jsonResponse({ recommendation });
  } catch (error) {
    return errorResponse(error);
  }
};

export const PATCH: APIRoute = async ({ params, request, cache }) => {
  const authorized = authorizeRecommendationRequest(request, true);
  if (authorized instanceof Response) return authorized;
  try {
    const body = await readJsonObject(request);
    if (typeof body.visible !== 'boolean') throw new RecommendationValidationError('Visibility must be true or false.');
    const recommendation = setRecommendationVisibility(params.id ?? '', body.visible, authorized.email);
    if (cache.enabled) await cache.invalidate({ tags: ['recommendations'] });
    return jsonResponse({ recommendation });
  } catch (error) {
    return errorResponse(error);
  }
};

export const DELETE: APIRoute = async ({ params, request, cache }) => {
  const authorized = authorizeRecommendationRequest(request, true);
  if (authorized instanceof Response) return authorized;
  try {
    deleteRecommendation(params.id ?? '', authorized.email);
    if (cache.enabled) await cache.invalidate({ tags: ['recommendations'] });
    return jsonResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
};
