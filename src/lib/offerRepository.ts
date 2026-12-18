import { ApiError, apiRequest, type AuthUser, type StoredOffer } from './api.ts';
import type { OfferInput } from './types.ts';

export type AuthStatus =
  | { state: 'disabled'; user: null }
  | { state: 'anonymous'; user: null }
  | { state: 'authenticated'; user: AuthUser };

export async function loadAuthStatus(): Promise<AuthStatus> {
  try {
    const data = await apiRequest<{ user: AuthUser }>('/api/me');
    return { state: 'authenticated', user: data.user };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 503) return { state: 'disabled', user: null };
      if (err.status === 401) return { state: 'anonymous', user: null };
    }
    throw err;
  }
}

export function registerAccount(
  email: string,
  password: string,
): Promise<{ user: AuthUser }> {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function loginAccount(email: string, password: string): Promise<{ user: AuthUser }> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function logoutAccount(): Promise<{ ok: boolean }> {
  return apiRequest('/api/auth/logout', { method: 'POST' });
}

export function deleteAccount(): Promise<{ ok: boolean }> {
  return apiRequest('/api/me', { method: 'DELETE' });
}

export function exportAccountData(): Promise<{
  exportedAt: string;
  user: AuthUser;
  offers: StoredOffer[];
}> {
  return apiRequest('/api/me/export');
}

export async function listOffers(): Promise<StoredOffer[]> {
  const data = await apiRequest<{ offers: StoredOffer[] }>('/api/offers');
  return data.offers;
}

export async function createOffer(label: string, input: OfferInput): Promise<StoredOffer> {
  const data = await apiRequest<{ offer: StoredOffer }>('/api/offers', {
    method: 'POST',
    body: JSON.stringify({ label, input }),
  });
  return data.offer;
}

export async function renameOffer(id: string, label: string): Promise<StoredOffer> {
  const data = await apiRequest<{ offer: StoredOffer }>(`/api/offers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
  return data.offer;
}

export function deleteOffer(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
