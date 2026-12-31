"use client";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { User } from '@/lib/types';
import { db } from '@/lib/storage';
import {
  resolveEffectiveSupabaseUser,
  setMemoryStakeUser,
} from '@/lib/services/access-switching';
import { evaluateSafeLogoutCleanup } from '@/lib/sync/outbox-store';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import {
  hydrateLocalStoreFromSupabase,
  resetSupabaseHydrationCache,
} from '@/lib/supabase/client-hydrator';
import {
  getRemoteMutationQueueSummary,
  initSupabaseRemoteSyncBridge,
  stopSupabaseRemoteSyncBridge,
} from '@/lib/supabase/remote-sync-bridge';
import {
  SacramentalMinutesService,
  WelcomeMemberTemplatesService,
} from '@/lib/services/sacramental-minutes';
import { getSyncSummary } from '@/lib/sync/outbox-store';

const PUBLIC_ROUTE_PREFIXES = [
  '/auth',
  '/login',
  '/esqueci-senha',
  '/confirmar-presenca',
  '/convite',
  '/redefinir-senha',
];

export function isPublicAuthOrFormRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const clean = pathname.split('?')[0] || '';
  return PUBLIC_ROUTE_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

interface AuthContextType {
  user: User | null;
  login: (username: string) => boolean;
  logout: () => void;
  setSessionUser?: (sessionUser: User | null) => void;
  isLoading: boolean;
  sessionError?: string | null;
  retrySession?: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_CHECK_TIMEOUT_MS = 8000;
const CF_SESSION_SYNCED_KEY = 'contagem_cf_session_synced_user';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionAttempt, setSessionAttempt] = useState(0);
  const conferenceSessionSyncedRef = useRef<string | null>(null);

  const clearConferenceSessionSyncFlag = useCallback(() => {
    conferenceSessionSyncedRef.current = null;
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(CF_SESSION_SYNCED_KEY);
      }
    } catch {
      // Ignora erro de sessionStorage em ambientes restritos
    }
  }, []);

  const syncConferenceSessionOnce = useCallback((candidate: User) => {
    if (candidate.role !== 'estaca') return;
    if (conferenceSessionSyncedRef.current === candidate.id) return;
    try {
      if (
        typeof window !== 'undefined' &&
        sessionStorage.getItem(CF_SESSION_SYNCED_KEY) === candidate.id
      ) {
        conferenceSessionSyncedRef.current = candidate.id;
        return;
      }
    } catch {
      // Prossegue com memoização apenas em memória se sessionStorage estiver indisponível
    }
    conferenceSessionSyncedRef.current = candidate.id;
    void import('@/lib/services/conference-confirmation-forms')
      .then((m) => m.ensureConferenceAdminSession(candidate))
      .then((ok) => {
        if (ok) {
          try {
            if (typeof window !== 'undefined') {
              sessionStorage.setItem(CF_SESSION_SYNCED_KEY, candidate.id);
            }
          } catch {
            // Ignora falha de escrita em sessionStorage
          }
        } else {
          conferenceSessionSyncedRef.current = null;
        }
      })
      .catch(() => {
        conferenceSessionSyncedRef.current = null;
      });
  }, []);

  const retrySession = useCallback(() => {
    resetSupabaseHydrationCache();
    setSessionError(null);
    setIsLoading(true);
    setSessionAttempt((prev) => prev + 1);
  }, []);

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
    const isPublicRoute = isPublicAuthOrFormRoute(pathname);

    const loadSession = async () => {
      try {
        if (isSupabaseBackendEnabled()) {
          // Evita chamada /api/auth/me (e 401 desnecessário) em rotas públicas de login/formulário
          if (isPublicRoute && !user) {
            if (!cancelled) {
              setSessionError(null);
            }
            return;
          }

          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            if (!cancelled) {
              setSessionError('Sem conexão com a internet para validar sua sessão.');
            }
            return;
          }

          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), AUTH_CHECK_TIMEOUT_MS);
          let res: Response;
          try {
            res = await fetch('/api/auth/me', {
              cache: 'no-store',
              signal: controller.signal,
            });
          } finally {
            window.clearTimeout(timer);
          }

          if (res.ok) {
            const data = (await res.json()) as {
              session?: {
                userId: string;
                username: string;
                email?: string | null;
                role: 'estaca' | 'unidade';
                stakeId: string;
                unitId: string | null;
                accessMode?: 'geral' | 'restrito';
                unitAccessScope?: 'full' | 'missionary_coordination' | null;
                unitFullAccess?: boolean;
                delegatedUnitIds?: string[];
                callingTitle?: string | null;
                memberName?: string | null;
              };
            };
            if (!cancelled && data.session) {
              const hydration = await hydrateLocalStoreFromSupabase(
                {
                  userId: data.session.userId,
                  username: data.session.username,
                  email: data.session.email,
                  role: data.session.role,
                  stakeId: data.session.stakeId,
                  unitId: data.session.unitId,
                  accessMode: data.session.accessMode,
                  unitAccessScope: data.session.unitAccessScope,
                  unitFullAccess: data.session.unitFullAccess,
                  delegatedUnitIds: data.session.delegatedUnitIds,
                  callingTitle: data.session.callingTitle,
                  memberName: data.session.memberName,
                },
                { force: sessionAttempt > 0 }
              );
              if (cancelled) return;
              if (!hydration.ok) {
                setSessionError(
                  hydration.error || 'Não foi possível carregar os dados da estaca.'
                );
                return;
              }

              const storedStakeRaw =
                localStorage.getItem('contagem_stake_user') ||
                sessionStorage.getItem('contagem_stake_user');
              const storedAuthRaw =
                localStorage.getItem('auth_user') ||
                sessionStorage.getItem('auth_user');
              const { effectiveUser, visitingStakeUser } = resolveEffectiveSupabaseUser(
                data.session,
                {
                  storedStakeRaw,
                  storedAuthRaw,
                  availableUnits: db.getUnitsByStake(data.session.stakeId),
                }
              );
              if (visitingStakeUser) {
                setMemoryStakeUser(visitingStakeUser);
              } else {
                setMemoryStakeUser(null);
                if (data.session.role === 'estaca') {
                  localStorage.removeItem('contagem_stake_user');
                  sessionStorage.removeItem('contagem_stake_user');
                }
              }

              setSessionError(null);
              initSupabaseRemoteSyncBridge({
                userId: data.session.userId,
                stakeId: data.session.stakeId,
              });
              setUser(effectiveUser);
              syncConferenceSessionOnce(effectiveUser);
              return;
            }
          }

          if (res.status === 401 || res.status === 403) {
            if (!cancelled) {
              clearConferenceSessionSyncFlag();
              setSessionError(null);
              localStorage.removeItem('auth_user');
              sessionStorage.removeItem('auth_user');
              setUser(null);
            }
            return;
          }

          if (!cancelled) {
            setSessionError('Não foi possível validar sua sessão agora. Verifique sua conexão e tente novamente.');
          }
          return;
        }

        const storedUser = localStorage.getItem('auth_user') || sessionStorage.getItem('auth_user');
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          const account = parsed?.username ? db.getUserAccountByUsername(parsed.username) : undefined;
          if (account && account.status === 'inactive') {
            clearConferenceSessionSyncFlag();
            localStorage.removeItem('auth_user');
            sessionStorage.removeItem('auth_user');
            if (!cancelled) setUser(null);
          } else {
            if (!cancelled) setUser(parsed);
            if (parsed?.role === 'estaca') {
              syncConferenceSessionOnce(parsed);
            }
          }
        }
      } catch (e) {
        if (isSupabaseBackendEnabled()) {
          const isTransient =
            e instanceof TypeError ||
            (e instanceof DOMException && e.name === 'AbortError') ||
            (e instanceof Error && e.name === 'AbortError');
          if (isTransient) {
            if (!cancelled) {
              setSessionError('Tempo esgotado ou falha de rede ao validar sua sessão.');
            }
            return;
          }
        }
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
    // Revalida quando o usuário solicita retry manual ou sai de rota pública para protegida sem sessão
  }, [sessionAttempt, pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Atualiza dados remotos ao retornar o app ao primeiro plano (se sem pendências locais)
  useEffect(() => {
    if (!isSupabaseBackendEnabled() || !user?.id || !user?.stakeId) return;
    let lastRefreshAt = Date.now();
    const COOLDOWN_MS = 30_000;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (Date.now() - lastRefreshAt < COOLDOWN_MS) return;

      const outboxSummary = getSyncSummary(user.id);
      const remoteSummary = getRemoteMutationQueueSummary(user.id);
      if (outboxSummary.pendingCount > 0 || remoteSummary.total > 0) return;

      lastRefreshAt = Date.now();
      void hydrateLocalStoreFromSupabase(
        {
          userId: user.id,
          username: user.username,
          role: user.role,
          stakeId: user.stakeId!,
          unitId: user.unitId ?? null,
        },
        { force: true }
      );
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user?.id, user?.stakeId, user?.username, user?.role, user?.unitId]);

  const login = (username: string) => {
    try {
      const foundUser = db.getUser(username);
      if (foundUser) {
        setUser(foundUser);
        if (typeof window !== 'undefined') {
          localStorage.setItem('auth_user', JSON.stringify(foundUser));
        }
        if (foundUser.role === 'estaca') {
          syncConferenceSessionOnce(foundUser);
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
    const currentRole = user?.role;
    let preservedPendingCount = 0;
    if (typeof window !== 'undefined' && currentUserId) {
      try {
        const cleanup = evaluateSafeLogoutCleanup(currentUserId);
        const remoteSummary = getRemoteMutationQueueSummary(currentUserId);
        preservedPendingCount = cleanup.preservedPendingCount + remoteSummary.total;
      } catch {
        // Nunca bloquear logout em caso de erro de leitura do storage
      }
    }

    clearConferenceSessionSyncFlag();
    stopSupabaseRemoteSyncBridge();
    resetSupabaseHydrationCache();
    setUser(null);
    setMemoryStakeUser(null);
    if (isSupabaseBackendEnabled()) {
      db.clearRemoteSnapshot();
      SacramentalMinutesService.clearRemoteMinutes();
      WelcomeMemberTemplatesService.clearRemoteTemplates();
    }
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
      const finalizeRemoteLogout = () => {
        void fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        void fetch('/api/conference-forms/session', { method: 'DELETE' }).catch(() => {});
      };
      if (currentUserId && (currentRole === 'unidade' || currentRole === 'estaca')) {
        void import('@/lib/services/pwa-notifications')
          .then((m) =>
            m.syncPushSubscription({
              scope: currentRole,
              userId: currentUserId,
              enabled: false,
            })
          )
          .catch(() => {})
          .finally(finalizeRemoteLogout);
      } else {
        finalizeRemoteLogout();
      }
    }
  };

  const setSessionUser = (sessionUser: User | null) => {
    setUser(sessionUser);
    if (typeof window !== 'undefined') {
      if (sessionUser) {
        localStorage.setItem('auth_user', JSON.stringify(sessionUser));
        if (sessionUser.role === 'estaca') {
          syncConferenceSessionOnce(sessionUser);
        }
      } else {
        clearConferenceSessionSyncFlag();
        localStorage.removeItem('auth_user');
        sessionStorage.removeItem('auth_user');
        void fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        void fetch('/api/conference-forms/session', { method: 'DELETE' }).catch(() => {});
      }
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, setSessionUser, isLoading, sessionError, retrySession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    return {
      user: null,
      login: () => false,
      logout: () => {},
      setSessionUser: () => {},
      isLoading: false,
      sessionError: null,
      retrySession: () => {},
    };
  }
  return context;
}

export function useSafeAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    return {
      user: null,
      login: () => false,
      logout: () => {},
      setSessionUser: () => {},
      isLoading: false,
      sessionError: null,
      retrySession: () => {},
    };
  }
  return context;
}
