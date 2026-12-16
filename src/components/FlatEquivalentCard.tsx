import React from 'react';
import { Term } from './Term.tsx';
import { flatEquivalentPerPeriodPct } from '../lib/amortization.ts';
import { formatPercent } from '../lib/format.ts';
import type { CalculationResult } from '../lib/types.ts';

export function FlatEquivalentCard({ result }: { result: CalculationResult }) {
  if (result.mode !== 'monthly_installment') return null;

  const flatPct = flatEquivalentPerPeriodPct(
    result.baseAmount,
    result.totalPaid,
    result.tenor,
  );
  const hasFees = result.upfrontFee > 0 || result.recurringFee > 0;

  return (
    <div className="min-w-0 p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Term term="bungaFlat" />
        <span className="text-xs text-slate-500">Padanan cara hitung flat</span>
      </div>
      <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 wrap-anywhere">
        {formatPercent(flatPct)} per bulan
      </p>
      <p className="text-xs text-slate-500 leading-relaxed wrap-anywhere">
        Cara hitung flat: bunga dari pokok awal terus-menerus. Bukan angka yang dipakai untuk
        membandingkan tawaran. {hasFees ? 'Termasuk biaya awal dan biaya rutin.' : 'Tanpa biaya awal dan biaya rutin.'}
      </p>
    </div>
  );
}
