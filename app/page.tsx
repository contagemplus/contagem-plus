"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';

export default function Home() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [timeoutReached, setTimeoutReached] = useState(false);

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
    } else if (user.role === 'unidade') {
      router.replace('/unidade/dashboard');
    } else if (user.role === 'estaca') {
      router.replace('/estaca/inicio');
    }
  }, [user, isLoading, router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 text-center">
      <div className="w-9 h-9 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4" />
      {timeoutReached && (
        <div className="space-y-2 animate-fadeIn max-w-xs">
          <p className="text-sm text-on-surface-variant">Redirecionando...</p>
          <a
            href="/login"
            className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-on-primary hover:opacity-95 transition-opacity"
          >
            Ir para o Login
          </a>
        </div>
      )}
    </div>
  );
}
