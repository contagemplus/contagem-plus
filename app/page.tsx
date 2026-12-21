"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { getHomePathForUser } from '@/lib/services/account-permissions';
import {
  DEFAULT_LOADING_DELAY_MS,
  MatrixLoader,
  ShimmerText,
  useDelayedVisibility,
} from '@/components/design-system/skeletons';

export default function Home() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [timeoutReached, setTimeoutReached] = useState(false);
  const showLoader = useDelayedVisibility(true, DEFAULT_LOADING_DELAY_MS);

  useEffect(() => {
    if (isLoading) return;
    
    if (!user) {
      router.replace('/login');
      const timer = setTimeout(() => {
        setTimeoutReached(true);
        if (typeof window !== 'undefined') {
          window.location.replace('/login');
        }
      }, 2500);
      return () => clearTimeout(timer);
    } else {
      router.replace(getHomePathForUser(user));
    }
  }, [user, isLoading, router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 text-center">
      {showLoader && (
        <div role="status" aria-live="polite" className="t-skeleton-fade-in flex flex-col items-center gap-3 mb-2">
          <MatrixLoader variant="scan" size="md" className="text-primary" label="Carregando Contagem+" />
          <ShimmerText className="text-sm font-medium">
            Carregando Contagem+...
          </ShimmerText>
        </div>
      )}
      {timeoutReached && (
        <div className="space-y-2 t-route-enter max-w-xs mt-2">
          <p className="text-sm text-on-surface-variant">Redirecionando...</p>
          <a
            href="/login"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-on-primary hover:opacity-95 transition-opacity"
          >
            Ir para o Login
          </a>
        </div>
      )}
    </div>
  );
}
