import React from 'react';
import { InfoPopover } from './InfoPopover.tsx';

export const TERMS = {
  bungaFlat: {
    label: 'Bunga flat',
    description: 'Dihitung dari pokok awal terus, walau utang sudah menyusut.',
    example:
      'Pokok Rp 1.200.000, biaya Rp 120.000, tenor 12 bulan: 120.000 / 1.200.000 / 12 = 0,83% per bulan.',
  },
  bungaEfektif: {
    label: 'Bunga efektif',
    description: 'Dihitung dari sisa utang, termasuk semua biaya.',
    example: 'Bunga dihitung ulang dari saldo yang tersisa tiap periode.',
  },
  nominalTahunan: {
    label: 'Nominal tahunan',
    description: 'Bunga per periode dikali jumlah periode setahun.',
    example: 'Bunga 1% per bulan × 12 = 12% per tahun.',
  },
  efektifTahunan: {
    label: 'Efektif tahunan',
    description: 'Nominal yang sudah memperhitungkan bunga berbunga.',
    example: 'Bunga 1% per bulan menjadi sekitar 12,68% efektif per tahun.',
  },
  dsr: {
    label: 'DSR',
    description: 'Total cicilan dibagi penghasilan bulanan.',
    example: 'Cicilan Rp 3.000.000 dari penghasilan Rp 10.000.000 = 30%.',
  },
  tenor: {
    label: 'Tenor',
    description: 'Lama cicilan.',
    example: 'Tenor 6 bulan berarti 6 periode pembayaran.',
  },
  biayaAwal: {
    label: 'Biaya awal',
    description: 'Biaya yang dibayar atau dipotong di muka.',
    example: 'Biaya admin Rp 60.000 dikurangkan saat pencairan.',
  },
} as const;

export type TermKey = keyof typeof TERMS;

export function Term({ term }: { term: TermKey }) {
  const item = TERMS[term];
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
      <span>{item.label}</span>
      <InfoPopover label={item.label} description={item.description} example={item.example} />
    </span>
  );
}
