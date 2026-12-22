"use client";
import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@/lib/types';
import { db } from '@/lib/storage';
import { setMemoryStakeUser } from '@/lib/services/access-switching';
import { evaluateSafeLogoutCleanup } from '@/lib/sync/outbox-store';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';

interface AuthContextType {
  user: User | null;
  login: (username: string) => boolean;
  logout: () => void;
  setSessionUser?: (sessionUser: User | null) => void;
  isLoading: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const handleStorageError = (e: any) => {
      const msg = e.detail?.message || 'Erro de armazenamento local';
      // We must use dynamic import for toast because it might not be available
      import('@/components/design-system/Toast').then(({ toast }) => {
        toast.error(msg, { duration: 5000 });
      });
    };
    window.addEventListener('contagem_storage_error', handleStorageError);

    let cancelled = false;

    const loadSession = async () => {
      try {
        if (isSupabaseBackendEnabled()) {
          const res = await fetch('/api/auth/me', { cache: 'no-store' });
          if (res.ok) {
            const data = (await res.json()) as {
              session?: {
                userId: string;
                username: string;
                role: 'estaca' | 'unidade';
                stakeId: string;
                unitId: string | null;
              };
            };
            if (!cancelled && data.session) {
              const verifiedUser: User = {
                id: data.session.userId,
                username: data.session.username,
                role: data.session.role,
                stakeId: data.session.stakeId,
                unitId: data.session.unitId || undefined,
              };
              setUser(verifiedUser);
              if (verifiedUser.role === 'estaca') {
                void import('@/lib/services/conference-confirmation-forms').then((m) =>
                  m.ensureConferenceAdminSession(verifiedUser)
                );
              }
              return;
            }
          }
          if (!cancelled) {
            localStorage.removeItem('auth_user');
            sessionStorage.removeItem('auth_user');
            setUser(null);
          }
          return;
        }

        const storedUser = localStorage.getItem('auth_user') || sessionStorage.getItem('auth_user');
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          const account = parsed?.username ? db.getUserAccountByUsername(parsed.username) : undefined;
          if (account && account.status === 'inactive') {
            localStorage.removeItem('auth_user');
            sessionStorage.removeItem('auth_user');
            if (!cancelled) setUser(null);
          } else {
            if (!cancelled) setUser(parsed);
            if (parsed?.role === 'estaca') {
              void import('@/lib/services/conference-confirmation-forms').then((m) =>
                m.ensureConferenceAdminSession(parsed)
              );
            }
          }
        }
      } catch (e) {
        console.error('Error loading stored user:', e);
        localStorage.removeItem('auth_user');
        sessionStorage.removeItem('auth_user');
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadSession();

    return () => {
      cancelled = true;
      window.removeEventListener('contagem_storage_error', handleStorageError);
    };
  }, []);

  const login = (username: string) => {
    try {
      const foundUser = db.getUser(username);
      if (foundUser) {
        setUser(foundUser);
        if (typeof window !== 'undefined') {
          localStorage.setItem('auth_user', JSON.stringify(foundUser));
        }
        if (foundUser.role === 'estaca') {
          void import('@/lib/services/conference-confirmation-forms').then((m) =>
            m.ensureConferenceAdminSession(foundUser)
          );
        }
        return true;
      }
      return false;
    } catch (e) {
      console.error('Error during login:', e);
      return false;
    }
  };

  const logout = () => {
    const currentUserId = user?.id;
    let preservedPendingCount = 0;
    if (typeof window !== 'undefined' && currentUserId) {
      try {
        const cleanup = evaluateSafeLogoutCleanup(currentUserId);
        preservedPendingCount = cleanup.preservedPendingCount;
      } catch {
        // Nunca bloquear logout em caso de erro de leitura do storage
      }
    }

    setUser(null);
    setMemoryStakeUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_user');
      localStorage.removeItem('contagem_stake_user');
      sessionStorage.removeItem('auth_user');
      sessionStorage.removeItem('contagem_stake_user');
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        try {
          navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_SHELL_CACHE' });
        } catch {
          // Limpeza best-effort de shell ao sair
        }
      }
      if (preservedPendingCount > 0) {
        void import('@/components/design-system/Toast').then(({ toast }) => {
          toast.warning(
            `${preservedPendingCount} alteração(ões) pendente(s) preservada(s) com segurança neste dispositivo. Entre novamente com esta conta para sincronizar.`,
            { duration: 6000 }
          );
        });
      }
      void fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      void fetch('/api/conference-forms/session', { method: 'DELETE' }).catch(() => {});
    }
  };

  const setSessionUser = (sessionUser: User | null) => {
    setUser(sessionUser);
    if (typeof window !== 'undefined') {
      if (sessionUser) {
        localStorage.setItem('auth_user', JSON.stringify(sessionUser));
        if (sessionUser.role === 'estaca') {
          void import('@/lib/services/conference-confirmation-forms').then((m) =>
            m.ensureConferenceAdminSession(sessionUser)
          );
        }
      } else {
        localStorage.removeItem('auth_user');
        sessionStorage.removeItem('auth_user');
        void fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        void fetch('/api/conference-forms/session', { method: 'DELETE' }).catch(() => {});
      }
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, setSessionUser, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    return { user: null, login: () => false, logout: () => {}, setSessionUser: () => {}, isLoading: false };
  }
  return context;
}

export function useSafeAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    return { user: null, login: () => false, logout: () => {}, setSessionUser: () => {}, isLoading: false };
  }
  return context;
}
