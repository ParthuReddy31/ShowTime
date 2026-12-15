import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, session, setUnauthorizedHandler } from '../api/client';
import type { Profile } from '../api/types';

interface AuthState {
  token: string | null;
  profile: Profile | null;
  restoring: boolean;
  login: (email: string, password: string, mode: 'login' | 'register') => Promise<void>;
  logout: () => void;
  selectProfile: (p: Profile | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(session.token);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [restoring, setRestoring] = useState(() => Boolean(session.token() && session.profileId()));

  const logout = useCallback(() => {
    session.setToken(null);
    session.setProfileId(null);
    setToken(null);
    setProfile(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => setUnauthorizedHandler(logout), [logout]);

  // Restore the previously selected profile after a page reload.
  useEffect(() => {
    const saved = session.profileId();
    if (!token || !saved || profile) {
      setRestoring(false);
      return;
    }
    api<Profile[]>('/profiles')
      .then((list) => setProfile(list.find((p) => String(p.id) === saved) ?? null))
      .catch(() => {})
      .finally(() => setRestoring(false));
  }, [token, profile]);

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
    () => ({ token, profile, restoring, login, logout, selectProfile }),
    [token, profile, restoring, login, logout, selectProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
