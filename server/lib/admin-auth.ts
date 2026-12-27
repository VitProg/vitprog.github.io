import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { getDb, initDatabase } from './db';

const SESSION_COOKIE = 'vikbite_admin';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;
const MAX_OTP_ATTEMPTS = 5;
let authTablesReady = false;

export type AdminIdentity = { email: string; expiresAt: number };
export type OtpRequestResult = 'created' | 'not-allowed' | 'rate-limited';
export type OtpVerifyResult =
  | { ok: true; token: string; identity: AdminIdentity }
  | { ok: false; reason: 'invalid' | 'rate-limited' };

function normalizedEmail(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function allowedEmail(): string {
  const configured = normalizedEmail(process.env.ADMIN_ALLOWED_EMAIL ?? '');
  if (process.env.NODE_ENV === 'production' && !isValidEmail(configured)) {
    throw new Error('ADMIN_ALLOWED_EMAIL must contain one valid email address');
  }
  return configured;
}

function secret(name: string, developmentValue: string): string {
  const configured = process.env[name];
  if (configured) {
    if (process.env.NODE_ENV === 'production' && configured.length < 32) {
      throw new Error(`${name} must be at least 32 characters`);
    }
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`${name} must be configured`);
  }
  return developmentValue;
}

function hmac(secretValue: string, value: string): string {
  return createHmac('sha256', secretValue).update(value).digest('hex');
}

function otpHash(email: string, code: string): string {
  return hmac(
    secret('OTP_HASH_SECRET', 'local-otp-secret-change-before-production'),
    `${email}\0${code}`,
  );
}

function sessionHash(token: string): string {
  return hmac(
    secret('ADMIN_SESSION_SECRET', 'local-session-secret-change-before-production'),
    token,
  );
}

export function initAdminAuth(): void {
  allowedEmail();
  if (authTablesReady) {
    return;
  }
  initDatabase();
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_otp_challenges_email_created
      ON otp_challenges(email, created_at DESC);

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_admin_sessions_email
      ON admin_sessions(email, expires_at);

    CREATE TABLE IF NOT EXISTS login_rate_limits (
      key_hash TEXT PRIMARY KEY,
      window_started_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL,
      blocked_until INTEGER NOT NULL DEFAULT 0
    );
  `);
  authTablesReady = true;
}

function rateKey(value: string): string {
  return hmac(
    secret('OTP_HASH_SECRET', 'local-otp-secret-change-before-production'),
    `rate\0${value}`,
  );
}

function takeRateLimit(key: string, now: number, maxAttempts: number, windowMs: number): boolean {
  const db = getDb();
  const hashedKey = rateKey(key);
  const row = db
    .prepare(
      'SELECT window_started_at AS windowStartedAt, attempts, blocked_until AS blockedUntil FROM login_rate_limits WHERE key_hash = ?',
    )
    .get(hashedKey) as
    { windowStartedAt: number; attempts: number; blockedUntil: number } | undefined;

  if (row?.blockedUntil && row.blockedUntil > now) {
    return false;
  }
  if (!row || now - row.windowStartedAt >= windowMs) {
    db.prepare(
      `INSERT INTO login_rate_limits(key_hash, window_started_at, attempts, blocked_until)
      VALUES (?, ?, 1, 0)
      ON CONFLICT(key_hash) DO UPDATE SET window_started_at = excluded.window_started_at,
        attempts = 1, blocked_until = 0`,
    ).run(hashedKey, now);
    return true;
  }
  if (row.attempts >= maxAttempts) {
    db.prepare('UPDATE login_rate_limits SET blocked_until = ? WHERE key_hash = ?').run(
      row.windowStartedAt + windowMs,
      hashedKey,
    );
    return false;
  }
  db.prepare('UPDATE login_rate_limits SET attempts = attempts + 1 WHERE key_hash = ?').run(
    hashedKey,
  );
  return true;
}

export function createOtpChallenge(
  rawEmail: string,
  ip: string,
): { result: OtpRequestResult; code?: string } {
  initAdminAuth();
  const email = normalizedEmail(rawEmail);
  if (!isValidEmail(email) || allowedEmail() !== email) {
    return { result: 'not-allowed' };
  }

  const now = Date.now();
  const db = getDb();
  const create = db.transaction(() => {
    db.prepare(
      'DELETE FROM login_rate_limits WHERE window_started_at < ? AND blocked_until < ?',
    ).run(now - RATE_WINDOW_MS, now);
    if (!takeRateLimit(`request:email:${email}`, now, MAX_REQUESTS_PER_WINDOW, RATE_WINDOW_MS)) {
      return { result: 'rate-limited' as const };
    }
    if (!takeRateLimit(`request:ip:${ip}`, now, MAX_REQUESTS_PER_WINDOW, RATE_WINDOW_MS)) {
      return { result: 'rate-limited' as const };
    }
    if (!takeRateLimit(`resend:${email}`, now, 1, 60_000)) {
      return { result: 'rate-limited' as const };
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    db.prepare(
      'UPDATE otp_challenges SET consumed_at = ? WHERE email = ? AND consumed_at IS NULL',
    ).run(now, email);
    db.prepare(
      `INSERT INTO otp_challenges(id, email, code_hash, created_at, expires_at, consumed_at)
      VALUES (?, ?, ?, ?, ?, NULL)`,
    ).run(
      randomBytes(18).toString('base64url'),
      email,
      otpHash(email, code),
      now,
      now + OTP_TTL_MS,
    );
    return { result: 'created' as const, code };
  });
  return create();
}

export function invalidateOtp(rawEmail: string): void {
  initAdminAuth();
  getDb()
    .prepare('UPDATE otp_challenges SET consumed_at = ? WHERE email = ? AND consumed_at IS NULL')
    .run(Date.now(), normalizedEmail(rawEmail));
}

function constantTimeHexEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, 'hex');
  const b = Buffer.from(right, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function verifyOtpAndCreateSession(
  rawEmail: string,
  rawCode: string,
  ip: string,
): OtpVerifyResult {
  initAdminAuth();
  const email = normalizedEmail(rawEmail);
  if (!isValidEmail(email) || allowedEmail() !== email || !/^\d{6}$/.test(rawCode)) {
    return { ok: false, reason: 'invalid' };
  }

  const now = Date.now();
  const db = getDb();
  const verify = db.transaction((): OtpVerifyResult => {
    db.prepare(
      'DELETE FROM login_rate_limits WHERE window_started_at < ? AND blocked_until < ?',
    ).run(now - RATE_WINDOW_MS, now);
    if (
      !takeRateLimit(`verify:email:${email}`, now, 10, RATE_WINDOW_MS) ||
      !takeRateLimit(`verify:ip:${ip}`, now, 20, RATE_WINDOW_MS)
    ) {
      return { ok: false, reason: 'rate-limited' };
    }
    const challenge = db
      .prepare(
        `SELECT id, code_hash AS codeHash, expires_at AS expiresAt, attempts
      FROM otp_challenges WHERE email = ? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1`,
      )
      .get(email) as
      { id: string; codeHash: string; expiresAt: number; attempts: number } | undefined;
    if (!challenge || challenge.expiresAt <= now || challenge.attempts >= MAX_OTP_ATTEMPTS) {
      if (challenge) {
        db.prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?').run(now, challenge.id);
      }
      return { ok: false, reason: 'invalid' };
    }

    if (!constantTimeHexEqual(challenge.codeHash, otpHash(email, rawCode))) {
      const attempts = challenge.attempts + 1;
      db.prepare('UPDATE otp_challenges SET attempts = ?, consumed_at = ? WHERE id = ?').run(
        attempts,
        attempts >= MAX_OTP_ATTEMPTS ? now : null,
        challenge.id,
      );
      return { ok: false, reason: 'invalid' };
    }

    db.prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?').run(now, challenge.id);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = now + SESSION_TTL_MS;
    db.prepare(
      `INSERT INTO admin_sessions(token_hash, email, created_at, expires_at)
      VALUES (?, ?, ?, ?)`,
    ).run(sessionHash(token), email, now, expiresAt);
    return { ok: true, token, identity: { email, expiresAt } };
  });
  return verify();
}

export function getAdminIdentity(request: Request): AdminIdentity | null {
  initAdminAuth();
  const cookie = request.headers.get('cookie') ?? '';
  const token = cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return null;
  }
  const now = Date.now();
  const row = getDb()
    .prepare(
      `SELECT email, expires_at AS expiresAt FROM admin_sessions
    WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?`,
    )
    .get(sessionHash(token), now) as AdminIdentity | undefined;
  return row && allowedEmail() === normalizedEmail(row.email) ? row : null;
}

export function revokeAdminSession(request: Request): void {
  initAdminAuth();
  const cookie = request.headers.get('cookie') ?? '';
  const token = cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    getDb()
      .prepare(
        'UPDATE admin_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL',
      )
      .run(Date.now(), sessionHash(token));
  }
}

export function sessionCookie(token: string, maxAgeSeconds = SESSION_TTL_MS / 1000): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

export function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) {
    return false;
  }
  const configuredOrigin = process.env.SITE_ORIGIN;
  if (!configuredOrigin && process.env.NODE_ENV === 'production') {
    return false;
  }
  const trusted = configuredOrigin ?? new URL(request.url).origin;
  try {
    return new URL(origin).origin === new URL(trusted).origin;
  } catch {
    return false;
  }
}

export function requestIp(request: Request): string {
  const forwarded = request.headers
    .get('x-forwarded-for')
    ?.split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const candidate = forwarded?.at(-1) ?? request.headers.get('x-real-ip')?.trim();
  return candidate && isIP(candidate) ? candidate : 'unknown';
}
