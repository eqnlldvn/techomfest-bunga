import { Router } from 'express';
import { getPool } from '../db.ts';
import {
  getUser,
  requireDatabase,
  requireSameOrigin,
  requireUser,
} from '../auth.ts';
import { validateLabel, validateOfferPayload } from '../offerValidation.ts';
import type { OfferInput, TenorUnit } from '../../src/lib/types.ts';

export interface OfferRow {
  id: string;
  user_id: string;
  label: string;
  item_price: string | null;
  cash_received: string | null;
  tenor: number;
  tenor_unit: string;
  installment: string | null;
  upfront_fee: string;
  recurring_fee: string;
  single_payment: boolean;
  total_repayment: string | null;
  late_fee_note: string | null;
  total_paid: string;
  effective_annual: number;
  effective_over_1000: boolean;
  created_at: Date | string;
}

function toNullableNumber(value: string | null): number | null {
  return value === null ? null : Number(value);
}

export function serializeOffer(row: OfferRow) {
  const input: OfferInput = {
    itemPrice: toNullableNumber(row.item_price),
    cashReceived: toNullableNumber(row.cash_received),
    tenor: Number(row.tenor),
    tenorUnit: row.tenor_unit as TenorUnit,
    installment: toNullableNumber(row.installment),
    upfrontFee: Number(row.upfront_fee),
    recurringFee: Number(row.recurring_fee),
    singlePayment: row.single_payment,
    totalRepayment: toNullableNumber(row.total_repayment),
    lateFeeNote: row.late_fee_note,
  };
  return {
    id: row.id,
    label: row.label,
    input,
    totalPaid: Number(row.total_paid),
    effectiveAnnual: Number(row.effective_annual),
    effectiveOver1000Pct: row.effective_over_1000,
    createdAt: row.created_at,
  };
}

export const offersRouter = Router();

offersRouter.use(requireDatabase, requireUser);

offersRouter.get('/', async (req, res) => {
  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }
  try {
    const { rows } = await pool.query<OfferRow>(
      `SELECT * FROM offers WHERE user_id = $1 ORDER BY created_at DESC`,
      [getUser(req).id],
    );
    res.json({ offers: rows.map(serializeOffer) });
  } catch (err) {
    console.error('List offers error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal memuat riwayat.' });
  }
});

offersRouter.post('/', requireSameOrigin, async (req, res) => {
  const check = validateOfferPayload(req.body);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }
  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }
  const { label, input, result } = check.payload;
  try {
    const { rows } = await pool.query<OfferRow>(
      `INSERT INTO offers (
        user_id, label, item_price, cash_received, tenor, tenor_unit, installment,
        upfront_fee, recurring_fee, single_payment, total_repayment, late_fee_note,
        total_paid, effective_annual, effective_over_1000
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      RETURNING *`,
      [
        getUser(req).id,
        label,
        input.itemPrice,
        input.cashReceived,
        input.tenor,
        input.tenorUnit ?? 'month',
        input.installment,
        input.upfrontFee ?? 0,
        input.recurringFee ?? 0,
        Boolean(input.singlePayment),
        input.totalRepayment,
        input.lateFeeNote,
        Math.round(result.totalPaid),
        result.effectiveAnnualRatePct,
        result.effectiveOver1000Pct,
      ],
    );
    res.status(201).json({ offer: serializeOffer(rows[0]) });
  } catch (err) {
    console.error('Create offer error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal menyimpan tawaran.' });
  }
});

offersRouter.patch('/:id', requireSameOrigin, async (req, res) => {
  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }
  const userId = getUser(req).id;
  const offerId = req.params.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(offerId)) {
    res.status(404).json({ error: 'Tawaran tidak ditemukan.' });
    return;
  }
  try {
    const existing = await pool.query<{ label: string }>(
      'SELECT label FROM offers WHERE id = $1 AND user_id = $2',
      [offerId, userId],
    );
    if (existing.rowCount === 0) {
      res.status(404).json({ error: 'Tawaran tidak ditemukan.' });
      return;
    }

    if (req.body?.input === undefined) {
      const label = validateLabel(req.body?.label);
      if (!label) {
        res.status(400).json({ error: 'Label wajib diisi dan maksimal 80 karakter.' });
        return;
      }
      const { rows } = await pool.query<OfferRow>(
        'UPDATE offers SET label = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
        [label, offerId, userId],
      );
      res.json({ offer: serializeOffer(rows[0]) });
      return;
    }

    const check = validateOfferPayload({
      label: req.body?.label ?? existing.rows[0].label,
      input: req.body.input,
    });
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const { label, input, result } = check.payload;
    const { rows } = await pool.query<OfferRow>(
      `UPDATE offers SET
        label = $1, item_price = $2, cash_received = $3, tenor = $4, tenor_unit = $5,
        installment = $6, upfront_fee = $7, recurring_fee = $8, single_payment = $9,
        total_repayment = $10, late_fee_note = $11, total_paid = $12,
        effective_annual = $13, effective_over_1000 = $14
       WHERE id = $15 AND user_id = $16
       RETURNING *`,
      [
        label,
        input.itemPrice,
        input.cashReceived,
        input.tenor,
        input.tenorUnit ?? 'month',
        input.installment,
        input.upfrontFee ?? 0,
        input.recurringFee ?? 0,
        Boolean(input.singlePayment),
        input.totalRepayment,
        input.lateFeeNote,
        Math.round(result.totalPaid),
        result.effectiveAnnualRatePct,
        result.effectiveOver1000Pct,
        offerId,
        userId,
      ],
    );
    res.json({ offer: serializeOffer(rows[0]) });
  } catch (err) {
    console.error('Update offer error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal memperbarui tawaran.' });
  }
});

offersRouter.delete('/:id', requireSameOrigin, async (req, res) => {
  const pool = getPool();
  if (!pool) {
    res.status(503).json({ error: 'Fitur akun sedang tidak tersedia.' });
    return;
  }
  const offerId = req.params.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(offerId)) {
    res.status(404).json({ error: 'Tawaran tidak ditemukan.' });
    return;
  }
  try {
    const result = await pool.query(
      'DELETE FROM offers WHERE id = $1 AND user_id = $2',
      [offerId, getUser(req).id],
    );
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Tawaran tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete offer error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Gagal menghapus tawaran.' });
  }
});
