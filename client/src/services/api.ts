/**
 * Normalizes VITE_API_BASE_URL so both bare origins (https://host) and /api paths work cleanly.
 */
export function normalizeApiBase(raw: string | undefined): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '/api';
  if (/^https?:\/\//i.test(trimmed) && !/\/api$/i.test(trimmed)) {
    return `${trimmed}/api`;
  }
  return trimmed;
}

const API_BASE = normalizeApiBase(
  typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_API_BASE_URL : undefined
);

export function getToken(): string | null {
  return localStorage.getItem('reliefai_token');
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem('reliefai_token', token);
  } else {
    localStorage.removeItem('reliefai_token');
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: unknown = {};
  let isJson = false;
  try {
    data = text ? JSON.parse(text) : {};
    isJson = true;
  } catch {
    data = { error: text };
  }

  if (!isJson) {
    throw new Error(
      `Backend API (${API_BASE}${path}) returned non-JSON content (HTTP ${res.status}). Start the backend locally with "npm run dev" or set VITE_API_BASE_URL in Vercel Environment Variables.`
    );
  }

  if (!res.ok) {
    const errMsg = (data as { error?: string })?.error || `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}
