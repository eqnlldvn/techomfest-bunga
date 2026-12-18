import React, { useEffect, useRef, useState } from 'react';
import { History, LogIn, LogOut, UserPlus, X } from 'lucide-react';
import type { AuthUser } from '../lib/api.ts';
import { ApiError } from '../lib/api.ts';
import { loginAccount, registerAccount } from '../lib/offerRepository.ts';

interface AuthButtonProps {
  authState: 'checking' | 'disabled' | 'anonymous' | 'authenticated';
  user: AuthUser | null;
  onOpenAuth: () => void;
  onOpenHistory: () => void;
  onLogout: () => void;
  loggingOut: boolean;
}

export function AuthButton({
  authState,
  user,
  onOpenAuth,
  onOpenHistory,
  onLogout,
  loggingOut,
}: AuthButtonProps) {
  if (authState === 'disabled' || authState === 'checking') {
    return null;
  }

  if (authState === 'authenticated' && user) {
    return (
      <div className="flex items-center gap-1.5">
        <span
          className="hidden xl:inline max-w-[160px] truncate text-xs text-slate-500"
          title={user.email}
        >
          {user.email}
        </span>
        <button
          type="button"
          onClick={onOpenHistory}
          className="min-h-[44px] px-2.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 border border-slate-300 bg-white hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
        >
          <History className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Riwayat</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          aria-label="Keluar dari akun"
          className="min-h-[44px] px-2.5 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{loggingOut ? 'Keluar...' : 'Keluar'}</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenAuth}
      className="min-h-[44px] px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 border border-slate-300 bg-white hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
    >
      <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Masuk</span>
    </button>
  );
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

type AuthMode = 'login' | 'register';

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      closeRef.current?.focus();
    }, 10);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setError(null);
      setPassword('');
      setPasswordConfirm('');
    }
  }, [open]);

  if (!open) return null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setPassword('');
    setPasswordConfirm('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (mode === 'register' && password !== passwordConfirm) {
      setError('Konfirmasi kata sandi tidak sama.');
      return;
    }
    setSubmitting(true);
    try {
      const result =
        mode === 'register'
          ? await registerAccount(email, password)
          : await loginAccount(email, password);
      setPassword('');
      setPasswordConfirm('');
      onAuthenticated(result.user);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Terjadi kesalahan. Coba lagi.');
    } finally {
      setSubmitting(false);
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
        aria-labelledby="auth-modal-title"
        className="w-full sm:max-w-md bg-white sm:rounded-2xl border-0 sm:border sm:border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'register' ? (
              <UserPlus className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            ) : (
              <LogIn className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            )}
            <h2 id="auth-modal-title" className="text-lg font-bold text-slate-900">
              {mode === 'register' ? 'Daftar akun' : 'Masuk'}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog akun"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Pilih mode akun">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${
                mode === 'login'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${
                mode === 'register'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Daftar
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="auth-email" className="block text-sm font-semibold text-slate-800">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@contoh.com"
                className="mt-1 w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="block text-sm font-semibold text-slate-800">
                Kata sandi
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : undefined}
                maxLength={200}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
              {mode === 'register' && (
                <p className="mt-1 text-xs text-slate-500">Minimal 8 karakter.</p>
              )}
            </div>
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-password-confirm"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Ulangi kata sandi
                </label>
                <input
                  id="auth-password-confirm"
                  type="password"
                  required
                  maxLength={200}
                  autoComplete="new-password"
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? mode === 'register'
                  ? 'Membuat akun...'
                  : 'Masuk...'
                : mode === 'register'
                  ? 'Daftar'
                  : 'Masuk'}
            </button>
          </form>

          {error && (
            <p
              role="alert"
              className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-950 text-sm leading-relaxed"
            >
              {error}
            </p>
          )}

          <p className="text-xs text-slate-500 leading-relaxed">
            Dengan mendaftar, Anda menyetujui data akun (email) dan tawaran yang Anda simpan disimpan
            di database. Gambar tangkapan layar tetap tidak disimpan. Tanpa masuk, semua perhitungan
            tetap berjalan di memori tanpa disimpan.
          </p>
        </div>
      </div>
    </div>
  );
}
