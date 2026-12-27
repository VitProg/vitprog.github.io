import { listAllRecommendations } from '../../../lib/recommendations';
import { authorizeRecommendationRequest, jsonResponse } from '../../../lib/recommendation-api';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler((event) => {
  const authorized = authorizeRecommendationRequest(webRequest(event));
  if (authorized instanceof Response) {
    return authorized;
  }
  return jsonResponse({ recommendations: listAllRecommendations() });
});
