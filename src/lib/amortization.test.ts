import { describe, expect, it } from 'vitest';
import { buildAmortization, flatEquivalentPerPeriodPct } from './amortization.ts';
import { calculateOffer } from './calculator.ts';

describe('buildAmortization', () => {
  it('rate 0 splits payment evenly into principal until zero', () => {
    const rows = buildAmortization(1000, 250, 0, 4);
    expect(rows.map((row) => Math.round(row.balance))).toEqual([750, 500, 250, 0]);
    expect(rows.every((row) => row.interest === 0)).toBe(true);
  });

  it('ends near zero for P2 monthly offer', () => {
    const result = calculateOffer({
      itemPrice: 3_000_000,
      cashReceived: null,
      tenor: 6,
      tenorUnit: 'month',
      installment: 520_000,
      upfrontFee: 0,
      recurringFee: 0,
      singlePayment: false,
      totalRepayment: null,
      lateFeeNote: null,
    });
    const rows = buildAmortization(
      result.netReceived,
      result.periodicPayment,
      result.perPeriodRate,
      result.tenor,
    );
    expect(rows).toHaveLength(6);
    expect(rows[rows.length - 1].balance).toBeLessThan(1);
  });

  it('ends near zero when upfront fee reduces net received (P5)', () => {
    const result = calculateOffer({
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
    });
    const rows = buildAmortization(
      result.netReceived,
      result.periodicPayment,
      result.perPeriodRate,
      result.tenor,
    );
    expect(rows[rows.length - 1].balance).toBeLessThan(1);
  });

  it('never produces negative balance on extreme negative rate', () => {
    const rows = buildAmortization(1000, 400, -0.5, 12);
    expect(rows.every((row) => row.balance >= 0)).toBe(true);
    expect(rows[rows.length - 1].balance).toBe(0);
  });
});

describe('flatEquivalentPerPeriodPct', () => {
  it('matches the reference example around 2.44% per month', () => {
    expect(flatEquivalentPerPeriodPct(60_255_000, 77_920_572, 12)).toBeCloseTo(2.44, 2);
  });

  it('returns zero for invalid denominator', () => {
    expect(flatEquivalentPerPeriodPct(0, 1000, 12)).toBe(0);
    expect(flatEquivalentPerPeriodPct(1000, 1200, 0)).toBe(0);
  });

  it('supports negative interest when total paid is below base', () => {
    expect(flatEquivalentPerPeriodPct(3_000_000, 2_400_000, 6)).toBeCloseTo(-3.333, 3);
  });
});
