import type { OfferInput } from './types.ts';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface AuthUser {
  id: string;
  email: string;
  createdAt: string;
}

export interface StoredOffer {
  id: string;
  label: string;
  input: OfferInput;
  totalPaid: number;
  effectiveAnnual: number;
  effectiveOver1000Pct: boolean;
  createdAt: string;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  let data: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : 'Terjadi kesalahan pada server.';
    throw new ApiError(response.status, message);
  }
  return data as T;
}
