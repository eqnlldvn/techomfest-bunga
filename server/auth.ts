import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getPool, isDatabaseConfigured } from './db.ts';

export const SESSION_COOKIE_NAME = 'bunga_session';
export const SESSION_TTL_DAYS = 30;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 200;

export interface DbUser {
  id: string;
  email: string;
  created_at: Date | string;
}

export type UserRequest = Request & { user?: DbUser };

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_SALT_BYTES = 16;

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function generateToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  const configured = process.env.SESSION_SECRET?.trim();
  const secret = configured && configured !== 'MY_SESSION_SECRET' ? configured : 'bunga-sebenarnya-dev';
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}

function scryptAsync(password: string, salt: string, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLength, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SCRYPT_SALT_BYTES).toString('hex');
  const derived = await scryptAsync(password, salt, SCRYPT_KEY_LENGTH);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !/^[0-9a-f]+$/i.test(expectedHex ?? '')) {
    return false;
  }
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const derived = await scryptAsync(password, salt, expected.length);
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (!name) continue;
    try {
      result[name] = decodeURIComponent(value);
    } catch {
      result[name] = value;
    }
  }
  return result;
}

function rateLimitFor(kind: 'login' | 'register', email: string, ip: string) {
  const windowMs = kind === 'login' ? 15 * 60_000 : 60 * 60_000;
  const emailMax = kind === 'login' ? 10 : 3;
  const ipMax = kind === 'login' ? 30 : 5;
  const now = Date.now();
  const entries: Array<{ key: string; max: number }> = [
    { key: `${kind}:email:${email}`, max: emailMax },
    { key: `${kind}:ip:${ip}`, max: ipMax },
  ];

  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }

  for (const entry of entries) {
    const bucket = rateBuckets.get(entry.key);
    if (bucket && bucket.resetAt > now && bucket.count >= entry.max) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }
  }

  for (const entry of entries) {
    const bucket = rateBuckets.get(entry.key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(entry.key, { count: 1, resetAt: now + windowMs });
    } else {
      bucket.count += 1;
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function checkAuthRateLimit(
  kind: 'login' | 'register',
  email: string,
  ip: string,
): { allowed: boolean; retryAfterSec: number } {
  return rateLimitFor(kind, email, ip);
}

export function resetAuthRateLimitsForTests(): void {
  rateBuckets.clear();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export function isValidPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH && password.length <= MAX_PASSWORD_LENGTH;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  const value = Array.isArray(proto) ? proto[0] : proto;
  return typeof value === 'string' && value.split(',')[0].trim() === 'https';
}

export function sessionCookieHeader(token: string, secure: boolean): string {
  const maxAge = SESSION_TTL_DAYS * 24 * 60 * 60;
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${
    secure ? '; Secure' : ''
  }`;
}

export function clearSessionCookieHeader(secure: boolean): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  res.setHeader('Set-Cookie', sessionCookieHeader(token, isHttpsRequest(req)));
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.setHeader('Set-Cookie', clearSessionCookieHeader(isHttpsRequest(req)));
}

export function readSessionToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

export function allowedOrigins(req: Request): Set<string> {
  const origins = new Set<string>();
  const host = req.get('host');
  if (host) {
    origins.add(`${req.protocol}://${host}`);
  }
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    try {
      origins.add(new URL(configured).origin);
    } catch {
      // Ignore malformed APP_URL.
    }
  }
  return origins;
}

export function isOriginAllowed(req: Request, origin: string | undefined): boolean {
  return Boolean(origin) && allowedOrigins(req).has(origin as string);
}

export function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  if (!isOriginAllowed(req, req.get('origin'))) {
    res.status(403).json({ error: 'Permintaan ditolak karena asal tidak valid.' });
    return;
  }
  next();
}

export function requireDatabase(_req: Request, res: Response, next: NextFunction): void {
  if (!isDatabaseConfigured()) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }
  next();
}

export async function requireUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = readSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
    return;
  }
  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }
  try {
    const tokenHash = hashToken(token);
    const { rows } = await pool.query<DbUser>(
      `SELECT u.id, u.email, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [tokenHash],
    );
    const user = rows[0];
    if (!user) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Sesi tidak valid atau sudah berakhir.' });
      return;
    }
    (req as UserRequest).user = user;
    await pool.query('UPDATE users SET last_active_at = now() WHERE id = $1', [user.id]);
    next();
  } catch (err) {
    console.error('Auth middleware error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal memeriksa sesi.' });
  }
}

export function getUser(req: Request): DbUser {
  const user = (req as UserRequest).user;
  if (!user) {
    throw new Error('requireUser middleware missing');
  }
  return user;
}

export async function createSession(
  req: Request,
  res: Response,
  userId: string,
): Promise<void> {
  const pool = getPool();
  if (!pool) throw new Error('Database not configured');
  const sessionToken = generateToken();
  await pool.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + ($3 || ' days')::interval)`,
    [userId, hashToken(sessionToken), String(SESSION_TTL_DAYS)],
  );
  setSessionCookie(req, res, sessionToken);
}

export async function cleanupExpiredSessions(): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await pool.query('DELETE FROM sessions WHERE expires_at < now()');
}

export function startAuthCleanupTimer(): void {
  if (!isDatabaseConfigured()) return;
  const timer = setInterval(() => {
    void cleanupExpiredSessions().catch((err) => {
      console.error('Auth cleanup error:', err instanceof Error ? err.message : 'unknown');
    });
  }, 60 * 60_000);
  timer.unref();
}
