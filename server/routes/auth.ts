import { Router } from 'express';
import { getPool } from '../db.ts';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  checkAuthRateLimit,
  clearSessionCookie,
  createSession,
  hashPassword,
  hashToken,
  isOriginAllowed,
  isValidEmail,
  isValidPassword,
  readSessionToken,
  requireDatabase,
  requireSameOrigin,
  verifyPassword,
} from '../auth.ts';

export const authRouter = Router();

authRouter.use(requireDatabase);

authRouter.post('/register', requireSameOrigin, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
    return;
  }
  if (!isValidPassword(password)) {
    res.status(400).json({
      error: `Kata sandi harus ${MIN_PASSWORD_LENGTH} sampai ${MAX_PASSWORD_LENGTH} karakter.`,
    });
    return;
  }

  const rate = checkAuthRateLimit('register', email, req.ip || req.socket.remoteAddress || 'unknown');
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({ error: 'Terlalu banyak percobaan pendaftaran. Coba lagi nanti.' });
    return;
  }

  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }

  try {
    const passwordHash = await hashPassword(password);
    const { rows } = await pool.query<{ id: string; email: string; created_at: Date | string }>(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, created_at`,
      [email, passwordHash],
    );
    if (rows.length === 0) {
      res.status(409).json({ error: 'Email sudah terdaftar. Silakan masuk.' });
      return;
    }
    const user = rows[0];
    await createSession(req, res, user.id);
    res.status(201).json({ user: { id: user.id, email: user.email, createdAt: user.created_at } });
  } catch (err) {
    console.error('Register error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal membuat akun. Coba lagi nanti.' });
  }
});

authRouter.post('/login', requireSameOrigin, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    return;
  }

  const rate = checkAuthRateLimit('login', email, req.ip || req.socket.remoteAddress || 'unknown');
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({ error: 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.' });
    return;
  }

  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }

  try {
    const { rows } = await pool.query<{
      id: string;
      email: string;
      password_hash: string;
      created_at: Date | string;
    }>('SELECT id, email, password_hash, created_at FROM users WHERE email = $1', [email]);
    const user = rows[0];
    const passwordOk = user ? await verifyPassword(password, user.password_hash) : false;
    if (!user || !passwordOk) {
      res.status(401).json({ error: 'Email atau kata sandi salah.' });
      return;
    }
    await pool.query('UPDATE users SET last_active_at = now() WHERE id = $1', [user.id]);
    await createSession(req, res, user.id);
    res.json({ user: { id: user.id, email: user.email, createdAt: user.created_at } });
  } catch (err) {
    console.error('Login error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal masuk. Coba lagi nanti.' });
  }
});

authRouter.post('/logout', async (req, res) => {
  if (!isOriginAllowed(req, req.get('origin'))) {
    res.status(403).json({ error: 'Permintaan ditolak karena asal tidak valid.' });
    return;
  }
  const token = readSessionToken(req);
  const pool = getPool();
  try {
    if (token && pool) {
      await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    console.error('Logout error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal keluar.' });
  }
});
