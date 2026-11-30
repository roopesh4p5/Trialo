import type { ApiErrorPayload, AuthTokenResponse, ValidationFieldError } from '@/types/api';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

const ACCESS_TOKEN_KEY = 'trialo_access_token';
const REFRESH_TOKEN_KEY = 'trialo_refresh_token';
const PROACTIVE_REFRESH_BUFFER_MS = 30 * 1000;

export class ApiError extends Error {
  status: number;
  code: string;
  details: { fields?: ValidationFieldError[]; [key: string]: unknown };

  constructor(
    status: number,
    code: string,
    message: string,
    details: { fields?: ValidationFieldError[]; [key: string]: unknown } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function extractFieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError)) return {};
  const fields = err.details?.fields;
  if (!Array.isArray(fields)) return {};
  const mapped: Record<string, string> = {};
  for (const item of fields) {
    if (item?.field && item?.message && !mapped[item.field]) {
      mapped[item.field] = item.message;
    }
  }
  return mapped;
}

export function getStoredTokens(): { accessToken: string | null; refreshToken: string | null } {
  if (typeof window === 'undefined') return { accessToken: null, refreshToken: null };
  return {
    accessToken: window.localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: window.localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function setStoredTokens(accessToken: string, refreshToken: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearStoredTokens(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
}

function getJwtExpiryMs(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

function isTokenExpiringSoon(token: string): boolean {
  const expMs = getJwtExpiryMs(token);
  if (expMs === null) return false;
  return expMs <= Date.now() + PROACTIVE_REFRESH_BUFFER_MS;
}

type AuthFailureListener = (info: { code: string; message: string }) => void;
let authFailureListener: AuthFailureListener | null = null;

export function registerAuthFailureListener(listener: AuthFailureListener | null) {
  authFailureListener = listener;
}

let inflightRefresh: Promise<{ accessToken: string | null; errorCode?: string; errorMessage?: string }> | null = null;

async function tryRefreshAccessToken(usedAccessToken?: string | null): Promise<{
  accessToken: string | null;
  errorCode?: string;
  errorMessage?: string;
}> {
  // If another concurrent request already rotated the tokens, reuse the new access token
  const latest = getStoredTokens().accessToken;
  if (usedAccessToken && latest && latest !== usedAccessToken) {
    return { accessToken: latest };
  }

  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) {
      return { accessToken: null, errorCode: 'NOT_SIGNED_IN', errorMessage: 'Please sign in.' };
    }
    try {
      const refreshHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (API_BASE.includes('ngrok')) {
        refreshHeaders['ngrok-skip-browser-warning'] = 'true';
      }
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: refreshHeaders,
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!res.ok) {
        clearStoredTokens();
        const errBody = (await res.json().catch(() => null)) as ApiErrorPayload | null;
        return {
          accessToken: null,
          errorCode: errBody?.error?.code || 'SESSION_EXPIRED',
          errorMessage: errBody?.error?.message || 'Your session has ended. Sign in again.',
        };
      }

      const data = (await res.json()) as AuthTokenResponse;
      setStoredTokens(data.access_token, data.refresh_token);
      return { accessToken: data.access_token };
    } catch {
      return {
        accessToken: null,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'Unable to renew your session. Please try again.',
      };
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

async function parseJsonSafe(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function executeAuthorizedFetch(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<Response> {
  const { skipAuthRefresh, ...init } = options;
  const headers = new Headers(init.headers);

  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (API_BASE.includes('ngrok') && !headers.has('ngrok-skip-browser-warning')) {
    headers.set('ngrok-skip-browser-warning', 'true');
  }

  let { accessToken } = getStoredTokens();

  // Proactive refresh before sending large uploads or requests when token is expired/expiring
  if (!skipAuthRefresh && accessToken && !headers.has('Authorization') && isTokenExpiringSoon(accessToken)) {
    const preRefresh = await tryRefreshAccessToken(accessToken);
    if (preRefresh.accessToken) {
      accessToken = preRefresh.accessToken;
    } else if (preRefresh.errorCode && preRefresh.errorCode !== 'NETWORK_ERROR') {
      authFailureListener?.({
        code: preRefresh.errorCode,
        message: preRefresh.errorMessage || 'Your session has ended. Sign in again.',
      });
      throw new ApiError(
        401,
        preRefresh.errorCode,
        preRefresh.errorMessage || 'Your session has ended. Sign in again.'
      );
    }
  }

  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let res = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (!res.ok && res.status === 401 && !skipAuthRefresh) {
    const errPayload = (await parseJsonSafe(res)) as ApiErrorPayload | null;
    const code = errPayload?.error?.code || 'NOT_SIGNED_IN';
    const message = errPayload?.error?.message || 'Your session has ended. Sign in again.';

    if (code === 'TOKEN_EXPIRED') {
      const refreshResult = await tryRefreshAccessToken(accessToken);
      if (refreshResult.accessToken) {
        headers.set('Authorization', `Bearer ${refreshResult.accessToken}`);
        res = await fetch(`${API_BASE}${path}`, { ...init, headers });
      } else {
        if (refreshResult.errorCode && refreshResult.errorCode !== 'NETWORK_ERROR') {
          authFailureListener?.({
            code: refreshResult.errorCode,
            message: refreshResult.errorMessage || message,
          });
        }
        throw new ApiError(
          401,
          refreshResult.errorCode || 'SESSION_EXPIRED',
          refreshResult.errorMessage || message
        );
      }
    } else {
      clearStoredTokens();
      authFailureListener?.({ code, message });
      throw new ApiError(401, code, message, errPayload?.error?.details || {});
    }
  }

  return res;
}

async function throwResponseError(res: Response, skipAuthRefresh?: boolean): Promise<never> {
  const parsed = await parseJsonSafe(res);
  const errPayload = parsed as ApiErrorPayload | null;
  const code = errPayload?.error?.code || 'REQUEST_FAILED';
  const message =
    errPayload?.error?.message || `Request failed with status ${res.status}.`;
  const details = errPayload?.error?.details || {};

  if (res.status === 401 && !skipAuthRefresh) {
    clearStoredTokens();
    authFailureListener?.({ code, message });
  }

  throw new ApiError(res.status, code, message, details);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const res = await executeAuthorizedFetch(path, options);

  if (res.status === 204) {
    return undefined as T;
  }

  if (!res.ok) {
    await throwResponseError(res, options.skipAuthRefresh);
  }

  const parsed = await parseJsonSafe(res);
  return parsed as T;
}

export async function apiFetchBlob(path: string): Promise<Blob> {
  const res = await executeAuthorizedFetch(path, { method: 'GET' });
  if (!res.ok) {
    await throwResponseError(res, false);
  }
  return res.blob();
}
