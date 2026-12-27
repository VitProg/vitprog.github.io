import { toWebRequest, type H3Event } from 'h3';

export function webRequest(event: H3Event): Request {
  return toWebRequest(event);
}
