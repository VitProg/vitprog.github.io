import { reorderRecommendations } from '../../../lib/recommendations';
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
    if (!Array.isArray(body.ids) || body.ids.some((id) => typeof id !== 'string')) {
      return jsonResponse({ error: 'Order must be a list of recommendation IDs.' }, 400);
    }
    const recommendations = reorderRecommendations(body.ids as string[], authorized.email);
    invalidatePublishedCache('published:recommendations');
    return jsonResponse({ recommendations });
  } catch (error) {
    return errorResponse(error);
  }
});
