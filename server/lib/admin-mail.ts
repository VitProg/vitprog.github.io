import { createTransport } from 'nodemailer';

const SMTP_TIMEOUTS = {
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 30_000,
};

export async function sendAdminOtpEmail(to: string, code: string): Promise<void> {
  if (import.meta.env.DEV && process.env.NODE_ENV !== 'production') {
    console.info(`[admin] Development sign-in code: ${code}`);
    return;
  }

  const host = process.env.SMTP_HOST;
  const from = process.env.MAIL_FROM;
  if (!host || !from) {
    throw new Error('SMTP is not configured');
  }

  const port = Number.parseInt(process.env.SMTP_PORT ?? '587', 10);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('SMTP_PORT is invalid');
  }

  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;
  const transporter = createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: process.env.NODE_ENV === 'production' && port !== 465,
    ...SMTP_TIMEOUTS,
    ...(user ? { auth: { user, pass: password ?? '' } } : {}),
  });

  await transporter.sendMail({
    from,
    to,
    subject: 'Your Vikbite admin sign-in code',
    text: `Your sign-in code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
  });
}
