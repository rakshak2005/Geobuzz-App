import type {
  AuthResponse,
  HistoryEntry,
  Rule,
  RuleDraft,
  User,
} from './types';

// ============================================================================
// GeoBuzz API client — shared by every page.
//
// The base URL follows the same rules as the Flutter client: local dev points
// at the local Express server, deployed builds point at Render. This avoids the
// classic "login spins forever" bug where a deployed site calls localhost.
// ============================================================================

const PRODUCTION_API = 'https://geobuzz-backend.onrender.com/api';

function resolveBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const host = window.location.hostname;
  const local =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local');
  return local ? 'http://localhost:5000/api' : PRODUCTION_API;
}

export const API_BASE_URL = resolveBaseUrl();

const TOKEN_KEY = 'geobuzz.token';
const SESSION_TOKEN_KEY = 'geobuzz.session_token';
const USER_KEY = 'geobuzz.user';

// Cached profile so a page reload paints the workspace immediately instead of
// waiting on /auth/me. It is validated in the background and dropped on 401/403.
export const userStore = {
  get: (): User | null => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  },
  set: (user: User) => {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      /* storage may be blocked in private mode */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(USER_KEY);
    } catch {
      /* ignore */
    }
  },
};

// Two scopes: localStorage for "keep me signed in", sessionStorage for
// this-tab-only sessions. Both are read by the request helper.
export const tokenStore = {
  get: (): string | null => {
    try {
      return (
        localStorage.getItem(TOKEN_KEY) ??
        sessionStorage.getItem(SESSION_TOKEN_KEY)
      );
    } catch {
      return null;
    }
  },
  set: (token: string, remember = true) => {
    try {
      if (remember) {
        localStorage.setItem(TOKEN_KEY, token);
        sessionStorage.removeItem(SESSION_TOKEN_KEY);
      } else {
        sessionStorage.setItem(SESSION_TOKEN_KEY, token);
        localStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      /* storage may be blocked in private mode */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      userStore.clear();
    } catch {
      /* ignore */
    }
  },
};

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  timeoutMs?: number;
}

// Hosted backends on free tiers can take ~30-50 s to wake from sleep. A short
// timeout aborts the login before the server is ready, and the browser reports
// that as a misleading "blocked by CORS policy" error.
const AUTH_TIMEOUT_MS = 45000;
const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    auth = true,
    timeoutMs = 20000,
  } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const url = `${API_BASE_URL}${path}`;
  const init: RequestInit = {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  };

  let response: Response;
  let attempt = 0;
  for (;;) {
    try {
      response = await fetchWithTimeout(url, init, timeoutMs);
      break;
    } catch (error) {
      // A cold start or edge hiccup fails before the server answers. Retry
      // once; a timeout is not retried so the visitor is not left waiting.
      const aborted =
        error instanceof DOMException && error.name === 'AbortError';
      if (!aborted && attempt === 0) {
        attempt += 1;
        await sleep(1200);
        continue;
      }
      if (aborted) {
        throw new ApiError(
          'The GeoBuzz server is taking longer than usual to respond. Please try again in a moment.',
          0,
        );
      }
      throw new ApiError(
        'Cannot reach the GeoBuzz server. It may be waking up — wait a few seconds and try again.',
        0,
      );
    }
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'message' in payload
        ? String((payload as { message: unknown }).message)
        : fallbackForStatus(response.status);
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export function fallbackForStatus(status: number): string {
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have access to this resource.';
  if (status === 404) return 'We could not find that item.';
  if (status === 409) return 'That item already exists.';
  if (status >= 500) return 'The server had a problem. Please try again shortly.';
  return 'Something went wrong. Please try again.';
}

export function isSessionExpiredStatus(status: number): boolean {
  return status === 401 || status === 403;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
export const api = {
  // Best-effort wake-up ping fired while the auth screen is visible.
  warmUp: () =>
    request<{ status: string }>('/health', {
      auth: false,
      timeoutMs: AUTH_TIMEOUT_MS,
    }).catch(() => undefined),

  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      auth: false,
      timeoutMs: AUTH_TIMEOUT_MS,
      body: { email: email.trim().toLowerCase(), password },
    }),

  register: (name: string, email: string, password: string) =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      auth: false,
      timeoutMs: AUTH_TIMEOUT_MS,
      body: { name: name.trim(), email: email.trim().toLowerCase(), password },
    }),

  google: (idToken: string, fallback: { email?: string | null; name?: string | null; googleId?: string | null }) =>
    request<AuthResponse>('/auth/google', {
      method: 'POST',
      auth: false,
      timeoutMs: AUTH_TIMEOUT_MS,
      body: { idToken, ...fallback },
    }),

  me: () => request<{ success: boolean; data: User }>('/auth/me'),

  // -------------------------------------------------------------------------
  // Rules
  // -------------------------------------------------------------------------
  listRules: () => request<{ success: boolean; count: number; data: Rule[] }>('/rules'),

  createRule: (draft: RuleDraft) =>
    request<{ success: boolean; data: Rule }>('/rules', {
      method: 'POST',
      body: draft,
    }),

  updateRule: (id: string, draft: RuleDraft) =>
    request<{ success: boolean; data: Rule }>(`/rules/${id}`, {
      method: 'PUT',
      body: draft,
    }),

  toggleRule: (id: string) =>
    request<{ success: boolean; data: Rule }>(`/rules/${id}/toggle`, {
      method: 'PATCH',
    }),

  deleteRule: (id: string) =>
    request<{ success: boolean }>(`/rules/${id}`, { method: 'DELETE' }),

  // -------------------------------------------------------------------------
  // History
  // -------------------------------------------------------------------------
  listHistory: (limit = 100) =>
    request<{ success: boolean; count: number; total: number; data: HistoryEntry[] }>(
      `/history?limit=${limit}`,
    ),

  createHistory: (entry: {
    ruleId?: string;
    ruleName: string;
    locationName: string;
    triggerType: string;
    actionType: string;
    status?: string;
    message?: string;
  }) =>
    request<{ success: boolean; data: HistoryEntry }>('/history', {
      method: 'POST',
      body: entry,
    }),

  clearHistory: () => request<{ success: boolean }>('/history', { method: 'DELETE' }),
};

export function friendlyError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}
