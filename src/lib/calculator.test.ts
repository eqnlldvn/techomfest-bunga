import { describe, expect, it } from 'vitest';
import {
  calculateOffer,
  parseStrictMoney,
  parseStrictTenor,
  validateOfferForm,
  validateOfferInput,
} from './calculator.ts';
import { OFFER_SCENARIO_GROUPS, type OfferScenario } from './offerScenarios.ts';
import type { OfferInput } from './types.ts';

function scenarioInput(scenario: OfferScenario): OfferInput {
  return {
    itemPrice: null,
    cashReceived: null,
    tenor: null,
    tenorUnit: scenario.tenorUnit,
    installment: null,
    upfrontFee: null,
    recurringFee: null,
    singlePayment: scenario.singlePayment,
    totalRepayment: null,
    lateFeeNote: null,
  };
}

function allScenarios(): OfferScenario[] {
  return OFFER_SCENARIO_GROUPS.flatMap((group) => group.items);
}

function findScenario(id: string): OfferScenario {
  const scenario = allScenarios().find((item) => item.id === id);
  if (!scenario) throw new Error(`Scenario ${id} not found`);
  return scenario;
}

function parseScenario(id: string) {
  const scenario = findScenario(id);
  return validateOfferForm(scenario.rawFields, scenarioInput(scenario));
}

function expectClose(actual: number, expected: number, tolerance = 0.01) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

describe('parse strict inputs', () => {
  it('accepts grouped thousands, spaces, and leading zeros', () => {
    expect(parseStrictMoney('0003.000.000')).toEqual({ kind: 'valid', value: 3_000_000 });
    expect(parseStrictMoney(' 500 000 ')).toEqual({ kind: 'valid', value: 500_000 });
    expect(parseStrictTenor('006')).toEqual({ kind: 'valid', value: 6 });
  });

  it('rejects decimals, bad grouping, and non-numeric text', () => {
    expect(parseStrictMoney('3.000,50')).toEqual({ kind: 'invalid', value: null });
    expect(parseStrictMoney('3.00.000')).toEqual({ kind: 'invalid', value: null });
    expect(parseStrictMoney('abc')).toEqual({ kind: 'invalid', value: null });
    expect(parseStrictTenor('6,5')).toEqual({ kind: 'invalid', value: null });
    expect(parseStrictTenor('enam')).toEqual({ kind: 'invalid', value: null });
  });

  it('detects amounts above the maximum', () => {
    expect(parseStrictMoney('1.000.000.000.001').kind).toBe('too_large');
    expect(parseStrictMoney('1.000.000.000.000')).toEqual({
      kind: 'valid',
      value: 1_000_000_000_000,
    });
  });
});

describe('offer scenarios: positif, negatif, edge', () => {
  it('validates all positive scenarios without errors or confirmation', () => {
    for (const scenario of allScenarios().filter((item) => item.group === 'Positif')) {
      const check = validateOfferForm(scenario.rawFields, scenarioInput(scenario));
      expect(check.errors, scenario.id).toEqual([]);
      expect(check.needsLessThanPriceConfirmation, scenario.id).toBe(false);
      expect(check.parsedInput, scenario.id).not.toBeNull();
    }
  });

  it('rejects all negative scenarios with validation errors', () => {
    for (const scenario of allScenarios().filter((item) => item.group === 'Negatif')) {
      const check = validateOfferForm(scenario.rawFields, scenarioInput(scenario));
      expect(check.errors.length, scenario.id).toBeGreaterThan(0);
      expect(check.needsLessThanPriceConfirmation, scenario.id).toBe(false);
    }
  });

  it('handles all edge scenarios: only E1 needs confirmation, rest pass', () => {
    for (const scenario of allScenarios().filter((item) => item.group === 'Edge')) {
      const check = validateOfferForm(scenario.rawFields, scenarioInput(scenario));
      expect(check.errors, scenario.id).toEqual([]);
      expect(check.needsLessThanPriceConfirmation, scenario.id).toBe(scenario.id === 'E1');
    }
  });

  it('rejects N9 decimal tenor with the expected message', () => {
    const check = parseScenario('N9');
    expect(check.errors).toContainEqual({
      field: 'tenor',
      message: 'Tenor wajib berupa bilangan bulat positif.',
    });
  });

  it('rejects N10 above maximum with the expected message', () => {
    const check = parseScenario('N10');
    expect(check.errors.some((issue) => issue.message.includes('Nilai terlalu besar'))).toBe(true);
  });

  it('E9 gives the same result as P1', () => {
    const p1 = parseScenario('P1');
    const e9 = parseScenario('E9');
    expect(e9.parsedInput).toEqual(p1.parsedInput);
    const a = calculateOffer(p1.parsedInput);
    const b = calculateOffer(e9.parsedInput);
    expect(b.totalPaid).toBe(a.totalPaid);
    expect(b.effectiveAnnualRatePct).toBeCloseTo(a.effectiveAnnualRatePct, 8);
  });
});

describe('calculateOffer results', () => {
  it('P1 zero interest', () => {
    const result = calculateOffer(parseScenario('P1').parsedInput);
    expect(result.totalPaid).toBe(3_000_000);
    expect(result.extraCost).toBe(0);
    expectClose(result.effectiveAnnualRatePct, 0);
  });

  it('P2 small interest', () => {
    const result = calculateOffer(parseScenario('P2').parsedInput);
    expect(result.totalPaid).toBe(3_120_000);
    expectClose(result.nominalAnnualRatePct ?? 0, 13.59);
    expectClose(result.effectiveAnnualRatePct, 14.47);
  });

  it('P3 admin plus recurring fee', () => {
    const result = calculateOffer(parseScenario('P3').parsedInput);
    expect(result.totalPaid).toBe(3_180_000);
    expectClose(result.nominalAnnualRatePct ?? 0, 20.49);
    expectClose(result.effectiveAnnualRatePct, 22.53);
  });

  it('P5 upfront fee', () => {
    const result = calculateOffer(parseScenario('P5').parsedInput);
    expect(result.totalPaid).toBe(3_060_000);
    expect(result.netReceived).toBe(2_940_000);
    expectClose(result.nominalAnnualRatePct ?? 0, 6.96);
    expectClose(result.effectiveAnnualRatePct, 7.19);
  });

  it('P6 daily single payment over 1000% effective', () => {
    const result = calculateOffer(parseScenario('P6').parsedInput);
    expect(result.totalPaid).toBe(1_200_000);
    expectClose(result.dailyRatePct ?? 0, 2.94);
    expect(result.effectiveOver1000Pct).toBe(true);
  });

  it('E1 total below price: negative rates after confirmation', () => {
    const check = parseScenario('E1');
    expect(check.needsLessThanPriceConfirmation).toBe(true);
    expect(check.previewTotalPaid).toBe(2_400_000);
    expect(check.previewBaseAmount).toBe(3_000_000);

    const result = calculateOffer(check.parsedInput);
    expectClose(result.nominalAnnualRatePct ?? 0, -72.31);
    expectClose(result.effectiveAnnualRatePct, -52.56);
  });

  it('E2 one-month tenor', () => {
    const result = calculateOffer(parseScenario('E2').parsedInput);
    expect(result.totalPaid).toBe(1_100_000);
    expectClose(result.nominalAnnualRatePct ?? 0, 120);
    expectClose(result.effectiveAnnualRatePct, 213.84);
  });

  it('E5 maximum values', () => {
    const result = calculateOffer(parseScenario('E5').parsedInput);
    expect(result.totalPaid).toBe(1_200_000_000_000);
    expectClose(result.nominalAnnualRatePct ?? 0, 35.07);
    expectClose(result.effectiveAnnualRatePct, 41.3);
  });

  it('E6 365-day tenor', () => {
    const result = calculateOffer(parseScenario('E6').parsedInput);
    expectClose(result.dailyRatePct ?? 0, 0.11);
    expectClose(result.effectiveAnnualRatePct, 50, 0.05);
  });

  it('E7 one-day tenor above 1000%', () => {
    const result = calculateOffer(parseScenario('E7').parsedInput);
    expectClose(result.dailyRatePct ?? 0, 10);
    expect(result.effectiveOver1000Pct).toBe(true);
  });

  it('E8 same received and repayment gives zero cost', () => {
    const result = calculateOffer(parseScenario('E8').parsedInput);
    expect(result.extraCost).toBe(0);
    expectClose(result.effectiveAnnualRatePct, 0);
  });

  it('validates direct OfferInput consistently with form validation', () => {
    for (const scenario of allScenarios().filter((item) => item.group !== 'Negatif')) {
      const check = parseScenario(scenario.id);
      expect(validateOfferInput(check.parsedInput).errors, scenario.id).toEqual([]);
    }
  });
});
