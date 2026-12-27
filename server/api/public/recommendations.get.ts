import { listPublishedRecommendations } from '../../lib/recommendations';
import { getCachedPublished } from '../../lib/published-cache';

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-cache');
  return getCachedPublished('published:recommendations', () => listPublishedRecommendations());
});
