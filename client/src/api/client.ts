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

export class ApiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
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
    throw new ApiUnavailableError(
      baseUrl
        ? `Cannot reach backend at ${baseUrl}.`
        : 'No backend server configured. Set your server URL in Settings.',
    );
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    // In Capacitor Android, unknown /api/* paths fall back to index.html with HTTP 200.
    // Throw a clear error instead of returning {} and crashing React components.
    throw new ApiUnavailableError(
      'Backend API not connected (received HTML instead of JSON). Configure your Backend Server URL in Settings.',
    );
  }

  const data = await res.json().catch(() => null);
  if (data === null || typeof data !== 'object') {
    throw new ApiUnavailableError('Invalid JSON response from backend server.');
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
