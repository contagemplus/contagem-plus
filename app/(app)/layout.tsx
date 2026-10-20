"use client";
import { useAuth } from '@/components/auth-provider';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BottomNav } from '@/components/layout/bottom-nav';
import { TopBar } from '@/components/layout/top-bar';
import { LayoutProvider } from '@/components/layout/layout-context';
import { cn } from '@/lib/utils';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [redirectTimeoutReached, setRedirectTimeoutReached] = useState(false);

  const isStake = pathname?.startsWith('/estaca');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (isStake) {
        document.documentElement.setAttribute('data-theme', 'estaca');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }
    }
  }, [isStake]);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
      const timer = setTimeout(() => {
        setRedirectTimeoutReached(true);
        if (typeof window !== 'undefined') {
          window.location.replace('/login');
        }
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 text-center">
        <div className="w-9 h-9 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4" />
        {!isLoading && !user && (
          <div className="space-y-2 max-w-sm animate-fadeIn">
            <p className="text-sm font-medium text-on-surface">Sessão não identificada ou expirada</p>
            <p className="text-xs text-on-surface-variant">Redirecionando para a tela de autenticação...</p>
            {redirectTimeoutReached && (
              <div className="pt-2">
                <a
                  href="/login"
                  className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-on-primary hover:opacity-95 transition-opacity"
                >
                  Ir para o Login
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <LayoutProvider>
      <div 
        data-theme={isStake ? 'estaca' : 'unidade'}
        className={cn(
          "h-[100dvh] bg-background flex flex-col overflow-hidden",
          isStake && "theme-estaca"
        )}
      >
        <TopBar />
        <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain relative">
          <main className="w-full max-w-5xl mx-auto p-4 md:p-6 pb-28 md:pb-8 min-w-0">
            {children}
          </main>
        </div>
        <BottomNav />
      </div>
    </LayoutProvider>
  );
}
