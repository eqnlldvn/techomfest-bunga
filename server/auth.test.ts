import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import type { Request } from 'express';
import {
  checkAuthRateLimit,
  clearSessionCookieHeader,
  hashPassword,
  hashToken,
  isOriginAllowed,
  isValidEmail,
  isValidPassword,
  parseCookies,
  resetAuthRateLimitsForTests,
  sessionCookieHeader,
  verifyPassword,
} from './auth.ts';

function fakeRequest(host: string, protocol = 'http'): Request {
  return {
    protocol,
    headers: {},
    get: (name: string) => (name.toLowerCase() === 'host' ? host : undefined),
  } as unknown as Request;
}

describe('password hashing', () => {
  it('verifies correct password and rejects wrong password', async () => {
    const stored = await hashPassword('rahasia123');
    expect(stored).not.toContain('rahasia123');
    expect(await verifyPassword('rahasia123', stored)).toBe(true);
    expect(await verifyPassword('salah12345', stored)).toBe(false);
  });

  it('rejects malformed stored hash', async () => {
    expect(await verifyPassword('apapun123', 'bukan-hash')).toBe(false);
    expect(await verifyPassword('apapun123', 'scrypt$$')).toBe(false);
  });
});

describe('session token and cookie helpers', () => {
  it('hashes token deterministically', () => {
    expect(hashToken('token-a')).toBe(hashToken('token-a'));
    expect(hashToken('token-a')).not.toBe(hashToken('token-b'));
    expect(hashToken('token-a')).not.toBe('token-a');
  });

  it('parses cookie header', () => {
    expect(parseCookies('a=1; bunga_session=abc%20def; c=3')).toEqual({
      a: '1',
      bunga_session: 'abc def',
      c: '3',
    });
    expect(parseCookies(undefined)).toEqual({});
  });

  it('adds HttpOnly, SameSite, Max-Age, and Secure only when requested', () => {
    const plain = sessionCookieHeader('tok', false);
    expect(plain).toContain('HttpOnly');
    expect(plain).toContain('SameSite=Lax');
    expect(plain).toContain('Max-Age=2592000');
    expect(plain).not.toContain('Secure');
    expect(sessionCookieHeader('tok', true)).toContain('Secure');
    expect(clearSessionCookieHeader(false)).toContain('Max-Age=0');
  });
});

describe('validation and rate limit', () => {
  beforeEach(() => {
    resetAuthRateLimitsForTests();
  });

  it('validates email and password length', () => {
    expect(isValidEmail('nama@contoh.com')).toBe(true);
    expect(isValidEmail('bukan-email')).toBe(false);
    expect(isValidPassword('12345678')).toBe(true);
    expect(isValidPassword('1234567')).toBe(false);
  });

  it('limits register attempts per IP', () => {
    for (let i = 0; i < 5; i += 1) {
      expect(checkAuthRateLimit('register', `u${i}@contoh.com`, '10.0.0.1').allowed).toBe(true);
    }
    expect(checkAuthRateLimit('register', 'u5@contoh.com', '10.0.0.1').allowed).toBe(false);
  });

  it('limits login attempts per email', () => {
    for (let i = 0; i < 10; i += 1) {
      expect(checkAuthRateLimit('login', 'sama@contoh.com', `10.0.0.${i}`).allowed).toBe(true);
    }
    expect(checkAuthRateLimit('login', 'sama@contoh.com', '10.0.0.99').allowed).toBe(false);
  });
});

describe('origin check', () => {
  const original = process.env.APP_URL;
  afterEach(() => {
    if (original === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = original;
  });

  it('accepts request host and APP_URL, rejects unknown or missing origin', () => {
    process.env.APP_URL = 'https://bunga.example.com';
    const req = fakeRequest('localhost:3000');
    expect(isOriginAllowed(req, 'http://localhost:3000')).toBe(true);
    expect(isOriginAllowed(req, 'https://bunga.example.com')).toBe(true);
    expect(isOriginAllowed(req, 'https://jahat.example')).toBe(false);
    expect(isOriginAllowed(req, undefined)).toBe(false);
  });
});
