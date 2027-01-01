import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, endSession, refreshSession, session, setUnauthorizedHandler } from './client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('api client sessions', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    session.setToken(null);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the access token in memory, not in storage', () => {
    session.setToken('abc');
    expect(session.token()).toBe('abc');
  });

  it('shares one refresh call between parallel callers', async () => {
    fetchMock.mockResolvedValue(json(200, { token: 'fresh' }));
    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);
    expect([a, b]).toEqual(['fresh', 'fresh']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/refresh', expect.objectContaining({ method: 'POST' }));
    expect(session.token()).toBe('fresh');
  });

  it('renews an expired access token and retries the request once', async () => {
    session.setToken('expired');
    fetchMock
      .mockResolvedValueOnce(json(401, { error: 'Invalid or expired token' }))
      .mockResolvedValueOnce(json(200, { token: 'fresh' }))
      .mockResolvedValueOnce(json(200, [{ id: 1 }]));

    await expect(api('/profiles')).resolves.toEqual([{ id: 1 }]);
    const retried = fetchMock.mock.calls[2][1] as RequestInit;
    expect(new Headers(retried.headers).get('Authorization')).toBe('Bearer fresh');
  });

  it('signs out when the refresh cookie is no longer valid', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    session.setToken('expired');
    fetchMock
      .mockResolvedValueOnce(json(401, { error: 'expired' }))
      .mockResolvedValueOnce(json(401, { error: 'Session expired' }));

    await expect(api('/profiles')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(session.token()).toBeNull();
  });

  it('does not try to refresh when a password is wrong', async () => {
    session.setToken('still-valid');
    fetchMock.mockResolvedValueOnce(json(401, { error: 'Incorrect email or password' }));
    await expect(api('/auth/login', { method: 'POST', json: {} })).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('revokes the session on the server at sign-out', async () => {
    session.setToken('abc');
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await endSession();
    expect(session.token()).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' }));
  });
});
