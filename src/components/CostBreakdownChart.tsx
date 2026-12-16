import React from 'react';
import { formatPercent, formatRupiah } from '../lib/format.ts';
import type { CalculationResult } from '../lib/types.ts';

interface Segment {
  key: string;
  label: string;
  amount: number;
  colorClass: string;
  swatchClass: string;
}

export function CostBreakdownChart({ result }: { result: CalculationResult }) {
  const upfrontPaid = result.schedule
    .filter((row) => row.period === 0)
    .reduce((sum, row) => sum + row.totalPayment, 0);
  const recurringPaid = result.schedule
    .filter((row) => row.period !== 0)
    .reduce((sum, row) => sum + row.recurringFee, 0);
  const interest = result.totalPaid - result.baseAmount - upfrontPaid - recurringPaid;
  const negativeInterest = interest < 0;
  const positiveInterest = Math.max(0, interest);

  const segments: Segment[] = [
    {
      key: 'principal',
      label: 'Pokok',
      amount: result.baseAmount,
      colorClass: 'bg-slate-600',
      swatchClass: 'bg-slate-600',
    },
    {
      key: 'interest',
      label: 'Bunga',
      amount: positiveInterest,
      colorClass: 'bg-amber-500',
      swatchClass: 'bg-amber-500',
    },
    {
      key: 'upfront',
      label: 'Biaya awal',
      amount: upfrontPaid,
      colorClass: 'bg-rose-500',
      swatchClass: 'bg-rose-500',
    },
    {
      key: 'recurring',
      label: 'Biaya rutin',
      amount: recurringPaid,
      colorClass: 'bg-sky-500',
      swatchClass: 'bg-sky-500',
    },
  ].filter((segment) => segment.amount > 0);

  const barTotal = segments.reduce((sum, segment) => sum + segment.amount, 0);

  return (
    <figure className="min-w-0 p-4 rounded-xl border border-slate-200 bg-white space-y-3">
      <figcaption className="text-sm font-semibold text-slate-900">
        Rincian Biaya dari Total Dibayar
      </figcaption>

      {barTotal > 0 && (
        <div
          role="img"
          aria-label={`Komposisi total dibayar ${formatRupiah(result.totalPaid)}: ${segments
            .map(
              (segment) =>
                `${segment.label} ${formatRupiah(segment.amount)} (${formatPercent(
                  (segment.amount / barTotal) * 100,
                )})`,
            )
            .join(', ')}`}
          className="flex w-full h-7 rounded-lg overflow-hidden bg-slate-100"
        >
          {segments.map((segment) => (
            <div
              key={segment.key}
              className={`${segment.colorClass} h-full`}
              style={{ width: `${(segment.amount / barTotal) * 100}%` }}
            />
          ))}
        </div>
      )}

      {negativeInterest && (
        <p className="text-xs text-amber-900 leading-relaxed wrap-anywhere">
          Selisih bunga negatif ({formatRupiah(interest)}): total dibayar lebih kecil dari nilai
          pokok. Segmen bunga tidak ditampilkan.
        </p>
      )}

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
        {segments.map((segment) => (
          <li key={segment.key} className="flex items-center justify-between gap-2 min-w-0">
            <span className="flex items-center gap-1.5 text-slate-600 min-w-0">
              <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${segment.swatchClass}`} />
              <span className="wrap-anywhere">{segment.label}</span>
            </span>
            <span className="font-mono tabular-nums text-slate-800 whitespace-nowrap">
              {formatRupiah(segment.amount)}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
