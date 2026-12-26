import { handleOfflineRequest } from './offlineStore';

const STORAGE_KEY = 'ytp_api_base_url';

export function getApiBaseUrl(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)?.trim();
    if (saved) return saved.replace(/\/$/, '');
  } catch {
    // ignore storage errors
  }
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  return envUrl ? envUrl.replace(/\/$/, '') : '';
}

export function setApiBaseUrl(url: string): void {
  try {
    const cleaned = url.trim().replace(/\/$/, '');
    if (cleaned) {
      window.localStorage.setItem(STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function isOfflineMode(): boolean {
  return !getApiBaseUrl() && !import.meta.env.DEV;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const method = (init?.method ?? 'GET').toUpperCase();
  const parsedBody = init?.body && typeof init.body === 'string'
    ? (JSON.parse(init.body) as Record<string, unknown>)
    : undefined;

  // In standalone Android APK with no backend URL configured, use persistent on-device storage directly.
  if (!baseUrl && !import.meta.env.DEV) {
    return handleOfflineRequest<T>(path, method, parsedBody);
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    // If no custom server URL was forced, gracefully fall back to on-device mode
    if (!baseUrl) {
      return handleOfflineRequest<T>(path, method, parsedBody);
    }
    throw new Error(`Cannot reach backend at ${baseUrl}. Clear the URL in Settings to use Offline Mode.`);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (!baseUrl) {
      return handleOfflineRequest<T>(path, method, parsedBody);
    }
    throw new Error('Server returned HTML instead of JSON. Check your Backend API Server URL in Settings.');
  }

  const data = await res.json().catch(() => null);
  if (data === null || typeof data !== 'object') {
    throw new Error('Invalid JSON response from backend server.');
  }
  if (!res.ok) {
    const err = (data as { error?: string }).error ?? `Request failed (${res.status})`;
    throw new Error(err);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: body !== undefined ? JSON.stringify(body) : undefined }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
