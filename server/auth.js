import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { getSql } from './database.js';
import { ApiError } from './http.js';

const TOKEN_LIFETIME_MS = 4 * 60 * 60 * 1000;

function getAuthConfig() {
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!password || password.length < 16 || !secret || secret.length < 32) {
    throw new ApiError(
      503,
      'Admin login needs ADMIN_PASSWORD (at least 16 characters) and ADMIN_SESSION_SECRET (at least 32 characters) configured in Vercel.',
    );
  }
  return { password, secret };
}

function sign(expiry, secret) {
  return createHmac('sha256', secret).update(String(expiry)).digest('base64url');
}

export async function enforceAdminLoginRateLimit(headers) {
  const { secret } = getAuthConfig();
  const forwardedAddress = headers['x-nf-client-connection-ip']
    || headers['x-forwarded-for']
    || headers['x-real-ip']
    || 'unknown';
  const clientAddress = String(forwardedAddress).split(',')[0].trim() || 'unknown';
  const fingerprint = createHmac('sha256', secret).update(clientAddress).digest('hex');
  const sql = getSql();
  const rows = await sql`
    INSERT INTO waitlist_admin_login_limits (ip_fingerprint, window_started_at, attempts)
    VALUES (${fingerprint}, now(), 1)
    ON CONFLICT (ip_fingerprint) DO UPDATE
    SET window_started_at = CASE
          WHEN waitlist_admin_login_limits.window_started_at <= now() - interval '15 minutes' THEN now()
          ELSE waitlist_admin_login_limits.window_started_at
        END,
        attempts = CASE
          WHEN waitlist_admin_login_limits.window_started_at <= now() - interval '15 minutes' THEN 1
          ELSE waitlist_admin_login_limits.attempts + 1
        END
    RETURNING attempts
  `;
  if (Number(rows[0].attempts) > 10) {
    throw new ApiError(429, 'Too many sign-in attempts. Please wait 15 minutes and try again.');
  }
  await sql`
    DELETE FROM waitlist_admin_login_limits
    WHERE window_started_at < now() - interval '24 hours'
  `;
}

export function createAdminSession(password) {
  const config = getAuthConfig();
  const submittedHash = createHash('sha256').update(String(password)).digest();
  const expectedHash = createHash('sha256').update(config.password).digest();
  if (!timingSafeEqual(submittedHash, expectedHash)) {
    throw new ApiError(401, 'Incorrect password.');
  }

  const expiry = Date.now() + TOKEN_LIFETIME_MS;
  return { token: `${expiry}.${sign(expiry, config.secret)}`, expiresAt: expiry };
}

export function requireAdmin(headers) {
  const config = getAuthConfig();
  const authorization = headers.authorization || headers.Authorization || '';
  const match = /^Bearer ([0-9]+\.[A-Za-z0-9_-]+)$/.exec(authorization);
  if (!match) throw new ApiError(401, 'Please sign in to continue.');

  const [expiry, signature] = match[1].split('.');
  const expected = sign(expiry, config.secret);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    signatureBuffer.length !== expectedBuffer.length
    || !timingSafeEqual(signatureBuffer, expectedBuffer)
    || Number(expiry) <= Date.now()
  ) {
    throw new ApiError(401, 'Your admin session has expired. Please sign in again.');
  }
}
