import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileEdit,
  Loader2,
  Play,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AuthButton, AuthModal } from './components/AuthButton.tsx';
import { CompareSection } from './components/CompareSection.tsx';
import { CreditCapacitySection } from './components/CreditCapacitySection.tsx';
import { DemoStepperBar, type DemoStepConfig } from './components/DemoStepperBar.tsx';
import { GuideSection } from './components/GuideSection.tsx';
import { HistoryPage } from './components/HistoryPage.tsx';
import { OfferForm } from './components/OfferForm.tsx';
import { ResultCard } from './components/ResultCard.tsx';
import mascotUrl from './assets/mascot.png';
import { ApiError, type AuthUser } from './lib/api.ts';
import { createOffer, loadAuthStatus, logoutAccount } from './lib/offerRepository.ts';
import {
  calculateOffer,
  EMPTY_RAW_FIELDS,
  offerInputToRawFields,
  SAMPLE_OFFER,
  validateOfferForm,
} from './lib/calculator.ts';
import type { CapacityScenario } from './lib/capacity.ts';
import { OFFER_SCENARIO_GROUPS, type OfferScenario } from './lib/offerScenarios.ts';
import { buildDeterministicSummary } from './lib/summaryGuard.ts';
import type {
  CalculationResult,
  ComparedOffer,
  OfferInput,
  OfferRawFields,
  ValidationIssue,
} from './lib/types.ts';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const EMPTY_OFFER: OfferInput = {
  itemPrice: null,
  cashReceived: null,
  tenor: null,
  tenorUnit: 'month',
  installment: null,
  upfrontFee: null,
  recurringFee: null,
  singlePayment: false,
  totalRepayment: null,
  lateFeeNote: null,
};

const DEMO_STEPS: Array<
  DemoStepConfig & {
    kind: 'offer' | 'capacity' | 'compare';
    scenarioId?: string;
    compareIds?: string[];
  }
> = [
  {
    stepNumber: 1,
    totalSteps: 7,
    kind: 'offer',
    scenarioId: 'P2',
    compareIds: ['P2'],
    caption:
      'P2 (Bunga kecil): cicilan Rp 520.000/bln, bunga efektif 14,47%/thn. Lihat kartu setara bunga flat, grafik rincian biaya, dan kurva sisa utang.',
  },
  {
    stepNumber: 2,
    totalSteps: 7,
    kind: 'offer',
    scenarioId: 'P4',
    compareIds: ['P2', 'P4'],
    caption:
      'P4 (Cicilan besar): pokok Rp 10 juta selama 12 bulan, total bayar Rp 12 juta (efektif 41,30%/thn). Tawaran ini ditambahkan ke perbandingan.',
  },
  {
    stepNumber: 3,
    totalSteps: 7,
    kind: 'compare',
    compareIds: ['P2', 'P4'],
    caption:
      'Bandingkan Tawaran: P2 dan P4 tampil berdampingan. Karena nilai pokok berbeda, muncul peringatan dan baris biaya per Rp 100.000 pokok.',
  },
  {
    stepNumber: 4,
    totalSteps: 7,
    kind: 'offer',
    scenarioId: 'P6',
    compareIds: ['P2', 'P4'],
    caption:
      'P6 (Pinjol harian): terima Rp 800 ribu, kembali Rp 1,2 juta di hari ke-14 (di atas 1.000%/thn). Kartu setara flat tidak ditampilkan untuk mode harian.',
  },
  {
    stepNumber: 5,
    totalSteps: 7,
    kind: 'capacity',
    scenarioId: 'S1',
    compareIds: ['P2', 'P4'],
    caption:
      'Kapasitas Kredit S1 (Aman): total semua cicilan 18,33% dari penghasilan, masih di bawah patokan 30%.',
  },
  {
    stepNumber: 6,
    totalSteps: 7,
    kind: 'capacity',
    scenarioId: 'S2',
    compareIds: ['P2', 'P4'],
    caption:
      'Kapasitas Kredit S2 (Mepet): setelah tawaran baru rasio naik jadi 40,63%, melewati batas 40%.',
  },
  {
    stepNumber: 7,
    totalSteps: 7,
    kind: 'offer',
    scenarioId: 'P2',
    compareIds: ['P2', 'P4'],
    caption:
      'Opsional: setelah masuk, tekan Simpan hasil untuk menyimpan ke Riwayat (ubah label, hapus, bandingkan 2–3, unduh JSON, atau hapus akun). Menu Pilih skenario contoh juga punya kelompok Negatif dan Tepi.',
  },
];

function findOfferScenarioById(id: string): OfferScenario | undefined {
  return OFFER_SCENARIO_GROUPS.flatMap((g) => g.items).find((s) => s.id === id);
}

function buildDemoComparedOffers(ids: string[]): ComparedOffer[] {
  return ids.flatMap((scenarioId, index) => {
    const scenario = findOfferScenarioById(scenarioId);
    if (!scenario) return [];
    const baseInput: OfferInput = {
      ...EMPTY_OFFER,
      singlePayment: scenario.singlePayment,
      tenorUnit: scenario.tenorUnit,
    };
    const check = validateOfferForm(scenario.rawFields, baseInput);
    if (check.errors.length > 0) return [];
    return [
      {
        id: `demo-${scenario.id}`,
        label: `Tawaran ${index + 1}`,
        input: check.parsedInput,
        result: calculateOffer(check.parsedInput),
        error: null,
      },
    ];
  });
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Gagal membaca berkas.'));
        return;
      }
      const commaIndex = reader.result.indexOf(',');
      resolve(commaIndex >= 0 ? reader.result.slice(commaIndex + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

function isAdviceQuestion(text: string): boolean {
  return /\b(sebaiknya|harus|bagus|layak|ambil|tolak|mending|worth\s*it|saran|rekomendasi|aman|pilih|setuju)\b/i.test(
    text,
  );
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);
  const compareSectionRef = useRef<HTMLDivElement | null>(null);
  const capacitySectionRef = useRef<HTMLDivElement | null>(null);
  const summaryAbortRef = useRef<AbortController | null>(null);

  const [sourceLabel, setSourceLabel] = useState<'sample' | 'screenshot' | 'manual'>('manual');
  const [offerInput, setOfferInput] = useState<OfferInput>(EMPTY_OFFER);
  const [rawFields, setRawFields] = useState<OfferRawFields>(EMPTY_RAW_FIELDS);
  const [selectedScenario, setSelectedScenario] = useState<OfferScenario | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const [errors, setErrors] = useState<ValidationIssue[]>([]);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [previewTotals, setPreviewTotals] = useState<{
    totalPaid: number | null;
    baseAmount: number | null;
  }>({ totalPaid: null, baseAmount: null });

  const [result, setResult] = useState<CalculationResult | null>(null);
  const [calculatedInput, setCalculatedInput] = useState<OfferInput | null>(null);
  const [comparedOffers, setComparedOffers] = useState<ComparedOffer[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [prefillCapacityOffer, setPrefillCapacityOffer] = useState<{
    amount: number;
    isSinglePayment: boolean;
    nonce: number;
  } | null>(null);
  const [loadCapacityScenario, setLoadCapacityScenario] = useState<{
    scenarioId: CapacityScenario['id'];
    scrollToResult?: boolean;
    nonce: number;
  } | null>(null);

  const [adviceQuery, setAdviceQuery] = useState('');
  const [checkedAdviceQuestion, setCheckedAdviceQuestion] = useState<string | null>(null);
  const [adviceEmptyHint, setAdviceEmptyHint] = useState(false);
  const [demoStepIndex, setDemoStepIndex] = useState<number | null>(null);

  const [authState, setAuthState] = useState<
    'checking' | 'disabled' | 'anonymous' | 'authenticated'
  >('checking');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadAuthStatus()
      .then((status) => {
        if (cancelled) return;
        setAuthState(status.state);
        setUser(status.user);
      })
      .catch(() => {
        if (cancelled) return;
        setAuthState('disabled');
        setUser(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!successNotice) return;
    const timeoutId = window.setTimeout(() => setSuccessNotice(null), 3500);
    return () => window.clearTimeout(timeoutId);
  }, [successNotice]);

  const clearCalculationState = () => {
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = null;
    setErrors([]);
    setNeedsConfirmation(false);
    setPreviewTotals({ totalPaid: null, baseAmount: null });
    setResult(null);
    setCalculatedInput(null);
    setSummary(null);
    setSummaryLoading(false);
    setSaveMessage(null);
    setSuccessNotice(null);
  };

  const runCalculation = useCallback(async (input: OfferInput, shouldScroll = true) => {
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;

    const computed = calculateOffer(input);
    const fallbackSummary = buildDeterministicSummary(computed);
    setResult(computed);
    setCalculatedInput(input);
    setErrors([]);
    setNeedsConfirmation(false);
    setSummaryLoading(true);
    setSummary(null);
    setSaveMessage(null);
    setSuccessNotice('Perhitungan selesai.');

    if (shouldScroll) {
      window.setTimeout(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }

    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, 10_000);

    try {
      const response = await fetch('/api/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ result: computed }),
        signal: controller.signal,
      });

      if (summaryAbortRef.current !== controller) {
        return;
      }

      if (!response.ok) {
        setSummary(fallbackSummary);
        return;
      }

      const data = (await response.json()) as { summary?: string };
      setSummary(data.summary?.trim() || fallbackSummary);
    } catch {
      if (summaryAbortRef.current === controller) {
        setSummary(fallbackSummary);
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (summaryAbortRef.current === controller) {
        setSummaryLoading(false);
      }
    }
  }, []);

  const submitOfferFields = useCallback(
    (rawToCheck: OfferRawFields, inputToCheck: OfferInput, shouldScroll = true) => {
      const check = validateOfferForm(rawToCheck, inputToCheck);
      if (check.errors.length > 0) {
        summaryAbortRef.current?.abort();
        summaryAbortRef.current = null;
        setErrors(check.errors);
        setNeedsConfirmation(false);
        setPreviewTotals({ totalPaid: null, baseAmount: null });
        setResult(null);
        setSummary(null);
        setSummaryLoading(false);
        setSuccessNotice(null);
        return;
      }

      if (check.needsLessThanPriceConfirmation) {
        summaryAbortRef.current?.abort();
        summaryAbortRef.current = null;
        setErrors([]);
        setNeedsConfirmation(true);
        setPreviewTotals({
          totalPaid: check.previewTotalPaid,
          baseAmount: check.previewBaseAmount,
        });
        setResult(null);
        setSummary(null);
        setSummaryLoading(false);
        setSuccessNotice(null);
        return;
      }

      void runCalculation(check.parsedInput, shouldScroll);
    },
    [runCalculation],
  );

  const handleOpenManual = () => {
    clearCalculationState();
    setExtractError(null);
    setOfferInput(EMPTY_OFFER);
    setRawFields(EMPTY_RAW_FIELDS);
    setSelectedScenario(null);
    setSourceLabel('manual');
    window.setTimeout(() => {
      document.getElementById('kalkulator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleUseSample = () => {
    clearCalculationState();
    setExtractError(null);
    setOfferInput({ ...SAMPLE_OFFER });
    setRawFields(offerInputToRawFields(SAMPLE_OFFER));
    setSelectedScenario(null);
    setSourceLabel('sample');
    window.setTimeout(() => {
      document.getElementById('kalkulator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleReset = () => {
    clearCalculationState();
    setExtractError(null);
    setOfferInput(EMPTY_OFFER);
    setRawFields(EMPTY_RAW_FIELDS);
    setSelectedScenario(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClearManual = () => {
    clearCalculationState();
    setExtractError(null);
    setOfferInput({ ...EMPTY_OFFER, singlePayment: false, tenorUnit: 'month' });
    setRawFields(EMPTY_RAW_FIELDS);
    setSelectedScenario(null);
    setSourceLabel('manual');
  };

  const handleSelectScenario = useCallback(
    (scenario: OfferScenario, shouldScroll = true) => {
      setExtractError(null);
      const nextOffer: OfferInput = {
        ...EMPTY_OFFER,
        singlePayment: scenario.singlePayment,
        tenorUnit: scenario.tenorUnit,
      };
      const nextRaw: OfferRawFields = { ...scenario.rawFields };
      setOfferInput(nextOffer);
      setRawFields(nextRaw);
      setSelectedScenario(scenario);
      setSourceLabel('manual');
      submitOfferFields(nextRaw, nextOffer, shouldScroll);
    },
    [submitOfferFields],
  );

  const applyDemoStep = useCallback(
    (index: number) => {
      const target = DEMO_STEPS[index];
      if (!target) return;
      setDemoStepIndex(index);

      if (target.compareIds) {
        setComparedOffers(buildDemoComparedOffers(target.compareIds));
      }

      if (target.kind === 'compare') {
        window.setTimeout(() => {
          compareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
        return;
      }

      if (target.kind === 'offer') {
        const scenario = target.scenarioId ? findOfferScenarioById(target.scenarioId) : undefined;
        if (scenario) {
          handleSelectScenario(scenario, true);
        }
      } else {
        setLoadCapacityScenario((prev) => ({
          scenarioId: target.scenarioId as CapacityScenario['id'],
          scrollToResult: true,
          nonce: (prev?.nonce ?? 0) + 1,
        }));
      }
    },
    [handleSelectScenario],
  );

  const handleStartDemo = () => {
    applyDemoStep(0);
  };

  const handleExitDemo = useCallback(() => {
    setDemoStepIndex(null);
  }, []);

  // Keyboard navigation during guided demo (ArrowRight, ArrowLeft, Escape)
  useEffect(() => {
    if (demoStepIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const active = document.activeElement;
      const isEditingField =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement;

      if (event.key === 'Escape') {
        event.preventDefault();
        handleExitDemo();
        return;
      }

      if (isEditingField) return;

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (demoStepIndex < DEMO_STEPS.length - 1) {
          applyDemoStep(demoStepIndex + 1);
        }
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (demoStepIndex > 0) {
          applyDemoStep(demoStepIndex - 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [demoStepIndex, applyDemoStep, handleExitDemo]);

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setExtractError(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setExtractError(
        'Format berkas ditolak. Unggah tangkapan layar berformat JPG, PNG, atau WebP.',
      );
      event.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setExtractError(
        'Ukuran berkas melebihi batas 5 MB. Kompres atau potong gambar terlebih dahulu.',
      );
      event.target.value = '';
      return;
    }

    clearCalculationState();
    setExtracting(true);

    try {
      const imageBase64 = await readFileAsBase64(file);
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType: file.type,
        }),
      });

      const payload = (await response.json()) as {
        extracted?: OfferInput;
        error?: string;
      };

      if (!response.ok || !payload.extracted) {
        setExtractError(
          payload.error ||
            'Gagal membaca angka dari tangkapan layar. Silakan isi data penawaran secara manual.',
        );
        setSuccessNotice(null);
        return;
      }

      setOfferInput(payload.extracted);
      setRawFields(offerInputToRawFields(payload.extracted));
      setSelectedScenario(null);
      setSourceLabel('screenshot');
      setSuccessNotice('Data dari tangkapan layar berhasil dibaca. Periksa angka sebelum Hitung.');
    } catch {
      setExtractError(
        'Koneksi ke layanan pembacaan gambar gagal. Silakan isi data penawaran secara manual.',
      );
    } finally {
      setExtracting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFormChange = (nextValue: OfferInput, nextRaw: OfferRawFields) => {
    setOfferInput(nextValue);
    setRawFields(nextRaw);
    if (errors.length > 0 || needsConfirmation) {
      setErrors([]);
      setNeedsConfirmation(false);
    }
  };

  const handleSubmitForm = () => {
    submitOfferFields(rawFields, offerInput, true);
  };

  const handleConfirmLessThanPrice = () => {
    const check = validateOfferForm(rawFields, offerInput);
    if (check.errors.length > 0) {
      setErrors(check.errors);
      setNeedsConfirmation(false);
      setResult(null);
      return;
    }
    void runCalculation(check.parsedInput, true);
  };

  const runAdviceCheck = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setCheckedAdviceQuestion(null);
      setAdviceEmptyHint(true);
      return;
    }
    setAdviceEmptyHint(false);
    setCheckedAdviceQuestion(trimmed);
  };

  const handleAdviceCheckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAdviceCheck(adviceQuery);
  };

  const handleAddToCompare = (computed: CalculationResult) => {
    if (!calculatedInput || comparedOffers.length >= 3) return;
    const nextOffer: ComparedOffer = {
      id: `compare-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: `Tawaran ${comparedOffers.length + 1}`,
      input: { ...calculatedInput },
      result: computed,
      error: null,
    };
    setComparedOffers((prev) => [...prev, nextOffer]);
    window.setTimeout(() => {
      compareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleSaveResult = async () => {
    if (!calculatedInput || !result || !user) return;
    setSavingResult(true);
    setSaveMessage(null);
    const unitLabel = calculatedInput.tenorUnit === 'day' ? 'hari' : 'bulan';
    const label = `Tawaran ${calculatedInput.tenor ?? 1} ${unitLabel}`;
    try {
      await createOffer(label, calculatedInput);
      setSaveMessage('Hasil disimpan ke riwayat.');
    } catch (err) {
      setSaveMessage(err instanceof ApiError ? err.message : 'Gagal menyimpan hasil.');
    } finally {
      setSavingResult(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutAccount();
      setUser(null);
      setAuthState('anonymous');
      setHistoryOpen(false);
      setSaveMessage(null);
    } catch {
      // Keep current session if logout request fails.
    } finally {
      setLoggingOut(false);
    }
  };

  const handleHistoryCompare = (offers: ComparedOffer[]) => {
    setComparedOffers(offers);
    setHistoryOpen(false);
    window.setTimeout(() => {
      compareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleRemoveComparedOffer = (id: string) => {
    setComparedOffers((prev) =>
      prev
        .filter((offer) => offer.id !== id)
        .map((offer, index) => ({ ...offer, label: `Tawaran ${index + 1}` })),
    );
  };

  const handleCheckCapacityFromOffer = (computed: CalculationResult) => {
    setPrefillCapacityOffer((prev) => ({
      amount: computed.periodicPayment,
      isSinglePayment: computed.singlePayment,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    window.setTimeout(() => {
      capacitySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const activeDemoStep = demoStepIndex !== null ? DEMO_STEPS[demoStepIndex] : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-[#F4C354]">
        <div className="w-full min-h-16 px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <a
            href="#kalkulator"
            onClick={(e) => {
              e.preventDefault();
              handleReset();
            }}
            className="min-w-0 shrink-0"
          >
            <span className="block text-base sm:text-xl font-bold tracking-tight text-slate-900 leading-none">
              NERACA
            </span>
            <span className="block mt-1 text-[9px] sm:text-[10px] font-medium text-slate-600 leading-none">
              Nilai Efektif Rasio Angsuran Cicilan Aktual.
            </span>
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex flex-1 items-center justify-center gap-1 lg:gap-2 text-sm font-medium text-slate-700"
          >
            <a href="#kalkulator" className="px-2.5 py-2 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Kalkulator
            </a>
            <a href="#kapasitas-kredit" className="px-2.5 py-2 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Kapasitas Kredit
            </a>
            <a href="#panduan" className="px-2.5 py-2 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Panduan
            </a>
          </nav>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <AuthButton
              authState={authState}
              user={user}
              onOpenAuth={() => setAuthModalOpen(true)}
              onOpenHistory={() => setHistoryOpen(true)}
              onLogout={() => void handleLogout()}
              loggingOut={loggingOut}
            />
            <button
              type="button"
              onClick={handleStartDemo}
              className="min-h-[44px] px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-semibold text-slate-800 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Demo otomatis</span>
            </button>
            <button
              type="button"
              onClick={handleUseSample}
              className="min-h-[44px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#10100F] bg-[#F4C354] hover:bg-[#E8B43C] border border-[#10100F] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Coba contoh
            </button>
          </div>
        </div>
      </header>

      <main
        id="kalkulator"
        className={`flex-1 w-full min-w-0 px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 ${
          activeDemoStep ? 'pb-44 sm:pb-32' : 'pb-16'
        }`}
      >
        <div className="w-full min-w-0 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <section aria-labelledby="welcome-heading" className="px-4 sm:px-8 py-8 sm:py-10">
            <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-6 lg:gap-10 items-center">
              <div className="min-w-0 space-y-4">
                <h1
                  id="welcome-heading"
                  className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 wrap-anywhere"
                >
                  Lihat biaya dan bunga asli dari penawaran cicilan atau pinjaman
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl wrap-anywhere">
                  Unggah tangkapan layar atau isi angkanya sendiri. Kami tunjukkan total yang dibayar dan bunga tahunannya.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleFileSelected}
                  className="sr-only"
                  id="screenshot-upload"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-w-0 min-h-[76px] p-4 rounded-xl border border-[#10100F] bg-[#F4C354] hover:bg-[#E8B43C] active:scale-[0.99] text-[#10100F] text-left flex flex-col justify-center gap-1 transition-all cursor-pointer disabled:opacity-70"
                  >
                    <span className="flex items-center gap-2 text-sm font-bold wrap-anywhere">
                      {extracting ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      {extracting ? 'Membaca gambar...' : 'Unggah tangkapan layar'}
                    </span>
                    <span className="text-[11px] font-medium text-[#10100F]/75">
                      JPG, PNG, WebP · maks 5 MB
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={extracting}
                    onClick={handleOpenManual}
                    className="min-w-0 min-h-[76px] p-4 rounded-xl border border-[#10100F] bg-white hover:bg-slate-50 active:scale-[0.99] text-slate-900 text-left flex flex-col justify-center gap-1 transition-all cursor-pointer disabled:opacity-60"
                  >
                    <span className="flex items-center gap-2 text-sm font-bold wrap-anywhere">
                      <FileEdit className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Isi manual
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">Ketik angka sendiri</span>
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-slate-600">
                  Belum punya data?{' '}
                  <button
                    type="button"
                    onClick={handleUseSample}
                    className="font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-700 cursor-pointer"
                  >
                    Coba contoh
                  </button>
                  .
                </p>
                <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed max-w-xl wrap-anywhere">
                  Catatan: gambar tidak disimpan. Ini alat hitung, bukan alat penilai kredit.
                  <br />
                  Klik pilihan atau Coba contoh → halaman bergulir otomatis ke form Kalkulator.
                </p>

                {extractError && (
                  <div
                    role="alert"
                    className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-950 space-y-3 wrap-anywhere max-w-xl"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="text-sm leading-relaxed min-w-0">
                        <p className="font-semibold">Tidak dapat memproses gambar</p>
                        <p className="mt-1">{extractError}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenManual}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors cursor-pointer"
                    >
                      Lanjut isi manual
                    </button>
                  </div>
                )}
                {successNotice && (
                  <div
                    role="status"
                    className="p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 flex items-start gap-2.5 text-sm wrap-anywhere max-w-xl"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0">{successNotice}</span>
                  </div>
                )}
              </div>

              <div className="min-w-0 flex justify-center lg:justify-end">
                <img
                  src={mascotUrl}
                  alt="Maskot NERACA, katak berkalkulator"
                  className="w-48 sm:w-64 lg:w-full lg:max-w-sm select-none"
                />
              </div>
            </div>
          </section>

          <section
            aria-label="Kalkulator penawaran"
            className="border-t border-dashed border-slate-300 px-4 sm:px-8 py-6 sm:py-8 space-y-5"
          >
            <div className="min-w-0 space-y-1.5">
              <span className="inline-block bg-[#10100F] text-white text-[10px] font-bold tracking-wider uppercase px-2 py-1 rounded-sm">
                Kalkulator
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Konfirmasi data penawaran</h2>
              <p className="text-sm text-slate-600 leading-relaxed wrap-anywhere">
                Periksa atau isi angka sesuai rencana di aplikasi atau brosur.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-6 min-w-0 space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleFileSelected}
                  className="sr-only"
                  id="screenshot-reupload"
                />
                {extractError && (
                  <div
                    role="alert"
                    className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-950 flex items-start gap-2.5 text-sm wrap-anywhere"
                  >
                    <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0">{extractError}</span>
                  </div>
                )}
                {successNotice && (
                  <div
                    role="status"
                    className="p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 flex items-start gap-2.5 text-sm wrap-anywhere"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0">{successNotice}</span>
                  </div>
                )}

                <OfferForm
                  embedded
                  value={offerInput}
                  rawFields={rawFields}
                  onChange={handleFormChange}
                  onSubmit={handleSubmitForm}
                  onConfirmLessThanPrice={handleConfirmLessThanPrice}
                  errors={errors}
                  needsLessThanPriceConfirmation={needsConfirmation}
                  previewTotalPaid={previewTotals.totalPaid}
                  previewBaseAmount={previewTotals.baseAmount}
                  sourceLabel={sourceLabel}
                  onReset={handleReset}
                  onUseSample={handleUseSample}
                  onSelectScenario={(sc) => handleSelectScenario(sc, true)}
                  onClearManual={handleClearManual}
                  selectedScenario={selectedScenario}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-3 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {extracting ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{extracting ? 'Membaca gambar...' : 'Unggah gambar lain'}</span>
                  </button>
                </div>
              </div>

              <div ref={resultSectionRef} className="lg:col-span-6 min-w-0 scroll-mt-20">
                {successNotice && (
                  <div
                    role="status"
                    className="mb-3 p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 flex items-start gap-2.5 text-sm wrap-anywhere"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0">{successNotice}</span>
                  </div>
                )}
                {result ? (
                  <ResultCard
                    embedded
                    result={result}
                    summary={summary}
                    summaryLoading={summaryLoading}
                    onCheckCapacity={handleCheckCapacityFromOffer}
                    onAddToCompare={handleAddToCompare}
                    canAddToCompare={comparedOffers.length < 3}
                    isLoggedIn={Boolean(user)}
                    onSaveResult={user ? () => void handleSaveResult() : undefined}
                    savingResult={savingResult}
                    saveMessage={saveMessage}
                    onRequestLogin={
                      authState === 'anonymous' ? () => setAuthModalOpen(true) : undefined
                    }
                  />
                ) : (
                  <section
                    aria-label="Hasil perhitungan"
                    className="min-w-0 rounded-2xl border border-slate-900/70 bg-white p-5 sm:p-6 space-y-2.5"
                  >
                    <p className="text-[10px] font-bold tracking-wider uppercase text-slate-500">
                      Hasil (setelah klik hitung)
                    </p>
                    <h2 className="text-lg font-bold text-slate-900">Hasil akan muncul di sini</h2>
                    <p className="text-sm text-slate-600 leading-relaxed wrap-anywhere">
                      Periksa angka pada formulir konfirmasi. Perhitungan hanya berjalan setelah Anda
                      menekan tombol <strong className="text-slate-900">Hitung</strong>, atau langsung
                      pilih salah satu dari <strong className="text-slate-900">Pilih skenario contoh</strong>.
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Untuk cicilan bulanan, biaya awal dikurangkan dari dana yang diterima pada
                      periode awal (t=0), sedangkan biaya rutin ditambahkan ke cicilan tiap bulan.
                    </p>
                  </section>
                )}
              </div>
            </div>
          </section>

          <div
            ref={compareSectionRef}
            className={
              comparedOffers.length > 0
                ? 'min-w-0 scroll-mt-20 border-t border-dashed border-slate-300 px-4 sm:px-8 py-6 sm:py-8'
                : 'min-w-0'
            }
          >
            <CompareSection
              embedded
              offers={comparedOffers}
              onRemove={handleRemoveComparedOffer}
              onClear={() => setComparedOffers([])}
            />
          </div>

          <div
            ref={capacitySectionRef}
            className="min-w-0 scroll-mt-20 border-t border-dashed border-slate-300 px-4 sm:px-8 py-6 sm:py-8"
          >
            <CreditCapacitySection
              embedded
              prefillOffer={prefillCapacityOffer}
              loadScenarioRequest={loadCapacityScenario}
            />
          </div>

          <GuideSection>
            <div className="space-y-3">
              <p className="text-sm text-slate-700 leading-relaxed wrap-anywhere">
                Alat ini tidak menilai apakah suatu tawaran murah atau mahal, dan tidak memberi
                rekomendasi untuk mengambil atau menolak cicilan atau pinjaman. Perbandingan hanya
                menampilkan angka dari data yang Anda masukkan. Data akun (email) dan riwayat
                tawaran hanya disimpan bila Anda mendaftar dan menekan &quot;Simpan hasil&quot;;
                gambar tangkapan layar tetap tidak disimpan.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const sampleQ = 'Apakah tawaran ini layak diambil?';
                    setAdviceQuery(sampleQ);
                    runAdviceCheck(sampleQ);
                  }}
                  className="min-h-[44px] max-w-full px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-medium text-slate-800 transition-colors cursor-pointer text-left wrap-anywhere"
                >
                  Apakah tawaran ini layak diambil?
                </button>
              </div>

              <form onSubmit={handleAdviceCheckSubmit} className="flex flex-col sm:flex-row gap-2">
                <label htmlFor="advice-check" className="sr-only">
                  Ajukan pertanyaan tentang penawaran
                </label>
                <input
                  id="advice-check"
                  type="text"
                  value={adviceQuery}
                  onChange={(e) => {
                    setAdviceQuery(e.target.value);
                    if (adviceEmptyHint) setAdviceEmptyHint(false);
                  }}
                  placeholder="Contoh: Sebaiknya ambil tawaran ini atau tidak?"
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-700"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 whitespace-nowrap cursor-pointer shrink-0"
                >
                  Periksa
                </button>
              </form>

              <div aria-live="polite" className="min-w-0">
                {adviceEmptyHint && (
                  <p className="text-xs font-medium text-amber-800 wrap-anywhere">
                    Ketik pertanyaan dulu, atau pilih contoh di atas.
                  </p>
                )}

                {checkedAdviceQuestion !== null && (
                  <div className="p-4 rounded-xl border border-slate-300 bg-slate-50 space-y-2.5 text-sm text-slate-800 leading-relaxed wrap-anywhere">
                    <p className="text-xs text-slate-500 wrap-anywhere">
                      Pertanyaan Anda:{' '}
                      <span className="font-medium text-slate-700">{checkedAdviceQuestion}</span>
                    </p>
                    <p>
                      {isAdviceQuestion(checkedAdviceQuestion)
                        ? 'Alat ini tidak memberikan saran keuangan atau rekomendasi untuk mengambil atau menolak penawaran. Keputusan keuangan sepenuhnya menjadi pertimbangan Anda sendiri berdasarkan angka dan kemampuan bayar Anda.'
                        : 'Alat ini hanya menghitung total pembayaran, selisih biaya, suku bunga per periode, bunga nominal tahunan, bunga efektif tahunan, dan jadwal pembayaran berdasarkan angka yang Anda konfirmasi. Alat ini tidak memberikan saran keuangan.'}
                    </p>
                    <p className="pt-2 border-t border-slate-200 text-xs text-slate-600 wrap-anywhere">
                      <strong className="text-slate-800">Yang bisa dibantu alat ini:</strong> Hitung
                      bunga efektif, total biaya dan jadwal bayar, serta cek kapasitas kredit;
                      keputusan tetap di tangan Anda.
                    </p>
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          document
                            .getElementById('kalkulator')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="min-h-[44px] py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:text-slate-900 underline underline-offset-4 cursor-pointer text-left wrap-anywhere"
                      >
                        Coba hitung penawaran saya
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </GuideSection>
        </div>
      </main>

      <footer className={`border-t-2 border-[#10100F] bg-[#F4C354] ${activeDemoStep ? 'pb-40 sm:pb-24' : 'pb-16 sm:pb-4'}`}>
        <div className="w-full px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#10100F]/85 wrap-anywhere">
          <div className="space-y-0.5">
            <span className="block font-medium">NERACA · Alat hitung biaya cicilan dan pinjaman</span>
            <span className="block text-[11px] text-[#10100F]/65">
              Gambar diproses di memori dan tidak disimpan · Riwayat hanya saat Anda masuk
            </span>
          </div>
          <span className="flex items-center gap-2 font-medium">
            <a href="#batas-alat" className="underline underline-offset-2 hover:text-[#10100F]">
              Privasi
            </a>
            <span aria-hidden="true">·</span>
            <a href="#panduan" className="underline underline-offset-2 hover:text-[#10100F]">
              Panduan
            </a>
          </span>
        </div>
      </footer>

      {activeDemoStep && (
        <DemoStepperBar
          step={activeDemoStep}
          onPrev={() => {
            if (demoStepIndex !== null && demoStepIndex > 0) {
              applyDemoStep(demoStepIndex - 1);
            }
          }}
          onNext={() => {
            if (demoStepIndex !== null && demoStepIndex < DEMO_STEPS.length - 1) {
              applyDemoStep(demoStepIndex + 1);
            }
          }}
          onExit={handleExitDemo}
        />
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(nextUser) => {
          setUser(nextUser);
          setAuthState('authenticated');
          setSaveMessage(null);
        }}
      />

      <HistoryPage
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onCompare={handleHistoryCompare}
        onAccountDeleted={() => {
          setUser(null);
          setAuthState('anonymous');
          setHistoryOpen(false);
          setSaveMessage(null);
        }}
      />
    </div>
  );
}
