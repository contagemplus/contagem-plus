"use client";
import { useAuth } from '@/components/auth-provider';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BottomNav } from '@/components/layout/bottom-nav';
import { TopBar } from '@/components/layout/top-bar';
import { LayoutProvider } from '@/components/layout/layout-context';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <LayoutProvider>
      <div className="h-[100dvh] bg-background flex flex-col overflow-hidden">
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
