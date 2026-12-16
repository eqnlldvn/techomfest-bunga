import { describe, expect, it } from 'vitest';
import {
  calculateCreditCapacity,
  CAPACITY_SCENARIOS,
  evaluateBenchmarks,
  formatDsrPercent,
  getDsrBand,
  MAX_CREDIT_ROWS,
  parseCapacityRupiah,
  parseRemainingMonths,
  truncateCreditName,
  validateCapacityForm,
  type CapacityFormState,
} from './capacity.ts';

function emptyState(overrides: Partial<CapacityFormState> = {}): CapacityFormState {
  return {
    incomeRaw: '8000000',
    credits: [],
    offerRaw: '',
    offerIsSinglePayment: false,
    ...overrides,
  };
}

function scenarioState(id: string): CapacityFormState {
  const scenario = CAPACITY_SCENARIOS.find((item) => item.id === id);
  if (!scenario) throw new Error(`Scenario ${id} not found`);
  return scenario.state;
}

describe('capacity parsers', () => {
  it('accepts grouped and plain rupiah values', () => {
    expect(parseCapacityRupiah('8.000.000')).toEqual({ kind: 'valid', value: 8_000_000 });
    expect(parseCapacityRupiah(' 500 000 ')).toEqual({ kind: 'valid', value: 500_000 });
    expect(parseCapacityRupiah('')).toEqual({ kind: 'empty', value: null });
  });

  it('rejects negative, decimal, and non-numeric values', () => {
    expect(parseCapacityRupiah('-1.000')).toEqual({ kind: 'valid', value: -1_000 });
    expect(parseCapacityRupiah('8.000,5')).toEqual({ kind: 'invalid', value: null });
    expect(parseCapacityRupiah('abc')).toEqual({ kind: 'invalid', value: null });
    expect(parseRemainingMonths('6,5')).toEqual({ kind: 'invalid', value: null });
    expect(parseRemainingMonths('6.000')).toEqual({ kind: 'valid', value: 6_000 });
  });

  it('truncates credit names to 40 characters', () => {
    expect(truncateCreditName('x'.repeat(50)).length).toBe(40);
    expect(truncateCreditName('Motor')).toBe('Motor');
  });
});

describe('DSR bands and benchmarks', () => {
  it('classifies exact band boundaries', () => {
    expect(getDsrBand(3_000_000, 10_000_000).id).toBe('le_30');
    expect(getDsrBand(3_000_001, 10_000_000).id).toBe('gt_30_35');
    expect(getDsrBand(3_500_000, 10_000_000).id).toBe('gt_30_35');
    expect(getDsrBand(3_500_001, 10_000_000).id).toBe('gt_35_40');
    expect(getDsrBand(4_000_000, 10_000_000).id).toBe('gt_35_40');
    expect(getDsrBand(4_000_001, 10_000_000).id).toBe('gt_40_100');
    expect(getDsrBand(10_000_000, 10_000_000).id).toBe('gt_40_100');
    expect(getDsrBand(10_000_001, 10_000_000).id).toBe('gt_100');
  });

  it('formats very large DSR as >999%', () => {
    expect(formatDsrPercent(999)).toEqual({ display: '999,00%', over999: false });
    expect(formatDsrPercent(1000)).toEqual({ display: '>999%', over999: true });
  });

  it('evaluates headroom and excess at exact benchmarks', () => {
    const within = evaluateBenchmarks(3_000_000, 10_000_000);
    const b30 = within.find((item) => item.pct === 30);
    expect(b30?.isWithinOrEqual).toBe(true);
    expect(b30?.headroomRupiah).toBe(0);
    expect(b30?.excessRupiah).toBe(0);

    const above = evaluateBenchmarks(3_000_001, 10_000_000);
    const b30Above = above.find((item) => item.pct === 30);
    expect(b30Above?.isWithinOrEqual).toBe(false);
    expect(b30Above?.excessRupiah).toBe(1);

    const below = evaluateBenchmarks(2_500_000, 10_000_000);
    expect(below.find((item) => item.pct === 30)?.headroomRupiah).toBe(500_000);
  });
});

describe('capacity validation', () => {
  it('rejects empty or zero income and warns for very small income', () => {
    expect(validateCapacityForm(emptyState({ incomeRaw: '' })).incomeError).not.toBeNull();
    expect(validateCapacityForm(emptyState({ incomeRaw: '0' })).incomeError).not.toBeNull();
    expect(validateCapacityForm(emptyState({ incomeRaw: 'abc' })).incomeError).not.toBeNull();
    expect(validateCapacityForm(emptyState({ incomeRaw: '400000' })).incomeWarning).not.toBeNull();
  });

  it('rejects income above the maximum', () => {
    const validation = validateCapacityForm(emptyState({ incomeRaw: '1000000000001' }));
    expect(validation.incomeError).toContain('melebihi batas');
  });

  it('validates negative and too-large offer amounts', () => {
    expect(validateCapacityForm(emptyState({ offerRaw: '-500' })).offerError).not.toBeNull();
    expect(
      validateCapacityForm(emptyState({ offerRaw: '1000000000001' })).offerError,
    ).not.toBeNull();
    expect(validateCapacityForm(emptyState({ offerRaw: '500000' })).isValid).toBe(true);
  });

  it('allows 30 rows and rejects 31 rows', () => {
    const rows = (count: number) =>
      Array.from({ length: count }, (_, idx) => ({
        id: `r-${idx}`,
        name: `Kredit ${idx}`,
        type: 'Lainnya' as const,
        installmentRaw: '100000',
        remainingMonthsRaw: '12',
      }));

    expect(validateCapacityForm(emptyState({ credits: rows(MAX_CREDIT_ROWS) })).isValid).toBe(true);
    const over = validateCapacityForm(emptyState({ credits: rows(MAX_CREDIT_ROWS + 1) }));
    expect(over.isValid).toBe(false);
    expect(over.rowsLimitError).not.toBeNull();
  });

  it('validates row installment and remaining tenor length', () => {
    const validation = validateCapacityForm(
      emptyState({
        credits: [
          {
            id: 'bad-1',
            name: 'Motor',
            type: 'Motor/Mobil',
            installmentRaw: '-100',
            remainingMonthsRaw: '601',
          },
          {
            id: 'empty-1',
            name: '',
            type: 'Lainnya',
            installmentRaw: '',
            remainingMonthsRaw: '',
          },
        ],
      }),
    );
    expect(validation.isValid).toBe(false);
    expect(validation.rowValidations[0].installmentError).not.toBeNull();
    expect(validation.rowValidations[0].remainingMonthsError).not.toBeNull();
    expect(validation.rowValidations[1].hasError).toBe(false);
    expect(validation.rowValidations[1].installmentHint).toContain('dianggap Rp 0');
  });
});

describe('capacity calculation scenarios', () => {
  it('S1 before/after percentages and bands', () => {
    const { validation, result } = calculateCreditCapacity(scenarioState('S1'));
    expect(validation.isValid).toBe(true);
    expect(result).not.toBeNull();
    expect(result?.totalExisting).toBe(1_700_000);
    expect(result?.totalWithOffer).toBe(2_200_000);
    expect(result?.beforePctDisplay).toBe('14,17%');
    expect(result?.afterBandId).toBe('le_30');
  });

  it('S2 adjacency hits 40.63% after offer and gt_35_40 band', () => {
    const { result } = calculateCreditCapacity(scenarioState('S2'));
    expect(result?.beforePctDisplay).toBe('34,38%');
    expect(result?.afterPctDisplay).toBe('40,63%');
    expect(result?.beforeBandId).toBe('gt_30_35');
    expect(result?.afterBandId).toBe('gt_40_100');
  });

  it('S3 exceeds income and reports excess rupiah', () => {
    const { result } = calculateCreditCapacity(scenarioState('S3'));
    expect(result?.afterBandId).toBe('gt_100');
    expect(result?.afterOver999).toBe(false);
    expect(result?.exceedIncomeRupiah).toBe(900_000);
    expect(result?.singlePaymentNote).not.toBeNull();
  });

  it('S4 exact 30% counts as within benchmark', () => {
    const { result } = calculateCreditCapacity(scenarioState('S4'));
    expect(result?.beforePctDisplay).toBe('30,00%');
    expect(result?.beforeBandId).toBe('le_30');
    expect(result?.benchmarksBefore.find((b) => b.pct === 30)?.headroomRupiah).toBe(0);
  });

  it('S5 no existing credits shows empty note', () => {
    const { result } = calculateCreditCapacity(scenarioState('S5'));
    expect(result?.hasCredits).toBe(false);
    expect(result?.emptyCreditsNote).not.toBeNull();
    expect(result?.totalExisting).toBe(0);
  });

  it('returns null result when validation fails', () => {
    const outcome = calculateCreditCapacity(emptyState({ incomeRaw: '' }));
    expect(outcome.validation.isValid).toBe(false);
    expect(outcome.result).toBeNull();
  });

  it('rounds huge values safely in percentages', () => {
    const state = emptyState({
      incomeRaw: '1000000',
      credits: [
        {
          id: 'big',
          name: 'Besar',
          type: 'KPR',
          installmentRaw: '2000000000',
          remainingMonthsRaw: '12',
        },
      ],
    });
    const { result } = calculateCreditCapacity(state);
    expect(result?.beforeOver999).toBe(true);
    expect(result?.beforePctDisplay).toBe('>999%');
  });
});
