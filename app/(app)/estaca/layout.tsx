'use client';
import React from 'react';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import { canEnterArea, homeForRole } from '@/components/layout/navigation-items';
import { resolveStakeScope } from '@/lib/services/stake-scope';
import { Card } from '@/components/design-system';

export default function StakeLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const role = user?.role;

  useEffect(() => {
    if (!isLoading && role && !canEnterArea(role, 'estaca')) {
      router.replace(homeForRole(role));
    }
  }, [isLoading, role, router]);

  if (isLoading || !user || !canEnterArea(role, 'estaca')) return null;
  const scope = resolveStakeScope(user);
  if (!scope) {
    return (
      <Card className="p-6 text-on-surface">
        <h1 className="text-xl font-semibold">Estaca indisponível</h1>
        <p className="mt-2 text-on-surface-variant">Não foi possível identificar a estaca vinculada a este usuário.</p>
      </Card>
    );
  }

  return <StakeScopeProvider scope={scope}>{children}</StakeScopeProvider>;
}
