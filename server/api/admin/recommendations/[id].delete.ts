import { deleteRecommendation } from '../../../lib/recommendations';
import {
  authorizeRecommendationRequest,
  errorResponse,
  jsonResponse,
} from '../../../lib/recommendation-api';
import { webRequest } from '../../../lib/runtime';
import { invalidatePublishedCache } from '../../../lib/published-cache';

export default defineEventHandler((event) => {
  const authorized = authorizeRecommendationRequest(webRequest(event), true);
  if (authorized instanceof Response) {
    return authorized;
  }
  try {
    deleteRecommendation(getRouterParam(event, 'id') ?? '', authorized.email);
    invalidatePublishedCache('published:recommendations');
    return jsonResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
});
