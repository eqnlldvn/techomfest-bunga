import React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { CompareTable } from './CompareTable.tsx';
import type { ComparedOffer } from '../lib/types.ts';

interface CompareSectionProps {
  offers: ComparedOffer[];
  onRemove: (id: string) => void;
  onClear: () => void;
  embedded?: boolean;
}

export function CompareSection({ offers, onRemove, onClear, embedded = false }: CompareSectionProps) {
  if (offers.length === 0) return null;

  const results = offers
    .map((offer) => offer.result)
    .filter((result): result is NonNullable<typeof result> => result !== null);

  const units = new Set(results.map((result) => result.tenorUnit));
  const mixedUnits = units.size > 1;

  const bases = results.map((result) => result.baseAmount);
  const minBase = bases.length > 0 ? Math.min(...bases) : 0;
  const maxBase = bases.length > 0 ? Math.max(...bases) : 0;
  const differentBase = bases.length > 1 && maxBase > minBase * 1.1;

  return (
    <section
      id="bandingkan"
      aria-labelledby="compare-heading"
      className={
        embedded
          ? 'min-w-0 space-y-4'
          : 'min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="compare-heading" className="text-xl font-bold text-slate-900 wrap-anywhere">
            Bandingkan tawaran
          </h2>
          <p className="mt-1 text-sm text-slate-600 leading-relaxed wrap-anywhere">
            Hanya muncul setelah ada tawaran ditambahkan. Maksimal 3. Tabel hanya menampilkan angka
            dari tawaran yang Anda masukkan.
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="min-h-[44px] px-3.5 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Kosongkan
        </button>
      </div>

      {mixedUnits && (
        <div
          role="note"
          className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs sm:text-sm leading-relaxed flex items-start gap-2 wrap-anywhere"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Satuan tenor berbeda. Total dibayar tidak langsung sebanding.</span>
        </div>
      )}

      {differentBase && (
        <div
          role="note"
          className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs sm:text-sm leading-relaxed flex items-start gap-2 wrap-anywhere"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Nilai pokok berbeda. Gunakan baris &quot;Biaya tambahan per Rp 100.000 pokok&quot; untuk
            perbandingan yang adil.
          </span>
        </div>
      )}

      {offers.length < 2 && (
        <p className="text-xs sm:text-sm text-slate-600 wrap-anywhere">
          Tambahkan minimal 2 tawaran agar bisa dibandingkan berdampingan. Maksimal 3 tawaran.
        </p>
      )}

      <CompareTable offers={offers} />

      <ul className="flex flex-wrap gap-2">
        {offers.map((offer) => (
          <li key={offer.id}>
            <button
              type="button"
              onClick={() => onRemove(offer.id)}
              aria-label={`Hapus ${offer.label} dari perbandingan`}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Hapus {offer.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
