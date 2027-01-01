// The access token lives only in this module's memory: scripts can't find it in localStorage, and it
// expires in minutes. The long-lived session is an httpOnly cookie that only /api/auth/* receives.
const LEGACY_TOKEN_KEY = 'sv.token'; // older builds kept the token here; removed on load
const PROFILE_KEY = 'sv.profile';
let accessToken: string | null = null;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode) — session simply won't persist */
  }
}

write(LEGACY_TOKEN_KEY, null);

export const session = {
  token: () => accessToken,
  profileId: () => read(PROFILE_KEY),
  setToken: (t: string | null) => {
    accessToken = t;
  },
  setProfileId: (id: number | null) => write(PROFILE_KEY, id === null ? null : String(id)),
};

// Several requests can hit a 401 at once when the access token expires; they share one refresh call.
let refreshing: Promise<string | null> | null = null;

/** Trades the httpOnly refresh cookie for a new access token. Resolves to null when there is no session. */
export function refreshSession(): Promise<string | null> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    .then(async (res) => (res.ok ? ((await res.json()) as { token: string }).token : null))
    .catch(() => null)
    .then((token) => {
      session.setToken(token);
      return token;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Revokes the refresh cookie on the server. Local state is cleared by the caller either way. */
export async function endSession() {
  session.setToken(null);
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const send = (token: string | null) => {
    const headers = new Headers(init.headers);
    const profileId = session.profileId();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (profileId && path.startsWith('/catalog')) headers.set('X-Profile-Id', profileId);
    if (init.json !== undefined) headers.set('Content-Type', 'application/json');
    return fetch(`/api${path}`, {
      ...init,
      headers,
      credentials: 'same-origin',
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    });
  };

  const token = session.token();
  let res = await send(token);

  // Access token expired: renew it from the cookie once and retry. Auth calls answer 401 for bad passwords.
  if (res.status === 401 && token && !path.startsWith('/auth/')) {
    const renewed = await refreshSession();
    if (renewed) res = await send(renewed);
    if (res.status === 401) onUnauthorized();
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
