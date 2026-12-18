import { MAX_OFFER_AMOUNT, calculateOffer, validateOfferInput } from '../src/lib/calculator.ts';
import type { CalculationResult, OfferInput, TenorUnit } from '../src/lib/types.ts';

const MONEY_FIELDS = [
  'itemPrice',
  'cashReceived',
  'installment',
  'upfrontFee',
  'recurringFee',
  'totalRepayment',
] as const;

export interface ValidatedOfferPayload {
  label: string;
  input: OfferInput;
  result: CalculationResult;
}

export type OfferPayloadCheck =
  | { ok: true; payload: ValidatedOfferPayload }
  | { ok: false; error: string };

function isNullableMoney(value: unknown): value is number | null {
  if (value === null || value === undefined) return true;
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (!Number.isInteger(value)) return false;
  return value >= 0 && value <= MAX_OFFER_AMOUNT;
}

export function validateLabel(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') return null;
  const label = raw.trim();
  if (!label || label.length > 80) return null;
  return label;
}

export function validateOfferPayload(body: unknown): OfferPayloadCheck {
  const obj = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const rawInput = obj.input;
  if (!rawInput || typeof rawInput !== 'object') {
    return { ok: false, error: 'Data tawaran tidak valid.' };
  }
  const raw = rawInput as Record<string, unknown>;

  for (const field of MONEY_FIELDS) {
    if (!isNullableMoney(raw[field])) {
      return { ok: false, error: 'Nominal tidak valid atau melebihi batas.' };
    }
  }

  const tenorUnit = raw.tenorUnit === 'day' ? 'day' : raw.tenorUnit === 'month' ? 'month' : null;
  if (!tenorUnit) {
    return { ok: false, error: 'Satuan tenor tidak valid.' };
  }

  if (typeof raw.tenor !== 'number' || !Number.isInteger(raw.tenor)) {
    return { ok: false, error: 'Tenor wajib berupa bilangan bulat.' };
  }

  if (raw.singlePayment !== undefined && raw.singlePayment !== null && typeof raw.singlePayment !== 'boolean') {
    return { ok: false, error: 'Mode pelunasan tidak valid.' };
  }

  let lateFeeNote: string | null = null;
  if (raw.lateFeeNote !== undefined && raw.lateFeeNote !== null) {
    if (typeof raw.lateFeeNote !== 'string') {
      return { ok: false, error: 'Catatan denda tidak valid.' };
    }
    lateFeeNote = raw.lateFeeNote.trim().slice(0, 300) || null;
  }

  const input: OfferInput = {
    itemPrice: (raw.itemPrice as number | null | undefined) ?? null,
    cashReceived: (raw.cashReceived as number | null | undefined) ?? null,
    tenor: raw.tenor,
    tenorUnit: tenorUnit as TenorUnit,
    installment: (raw.installment as number | null | undefined) ?? null,
    upfrontFee: (raw.upfrontFee as number | null | undefined) ?? 0,
    recurringFee: (raw.recurringFee as number | null | undefined) ?? 0,
    singlePayment: Boolean(raw.singlePayment),
    totalRepayment: (raw.totalRepayment as number | null | undefined) ?? null,
    lateFeeNote,
  };

  const check = validateOfferInput(input);
  if (check.errors.length > 0) {
    return { ok: false, error: check.errors[0].message };
  }

  const labelInput = obj.label;
  let label: string;
  if (labelInput === undefined || labelInput === null) {
    label = `Tawaran ${input.tenor} ${tenorUnit === 'day' ? 'hari' : 'bulan'}`;
  } else {
    const checkedLabel = validateLabel(labelInput);
    if (!checkedLabel) {
      return { ok: false, error: 'Label wajib diisi dan maksimal 80 karakter.' };
    }
    label = checkedLabel;
  }

  const result = calculateOffer(input);
  return { ok: true, payload: { label, input, result } };
}
