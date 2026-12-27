import type { APIRoute } from 'astro';
import { createOtpChallenge, invalidateOtp, isTrustedOrigin, requestIp } from '../../../../lib/admin-auth';
import { sendAdminOtpEmail } from '../../../../lib/admin-mail';

export const prerender = false;

const noStore = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };

export const POST: APIRoute = async ({ request }) => {
  if (!isTrustedOrigin(request)) {
    return new Response(JSON.stringify({ ok: false, message: 'Request could not be completed.' }), { status: 403, headers: noStore });
  }

  let email = '';
  try {
    const form = await request.formData();
    const value = form.get('email');
    if (typeof value !== 'string') throw new Error('Missing email');
    email = value;
  } catch {
    return new Response(JSON.stringify({ ok: false, message: 'Enter a valid email address.' }), { status: 400, headers: noStore });
  }

  const challenge = createOtpChallenge(email, requestIp(request));
  if (challenge.result === 'created' && challenge.code) {
    try {
      await sendAdminOtpEmail(email.normalize('NFKC').trim().toLowerCase(), challenge.code);
    } catch {
      invalidateOtp(email);
    }
  }

  // The same status and body are returned for unknown, limited, and failed deliveries.
  return new Response(JSON.stringify({
    ok: true,
    message: 'If this address is allowed, a sign-in code has been sent.',
  }), { status: 202, headers: noStore });
};
