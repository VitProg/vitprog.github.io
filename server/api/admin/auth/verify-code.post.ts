import {
  isTrustedOrigin,
  requestIp,
  sessionCookie,
  verifyOtpAndCreateSession,
} from '../../../lib/admin-auth';
import { webRequest } from '../../../lib/runtime';

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  const request = webRequest(event);
  if (!isTrustedOrigin(request)) {
    return Response.json(
      { ok: false, message: 'Request could not be completed.' },
      { status: 403 },
    );
  }
  let email: string;
  let code: string;
  try {
    const form = await request.formData();
    const emailValue = form.get('email');
    const codeValue = form.get('code');
    if (typeof emailValue !== 'string' || typeof codeValue !== 'string') {
      throw new Error('Invalid form');
    }
    email = emailValue;
    code = codeValue;
  } catch {
    return Response.json(
      { ok: false, message: 'Enter the email and six-digit code.' },
      { status: 400 },
    );
  }
  const result = verifyOtpAndCreateSession(email, code, requestIp(request));
  if (!result.ok) {
    return Response.json(
      { ok: false, message: 'The code is invalid, expired, or temporarily unavailable.' },
      { status: 401 },
    );
  }
  setHeader(event, 'Set-Cookie', sessionCookie(result.token));
  return { ok: true };
});
