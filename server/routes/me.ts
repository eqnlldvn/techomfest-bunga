import { Router } from 'express';
import { getPool } from '../db.ts';
import {
  clearSessionCookie,
  getUser,
  requireDatabase,
  requireSameOrigin,
  requireUser,
} from '../auth.ts';
import { serializeOffer, type OfferRow } from './offers.ts';

export const meRouter = Router();

meRouter.use(requireDatabase, requireUser);

meRouter.get('/', (req, res) => {
  const user = getUser(req);
  res.json({ user: { id: user.id, email: user.email, createdAt: user.created_at } });
});

meRouter.delete('/', requireSameOrigin, async (req, res) => {
  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }
  try {
    await pool.query('DELETE FROM users WHERE id = $1', [getUser(req).id]);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete account error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal menghapus akun.' });
  }
});

meRouter.get('/export', async (req, res) => {
  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }
  const user = getUser(req);
  try {
    const { rows } = await pool.query<OfferRow>(
      'SELECT * FROM offers WHERE user_id = $1 ORDER BY created_at DESC',
      [user.id],
    );
    res.json({
      exportedAt: new Date().toISOString(),
      user: { id: user.id, email: user.email, createdAt: user.created_at },
      offers: rows.map(serializeOffer),
    });
  } catch (err) {
    console.error('Export error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal mengunduh data.' });
  }
});
