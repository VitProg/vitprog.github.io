import { createRecommendation } from '../../../lib/recommendations';
import {
  authorizeRecommendationRequest,
  errorResponse,
  jsonResponse,
  readJsonObject,
  recommendationInputFrom,
} from '../../../lib/recommendation-api';
import { webRequest } from '../../../lib/runtime';
import { invalidatePublishedCache } from '../../../lib/published-cache';

export default defineEventHandler(async (event) => {
  const request = webRequest(event);
  const authorized = authorizeRecommendationRequest(request, true);
  if (authorized instanceof Response) {
    return authorized;
  }
  try {
    const body = await readJsonObject(request);
    const recommendation = createRecommendation(recommendationInputFrom(body), authorized.email);
    invalidatePublishedCache('published:recommendations');
    return jsonResponse({ recommendation }, 201);
  } catch (error) {
    return errorResponse(error);
  }
});
