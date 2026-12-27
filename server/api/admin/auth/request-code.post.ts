import {
  createOtpChallenge,
  invalidateOtp,
  isTrustedOrigin,
  requestIp,
} from '../../../lib/admin-auth';
import { sendAdminOtpEmail } from '../../../lib/admin-mail';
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
  try {
    const form = await request.formData();
    const value = form.get('email');
    if (typeof value !== 'string') {
      throw new Error('Missing email');
    }
    email = value;
  } catch {
    return Response.json({ ok: false, message: 'Enter a valid email address.' }, { status: 400 });
  }
  const challenge = createOtpChallenge(email, requestIp(request));
  if (challenge.result === 'created' && challenge.code) {
    if (process.env.NODE_ENV === 'production') {
      try {
        await sendAdminOtpEmail(email.normalize('NFKC').trim().toLowerCase(), challenge.code);
      } catch {
        invalidateOtp(email);
      }
    } else {
      console.info(`[admin] Development sign-in code: ${challenge.code}`);
    }
  }
  setResponseStatus(event, 202);
  return { ok: true, message: 'If this address is allowed, a sign-in code has been sent.' };
});
