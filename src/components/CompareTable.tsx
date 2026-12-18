import React from 'react';
import { ScrollableTableContainer } from './ScrollableTableContainer.tsx';
import { formatPercent, formatRupiah } from '../lib/format.ts';
import type { CalculationResult, ComparedOffer } from '../lib/types.ts';

interface CompareTableProps {
  offers: ComparedOffer[];
}

interface RowDef {
  label: string;
  value: (result: CalculationResult) => string;
}

function periodicRateText(result: CalculationResult): string {
  const value =
    result.tenorUnit === 'day'
      ? result.dailyRatePct ?? result.perPeriodRatePct
      : result.perPeriodRatePct;
  return `${formatPercent(value)} per ${result.tenorUnit === 'day' ? 'hari' : 'bulan'}`;
}

const ROWS: RowDef[] = [
  { label: 'Nilai pokok', value: (r) => formatRupiah(r.baseAmount) },
  {
    label: 'Tenor',
    value: (r) => `${r.tenor} ${r.tenorUnit === 'day' ? 'hari' : 'bulan'}`,
  },
  {
    label: 'Cicilan per periode',
    value: (r) =>
      r.mode === 'single_or_daily' && r.singlePayment
        ? 'Bayar sekali'
        : formatRupiah(r.periodicPayment),
  },
  { label: 'Biaya awal', value: (r) => formatRupiah(r.upfrontFee) },
  { label: 'Total dibayar', value: (r) => formatRupiah(r.totalPaid) },
  {
    label: 'Bunga efektif / tahun',
    value: (r) =>
      r.effectiveOver1000Pct
        ? 'di atas 1.000% per tahun'
        : formatPercent(r.effectiveAnnualRatePct),
  },
  { label: 'Biaya rutin per periode', value: (r) => formatRupiah(r.recurringFee) },
  { label: 'Biaya tambahan dibanding pokok', value: (r) => formatRupiah(r.extraCost) },
  { label: 'Bunga per periode', value: periodicRateText },
  {
    label: 'Bunga nominal tahunan',
    value: (r) =>
      r.nominalAnnualRatePct !== null ? formatPercent(r.nominalAnnualRatePct) : '—',
  },
  {
    label: 'Biaya tambahan per Rp 100.000 pokok',
    value: (r) =>
      formatRupiah(((r.totalPaid - r.baseAmount) / r.baseAmount) * 100_000),
  },
];

export function CompareTable({ offers }: CompareTableProps) {
  return (
    <ScrollableTableContainer watchKey={offers.map((o) => o.id).join(',')}>
      <table className="w-full text-left border-collapse text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-20 bg-slate-50 border-r border-slate-200 py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap"
            >
              Baris
            </th>
            {offers.map((offer) => (
              <th
                key={offer.id}
                scope="col"
                className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap min-w-[140px]"
              >
                {offer.label}
              </th>
            ))}
            {offers.length < 3 && (
              <th
                scope="col"
                className="py-2.5 px-3 font-semibold text-slate-400 whitespace-nowrap min-w-[100px]"
              >
                Tawaran {offers.length + 1}
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {ROWS.map((row, rowIdx) => (
            <tr key={row.label} className="group hover:bg-slate-50/70">
              <th
                scope="row"
                className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-100 py-2.5 px-3 font-medium text-slate-700 align-top"
              >
                {row.label}
              </th>
              {offers.map((offer) => (
                <td
                  key={offer.id}
                  className="py-2.5 px-3 text-slate-800 font-mono tabular-nums align-top wrap-anywhere"
                >
                  {offer.result ? row.value(offer.result) : offer.error || '—'}
                </td>
              ))}
              {offers.length < 3 && (
                <td className="py-2.5 px-3 text-slate-400 align-top">
                  {rowIdx === 0 ? '+ Tambah' : ''}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollableTableContainer>
  );
}
