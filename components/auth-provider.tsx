"use client";
import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@/lib/types';
import { db } from '@/lib/storage';
import { setMemoryStakeUser } from '@/lib/services/access-switching';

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

    try {
      const storedUser = localStorage.getItem('auth_user');
      if (storedUser) {
        const parsed = JSON.parse(storedUser);
        const account = parsed?.username ? db.getUserAccountByUsername(parsed.username) : undefined;
        if (account && account.status === 'inactive') {
          localStorage.removeItem('auth_user');
          setUser(null);
        } else {
          setUser(parsed);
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
      setUser(null);
    } finally {
      setIsLoading(false);
    }

    return () => {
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
    setUser(null);
    setMemoryStakeUser(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_user');
      localStorage.removeItem('contagem_stake_user');
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        try {
          navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_SHELL_CACHE' });
        } catch {
          // Limpeza best-effort de shell ao sair
        }
      }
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
