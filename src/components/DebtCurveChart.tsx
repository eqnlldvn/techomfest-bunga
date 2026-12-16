import React from 'react';
import { ScrollableTableContainer } from './ScrollableTableContainer.tsx';
import { buildAmortization } from '../lib/amortization.ts';
import { formatRupiah } from '../lib/format.ts';
import type { CalculationResult } from '../lib/types.ts';

export function DebtCurveChart({ result }: { result: CalculationResult }) {
  if (result.mode !== 'monthly_installment' || result.netReceived <= 0) return null;

  const rows = buildAmortization(
    result.netReceived,
    result.periodicPayment,
    result.perPeriodRate,
    result.tenor,
  );
  if (rows.length === 0) return null;

  const principal = result.netReceived;
  const chartLeft = 18;
  const chartWidth = 290;
  const lineTop = 10;
  const lineBottom = 100;
  const lineHeight = lineBottom - lineTop;
  const barTop = 122;
  const barBottom = 182;
  const barHeight = barBottom - barTop;

  const balanceY = (balance: number) =>
    lineBottom - Math.min(1, balance / principal) * lineHeight;
  const linePoints = [
    `${chartLeft},${balanceY(principal)}`,
    ...rows.map((row, index) => {
      const x = chartLeft + ((index + 1) / rows.length) * chartWidth;
      return `${x.toFixed(2)},${balanceY(row.balance).toFixed(2)}`;
    }),
  ].join(' ');

  const maxBar = Math.max(
    ...rows.map((row) => Math.max(0, row.interest) + Math.max(0, row.principalPaid)),
    1,
  );
  const barWidth = Math.max(0.5, chartWidth / rows.length - (rows.length > 60 ? 0 : 0.5));

  return (
    <figure className="min-w-0 p-4 rounded-xl border border-slate-200 bg-white space-y-3">
      <figcaption className="text-sm font-semibold text-slate-900">
        Kurva Sisa Utang dan Komposisi Cicilan
      </figcaption>

      <svg
        viewBox="0 0 320 190"
        className="w-full h-auto max-h-64"
        role="img"
        aria-label={`Grafik sisa utang selama ${result.tenor} bulan dan bagian bunga dibanding pokok tiap cicilan. Saldo awal ${formatRupiah(principal)}, saldo akhir ${formatRupiah(
          rows[rows.length - 1].balance,
        )}.`}
      >
        <line
          x1={chartLeft}
          y1={lineBottom}
          x2={chartLeft + chartWidth}
          y2={lineBottom}
          stroke="#cbd5e1"
          strokeWidth="1"
        />
        <polyline
          points={linePoints}
          fill="none"
          stroke="#0f766e"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <line
          x1={chartLeft}
          y1={barBottom}
          x2={chartLeft + chartWidth}
          y2={barBottom}
          stroke="#cbd5e1"
          strokeWidth="1"
        />
        {rows.map((row, index) => {
          const x = chartLeft + (index / rows.length) * chartWidth;
          const interestHeight = (Math.max(0, row.interest) / maxBar) * barHeight;
          const principalHeight = (Math.max(0, row.principalPaid) / maxBar) * barHeight;
          return (
            <g key={row.period}>
              {interestHeight > 0 && (
                <rect
                  x={x}
                  y={barBottom - principalHeight - interestHeight}
                  width={barWidth}
                  height={interestHeight}
                  fill="#f59e0b"
                />
              )}
              {principalHeight > 0 && (
                <rect
                  x={x}
                  y={barBottom - principalHeight}
                  width={barWidth}
                  height={principalHeight}
                  fill="#0f766e"
                  opacity="0.65"
                />
              )}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-teal-700 inline-block" />
          Garis: sisa utang
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-teal-700/65 inline-block" />
          Batang: bagian pokok
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
          Batang: bagian bunga
        </span>
      </div>

      <details className="text-xs text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-700 min-h-[32px] flex items-center">
          Lihat tabel sisa utang per periode
        </summary>
        <div className="mt-2">
          <ScrollableTableContainer
            maxHeightClass="max-h-64 overflow-y-auto"
            watchKey={`amort-${result.tenor}-${result.totalPaid}`}
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-20">
                <tr>
                  <th scope="col" className="py-2 px-2.5 font-semibold text-slate-700 whitespace-nowrap">
                    Periode
                  </th>
                  <th scope="col" className="py-2 px-2.5 font-semibold text-slate-700 text-right whitespace-nowrap">
                    Bunga
                  </th>
                  <th scope="col" className="py-2 px-2.5 font-semibold text-slate-700 text-right whitespace-nowrap">
                    Pokok
                  </th>
                  <th scope="col" className="py-2 px-2.5 font-semibold text-slate-700 text-right whitespace-nowrap">
                    Sisa utang
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.period}>
                    <td className="py-1.5 px-2.5 text-slate-700 whitespace-nowrap">Bulan {row.period}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatRupiah(row.interest)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatRupiah(row.principalPaid)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatRupiah(row.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollableTableContainer>
        </div>
      </details>
    </figure>
  );
}
