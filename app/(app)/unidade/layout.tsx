'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { canEnterArea, homeForRole } from '@/components/layout/navigation-items';

export default function UnitLayout({ children }: { children: React.ReactNode }) {
  const { user, login, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const role = user?.role;

  useEffect(() => {
    // Se o link vier com autorização retroativa da estaca para uma unidade específica
    const isRetroactive = searchParams?.get('retroativo') === 'true';
    const queryUnitId = searchParams?.get('unitId');

    if (!isLoading && isRetroactive && queryUnitId && user?.unitId !== queryUnitId) {
      const logged = login(queryUnitId);
      if (logged) return;
    }

    if (!isLoading && role && !canEnterArea(role, 'unidade')) {
      router.replace(homeForRole(role));
    }
  }, [isLoading, role, router, searchParams, user?.unitId, login]);

  if (isLoading || !user || !canEnterArea(role, 'unidade')) return null;
  return children;
}
