import { describe, expect, it } from 'vitest';
import { validateOfferPayload } from './offerValidation.ts';

const validInput = {
  itemPrice: 3_000_000,
  cashReceived: null,
  tenor: 6,
  tenorUnit: 'month',
  installment: 500_000,
  upfrontFee: 60_000,
  recurringFee: 0,
  singlePayment: false,
  totalRepayment: null,
  lateFeeNote: null,
};

describe('validateOfferPayload', () => {
  it('accepts valid payload and generates default label', () => {
    const check = validateOfferPayload({ input: validInput });
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.payload.label).toBe('Tawaran 6 bulan');
    expect(check.payload.result.totalPaid).toBe(60_000 + 6 * 500_000);
  });

  it('accepts custom label and trims it', () => {
    const check = validateOfferPayload({ label: '  Cicilan HP  ', input: validInput });
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.payload.label).toBe('Cicilan HP');
  });

  it('rejects invalid money, tenor, unit, and label', () => {
    expect(validateOfferPayload({ input: { ...validInput, itemPrice: -1 } }).ok).toBe(false);
    expect(validateOfferPayload({ input: { ...validInput, itemPrice: 10.5 } }).ok).toBe(false);
    expect(validateOfferPayload({ input: { ...validInput, itemPrice: 1_000_000_000_001 } }).ok).toBe(false);
    expect(validateOfferPayload({ input: { ...validInput, tenor: 0 } }).ok).toBe(false);
    expect(validateOfferPayload({ input: { ...validInput, tenorUnit: 'year' } }).ok).toBe(false);
    expect(validateOfferPayload({ label: '   ', input: validInput }).ok).toBe(false);
    expect(validateOfferPayload({ label: 'x'.repeat(81), input: validInput }).ok).toBe(false);
    expect(validateOfferPayload({ input: null }).ok).toBe(false);
  });
});
