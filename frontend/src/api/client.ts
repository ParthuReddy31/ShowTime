const TOKEN_KEY = 'sv.token';
const PROFILE_KEY = 'sv.profile';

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

export const session = {
  token: () => read(TOKEN_KEY),
  profileId: () => read(PROFILE_KEY),
  setToken: (t: string | null) => write(TOKEN_KEY, t),
  setProfileId: (id: number | null) => write(PROFILE_KEY, id === null ? null : String(id)),
};

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = session.token();
  const profileId = session.profileId();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (profileId && path.startsWith('/catalog')) headers.set('X-Profile-Id', profileId);
  if (init.json !== undefined) headers.set('Content-Type', 'application/json');

  const res = await fetch(`/api${path}`, {
    ...init,
    headers,
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });

  if (res.status === 401 && token) onUnauthorized();
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
