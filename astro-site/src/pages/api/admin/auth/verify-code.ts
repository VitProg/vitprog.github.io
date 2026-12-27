import type { APIRoute } from 'astro';
import { isTrustedOrigin, requestIp, sessionCookie, verifyOtpAndCreateSession } from '../../../../lib/admin-auth';

export const prerender = false;

const noStore = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };

export const POST: APIRoute = async ({ request }) => {
  if (!isTrustedOrigin(request)) {
    return new Response(JSON.stringify({ ok: false, message: 'Request could not be completed.' }), { status: 403, headers: noStore });
  }

  let email = '';
  let code = '';
  try {
    const form = await request.formData();
    const emailValue = form.get('email');
    const codeValue = form.get('code');
    if (typeof emailValue !== 'string' || typeof codeValue !== 'string') throw new Error('Invalid form');
    email = emailValue;
    code = codeValue;
  } catch {
    return new Response(JSON.stringify({ ok: false, message: 'Enter the email and six-digit code.' }), { status: 400, headers: noStore });
  }

  const result = verifyOtpAndCreateSession(email, code, requestIp(request));
  if (!result.ok) {
    return new Response(JSON.stringify({ ok: false, message: 'The code is invalid, expired, or temporarily unavailable.' }), {
      status: 401,
      headers: noStore,
    });
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { ...noStore, 'Set-Cookie': sessionCookie(result.token) },
  });
};
