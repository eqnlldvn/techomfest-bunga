import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, GitCompare, Pencil, Trash2, X } from 'lucide-react';
import { calculateOffer } from '../lib/calculator.ts';
import { formatPercent, formatRupiah } from '../lib/format.ts';
import { ApiError, type StoredOffer } from '../lib/api.ts';
import {
  deleteAccount,
  deleteOffer,
  exportAccountData,
  listOffers,
  renameOffer,
} from '../lib/offerRepository.ts';
import type { CalculationResult, ComparedOffer } from '../lib/types.ts';

interface HistoryPageProps {
  open: boolean;
  onClose: () => void;
  onCompare: (offers: ComparedOffer[]) => void;
  onAccountDeleted: () => void;
}

const MAX_COMPARE = 3;

export function HistoryPage({ open, onClose, onCompare, onAccountDeleted }: HistoryPageProps) {
  const [offers, setOffers] = useState<StoredOffer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'delete-account' | 'export' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listOffers();
      setOffers(data);
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat riwayat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    void load();
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, load, onClose]);

  const recalculated = useMemo(() => {
    const map = new Map<string, CalculationResult>();
    for (const offer of offers) {
      map.set(offer.id, calculateOffer(offer.input));
    }
    return map;
  }, [offers]);

  if (!open) return null;

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < MAX_COMPARE) {
        next.add(id);
      }
      return next;
    });
  };

  const handleCompare = () => {
    const chosen: ComparedOffer[] = offers
      .filter((offer) => selected.has(offer.id))
      .slice(0, MAX_COMPARE)
      .map((offer) => ({
        id: `history-${offer.id}`,
        label: offer.label,
        input: { ...offer.input },
        result: calculateOffer(offer.input),
        error: null,
      }));
    if (chosen.length < 2) return;
    onCompare(chosen);
  };

  const handleRename = async (id: string) => {
    const label = editLabel.trim();
    if (!label) {
      setError('Label wajib diisi.');
      return;
    }
    setBusyId(id);
    setError(null);
    try {
      const updated = await renameOffer(id, label);
      setOffers((prev) => prev.map((o) => (o.id === id ? updated : o)));
      setEditingId(null);
      setEditLabel('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengubah label.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (offer: StoredOffer) => {
    if (!window.confirm(`Hapus "${offer.label}" dari riwayat?`)) return;
    setBusyId(offer.id);
    setError(null);
    try {
      await deleteOffer(offer.id);
      setOffers((prev) => prev.filter((o) => o.id !== offer.id));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(offer.id);
        return next;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus tawaran.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async () => {
    setBusyAction('export');
    setError(null);
    try {
      const data = await exportAccountData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'bunga-sebenarnya-data.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengunduh data.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteAccount = async () => {
    const ok = window.confirm(
      'Hapus semua data akun Anda? Email, riwayat tawaran, dan sesi akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.',
    );
    if (!ok) return;
    setBusyAction('delete-account');
    setError(null);
    try {
      await deleteAccount();
      setOffers([]);
      setSelected(new Set());
      onAccountDeleted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus akun.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-modal-title"
        className="w-full h-[100dvh] sm:h-auto sm:max-h-[88vh] sm:max-w-3xl bg-white sm:rounded-2xl border-0 sm:border sm:border-slate-200 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="history-modal-title" className="text-lg sm:text-xl font-bold text-slate-900">
              Riwayat Tawaran
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Angka dihitung ulang dari input tersimpan. Data hanya terlihat oleh akun Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {error && (
            <p role="alert" className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-950 text-sm">
              {error}
            </p>
          )}

          {loading ? (
            <p className="text-sm text-slate-600">Memuat riwayat...</p>
          ) : offers.length === 0 ? (
            <p className="text-sm text-slate-600 leading-relaxed">
              Belum ada tawaran tersimpan. Hitung sebuah tawaran, lalu tekan &quot;Simpan hasil&quot;
              saat sudah masuk.
            </p>
          ) : (
            <ul className="space-y-3">
              {offers.map((offer) => {
                const result = recalculated.get(offer.id);
                const totalPaid = result?.totalPaid ?? offer.totalPaid;
                const effective = result
                  ? result.effectiveOver1000Pct
                    ? 'di atas 1.000% per tahun'
                    : formatPercent(result.effectiveAnnualRatePct)
                  : offer.effectiveOver1000Pct
                    ? 'di atas 1.000% per tahun'
                    : formatPercent(offer.effectiveAnnual);
                const isSelected = selected.has(offer.id);
                const selectionDisabled = !isSelected && selected.size >= MAX_COMPARE;
                const isEditing = editingId === offer.id;
                return (
                  <li
                    key={offer.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={selectionDisabled}
                        onChange={() => toggleSelected(offer.id)}
                        aria-label={`Pilih ${offer.label} untuk dibandingkan`}
                        className="mt-1 w-4 h-4 shrink-0 accent-teal-700"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        {isEditing ? (
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={editLabel}
                              maxLength={80}
                              onChange={(e) => setEditLabel(e.target.value)}
                              aria-label="Label baru"
                              className="flex-1 min-w-[160px] min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                            />
                            <button
                              type="button"
                              disabled={busyId === offer.id}
                              onClick={() => handleRename(offer.id)}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditLabel('');
                              }}
                              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <p className="text-sm font-semibold text-slate-900 wrap-anywhere">
                            {offer.label}
                          </p>
                        )}
                        <p className="text-xs text-slate-500 tabular-nums wrap-anywhere">
                          Total dibayar {formatRupiah(totalPaid)} · Efektif tahunan {effective}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 pl-6">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(offer.id);
                          setEditLabel(offer.label);
                        }}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        Ubah label
                      </button>
                      <button
                        type="button"
                        disabled={busyId === offer.id}
                        onClick={() => handleDelete(offer)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-rose-50 text-xs font-medium text-rose-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Hapus
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row flex-wrap gap-2 items-stretch sm:items-center justify-between">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCompare}
              disabled={selected.size < 2}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <GitCompare className="w-4 h-4" aria-hidden="true" />
              Bandingkan ({selected.size}/{MAX_COMPARE})
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={busyAction !== null}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-medium text-slate-800 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {busyAction === 'export' ? 'Mengunduh...' : 'Unduh data (JSON)'}
            </button>
          </div>
          <button
            type="button"
            onClick={handleDeleteAccount}
            disabled={busyAction !== null}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-sm font-semibold text-rose-800 cursor-pointer disabled:opacity-60"
          >
            {busyAction === 'delete-account' ? 'Menghapus...' : 'Hapus semua data saya'}
          </button>
        </div>
      </div>
    </div>
  );
}
