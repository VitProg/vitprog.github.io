import {
  RecommendationValidationError,
  setRecommendationVisibility,
} from '../../../lib/recommendations';
import {
  authorizeRecommendationRequest,
  errorResponse,
  jsonResponse,
  readJsonObject,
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
    if (typeof body.visible !== 'boolean') {
      throw new RecommendationValidationError('Visibility must be true or false.');
    }
    const recommendation = setRecommendationVisibility(
      getRouterParam(event, 'id') ?? '',
      body.visible,
      authorized.email,
    );
    invalidatePublishedCache('published:recommendations');
    return jsonResponse({ recommendation });
  } catch (error) {
    return errorResponse(error);
  }
});
