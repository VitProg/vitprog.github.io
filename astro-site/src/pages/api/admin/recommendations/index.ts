import type { APIRoute } from 'astro';
import {
  createRecommendation,
  listAllRecommendations,
} from '../../../../lib/recommendations';
import {
  authorizeRecommendationRequest,
  errorResponse,
  jsonResponse,
  readJsonObject,
  recommendationInputFrom,
} from '../../../../lib/recommendation-api';

export const prerender = false;

export const GET: APIRoute = ({ request }) => {
  const authorized = authorizeRecommendationRequest(request);
  if (authorized instanceof Response) return authorized;
  return jsonResponse({ recommendations: listAllRecommendations() });
};

export const POST: APIRoute = async ({ request, cache }) => {
  const authorized = authorizeRecommendationRequest(request, true);
  if (authorized instanceof Response) return authorized;
  try {
    const body = await readJsonObject(request);
    const recommendation = createRecommendation(recommendationInputFrom(body), authorized.email);
    if (cache.enabled) await cache.invalidate({ tags: ['recommendations'] });
    return jsonResponse({ recommendation }, 201);
  } catch (error) {
    return errorResponse(error);
  }
};
