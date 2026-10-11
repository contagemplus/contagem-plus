"use client";
import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@/lib/types';
import { db } from '@/lib/storage';

interface AuthContextType {
  user: User | null;
  login: (username: string) => boolean;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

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
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_user');
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    return { user: null, login: () => false, logout: () => {}, isLoading: false };
  }
  return context;
}
