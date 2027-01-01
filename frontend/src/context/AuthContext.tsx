import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, endSession, refreshSession, session, setUnauthorizedHandler } from '../api/client';
import type { Profile } from '../api/types';

interface AuthState {
  token: string | null;
  profile: Profile | null;
  /** True while the app checks the session cookie after a page load. */
  booting: boolean;
  restoring: boolean;
  login: (email: string, password: string, mode: 'login' | 'register') => Promise<void>;
  logout: () => void;
  selectProfile: (p: Profile | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [restoring, setRestoring] = useState(() => Boolean(session.profileId()));

  // Local sign-out: used when the server says the session is gone.
  const clearSession = useCallback(() => {
    session.setToken(null);
    session.setProfileId(null);
    setToken(null);
    setProfile(null);
    queryClient.clear();
  }, [queryClient]);

  // User sign-out: also revokes the refresh cookie on the server.
  const logout = useCallback(() => {
    void endSession();
    clearSession();
  }, [clearSession]);

  useEffect(() => setUnauthorizedHandler(clearSession), [clearSession]);

  // After a page load the access token is gone (it was only in memory); the httpOnly cookie brings it back.
  useEffect(() => {
    let active = true;
    refreshSession()
      .then((t) => active && setToken(t))
      .finally(() => active && setBooting(false));
    return () => {
      active = false;
    };
  }, []);

  // Restore the previously selected profile after a page reload.
  useEffect(() => {
    const saved = session.profileId();
    if (booting) return;
    if (!token || !saved || profile) {
      setRestoring(false);
      return;
    }
    api<Profile[]>('/profiles')
      .then((list) => setProfile(list.find((p) => String(p.id) === saved) ?? null))
      .catch(() => {})
      .finally(() => setRestoring(false));
  }, [booting, token, profile]);

  const login = useCallback(async (email: string, password: string, mode: 'login' | 'register') => {
    const res = await api<{ token: string }>(`/auth/${mode}`, { method: 'POST', json: { email, password } });
    session.setToken(res.token);
    setToken(res.token);
  }, []);

  const selectProfile = useCallback(
    (p: Profile | null) => {
      session.setProfileId(p?.id ?? null);
      setProfile(p);
      // Catalog results differ for kids profiles, so drop everything cached for the previous one.
      queryClient.removeQueries();
    },
    [queryClient],
  );

  const value = useMemo(
    () => ({ token, profile, booting, restoring, login, logout, selectProfile }),
    [token, profile, booting, restoring, login, logout, selectProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
