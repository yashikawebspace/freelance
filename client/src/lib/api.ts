import type { ApiErrorBody, LoginResponse } from '@fos/shared';
import { useAuth } from '../store/auth.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly requestId?: string;
  constructor(status: number, code: string, message: string, details?: unknown, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Return the raw Response (for CSV/blob downloads). */
  raw?: boolean;
  /** Internal: skip the 401 → refresh → retry cycle. */
  noRefresh?: boolean;
}

const BASE = '/api';
const CSRF_HEADER = { 'X-Requested-With': 'fos' } as const;

function buildUrl(path: string, query?: Query): string {
  const url = new URL(BASE + path, window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }
  return url.pathname + url.search;
}

async function toApiError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> | null = null;
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    /* non-JSON error body */
  }
  const e = body?.error;
  return new ApiError(
    res.status,
    e?.code ?? (res.status === 429 ? 'RATE_LIMITED' : `HTTP_${res.status}`),
    e?.message ?? (res.statusText || 'Request failed'),
    e?.details,
    e?.requestId,
  );
}

// ───── single-flight refresh: N parallel 401s trigger exactly one /auth/refresh ─────
let refreshInFlight: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    const doRefresh = () =>
      fetch(BASE + '/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { ...CSRF_HEADER },
      });
    try {
      let res = await doRefresh();
      // Another tab rotated the refresh cookie a moment ago: the browser now holds the
      // new cookie, so wait briefly and retry exactly once.
      if (res.status === 401) {
        const err = await toApiError(res.clone());
        if (err.code === 'REFRESH_RACE') {
          await new Promise((r) => setTimeout(r, 300));
          res = await doRefresh();
        }
      }
      if (!res.ok) {
        useAuth.getState().clear();
        return false;
      }
      useAuth.getState().setSession((await res.json()) as LoginResponse);
      return true;
    } catch {
      // Network failure: keep current session if we had one, else anon.
      if (!useAuth.getState().accessToken) useAuth.getState().clear();
      return false;
    } finally {
      setTimeout(() => {
        refreshInFlight = null;
      }, 0);
    }
  })();
  return refreshInFlight;
}

export async function apiFetch<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, headers, signal, raw, noRefresh } = opts;
  const token = useAuth.getState().accessToken;
  const init: RequestInit = {
    method,
    credentials: 'same-origin',
    signal,
    headers: {
      ...CSRF_HEADER,
      Accept: raw ? '*/*' : 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };

  const res = await fetch(buildUrl(path, query), init);

  if (res.status === 401 && !noRefresh && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    const err = await toApiError(res.clone());
    if (err.code !== 'TOTP_REQUIRED' && (await refreshSession())) {
      return apiFetch<T>(path, { ...opts, noRefresh: true });
    }
    throw err;
  }
  if (!res.ok) throw await toApiError(res);
  if (raw) return res as unknown as T;
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') ?? '';
  return (ct.includes('application/json') ? await res.json() : undefined) as T;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => apiFetch<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
    apiFetch<T>(path, { method: 'POST', body: body ?? {}, headers }),
  put: <T>(path: string, body: unknown) => apiFetch<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body: unknown) => apiFetch<T>(path, { method: 'PATCH', body }),
  del: <T = void>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};

/** Authenticated file download (e.g. CSV) → triggers a browser save. */
export async function downloadFile(path: string, query: Query | undefined, fallbackName: string): Promise<void> {
  const res = await apiFetch<Response>(path, { query, raw: true });
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(cd);
  const name = (match?.[1] ?? fallbackName).replace(/[^\w.\-]/g, '_');
  downloadBlob(blob, name);
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const errorMessage = (e: unknown): string =>
  e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Something went wrong';
