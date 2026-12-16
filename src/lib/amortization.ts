export interface AmortizationRow {
  period: number;
  interest: number;
  principalPaid: number;
  balance: number;
}

export function buildAmortization(
  principal: number,
  payment: number,
  rate: number,
  tenor: number,
): AmortizationRow[] {
  const rows: AmortizationRow[] = [];
  let balance = principal;

  for (let period = 1; period <= tenor; period++) {
    const interest = balance * rate;
    const principalPaid = payment - interest;
    balance = Math.max(0, balance - principalPaid);
    rows.push({ period, interest, principalPaid, balance });
  }

  return rows;
}

export function flatEquivalentPerPeriodPct(
  baseAmount: number,
  totalPaid: number,
  tenor: number,
): number {
  if (baseAmount <= 0 || tenor <= 0) return 0;
  return ((totalPaid - baseAmount) / baseAmount / tenor) * 100;
}
