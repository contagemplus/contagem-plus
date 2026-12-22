"use client";
import { useAuth } from '@/components/auth-provider';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BottomNav } from '@/components/layout/bottom-nav';
import { getHomePathForUser, isMissionaryCoordinationOnlyUser } from '@/lib/services/account-permissions';
import { TopBar } from '@/components/layout/top-bar';
import { PwaLifecycleBar } from '@/components/layout/PwaLifecycleBar';
import { LayoutProvider } from '@/components/layout/layout-context';
import { RouteTransitionBar } from '@/components/design-system/RouteTransitionBar';
import {
  DEFAULT_LOADING_DELAY_MS,
  MatrixLoader,
  ShimmerText,
  useDelayedVisibility,
} from '@/components/design-system/skeletons';
import { cn } from '@/lib/utils';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, sessionError, retrySession } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [redirectTimeoutReached, setRedirectTimeoutReached] = useState(false);
  const showAuthLoading = useDelayedVisibility(isLoading || (!user && !sessionError), DEFAULT_LOADING_DELAY_MS);

  const isStake = pathname?.startsWith('/estaca');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (isStake) {
        document.documentElement.setAttribute('data-theme', 'estaca');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }
      return () => {
        document.documentElement.removeAttribute('data-theme');
      };
    }
  }, [isStake]);

  useEffect(() => {
    if (!isLoading && user && isStake && user.role !== 'estaca') {
      router.replace(getHomePathForUser(user));
    }
  }, [isLoading, user, isStake, router]);

  useEffect(() => {
    if (!isLoading && !user && !sessionError) {
      router.replace('/login');
      const timer = setTimeout(() => {
        setRedirectTimeoutReached(true);
        if (typeof window !== 'undefined') {
          window.location.replace('/login');
        }
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [user, isLoading, sessionError, router]);

  if (isLoading || !user) {
    if (!isLoading && !user && sessionError) {
      return (
        <div className="min-h-dvh flex flex-col items-center justify-center bg-background p-4 text-center">
          <div
            role="alert"
            className="w-full max-w-sm rounded-2xl bg-surface border border-outline-variant/60 p-6 shadow-card space-y-4"
          >
            <div className="w-12 h-12 rounded-full bg-warning-container text-on-warning-container mx-auto flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">wifi_off</span>
            </div>
            <div className="space-y-1">
              <h1 className="text-base font-semibold text-on-surface">Falha ao validar sessão</h1>
              <p className="text-sm text-on-surface-variant">{sessionError}</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
              <button
                type="button"
                onClick={() => retrySession?.()}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-sm font-semibold rounded-xl bg-primary text-on-primary hover:opacity-95 transition-opacity cursor-pointer"
              >
                Tentar novamente
              </button>
              <a
                href="/login"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-sm font-semibold rounded-xl bg-neutral-container text-on-neutral-container hover:opacity-95 transition-opacity"
              >
                Ir para o Login
              </a>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-background p-4 text-center">
        {showAuthLoading && (
          <div className="t-skeleton-fade-in flex flex-col items-center">
            <div className="flex flex-col items-center gap-3 mb-2">
              <MatrixLoader variant="scan" size="md" className="text-primary" label="Preparando aplicativo" />
              <ShimmerText className="text-sm font-medium">
                {isLoading ? 'Preparando seu painel...' : 'Validando sessão...'}
              </ShimmerText>
            </div>
            {!isLoading && !user && (
              <div className="space-y-2 max-w-sm t-route-enter mt-2">
                <p className="text-sm font-medium text-on-surface">Sessão não identificada ou expirada</p>
                <p className="text-xs text-on-surface-variant">Redirecionando para a tela de autenticação...</p>
                {redirectTimeoutReached && (
                  <div className="pt-2">
                    <a
                      href="/login"
                      className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-on-primary hover:opacity-95 transition-opacity"
                    >
                      Ir para o Login
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <LayoutProvider>
      <RouteTransitionBar />
      <div 
        data-theme={isStake ? 'estaca' : 'unidade'}
        className={cn(
          "h-[100dvh] bg-background flex flex-col overflow-hidden",
          isStake && "theme-estaca"
        )}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:inline-flex focus:items-center focus:min-h-[44px] focus:px-4 focus:rounded-xl focus:bg-primary focus:text-on-primary focus:text-sm focus:font-semibold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-on-primary focus:ring-offset-2 focus:ring-offset-primary"
        >
          Pular para o conteúdo principal
        </a>
        <TopBar />
        <PwaLifecycleBar />
        <div
          data-app-scroll-container="true"
          className="flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain relative scroll-pt-[64px] scroll-pb-[88px]"
        >
          <main
            id="main-content"
            tabIndex={-1}
            className={cn(
              "w-full max-w-5xl mx-auto p-4 md:p-6 md:pb-8 min-w-0 focus:outline-none",
              isMissionaryCoordinationOnlyUser(user, user?.stakeId) ? "pb-8" : "pb-28"
            )}
          >
            {children}
          </main>
        </div>
        <BottomNav />
      </div>
    </LayoutProvider>
  );
}
