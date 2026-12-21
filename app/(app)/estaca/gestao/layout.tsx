'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { EmptyState, PrimaryButton } from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { canAccessGestaoModule } from '@/lib/services/account-permissions';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';

export default function EstacaGestaoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useSafeAuth();
  const { stake } = useStakeScope();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  void dbTick;
  const stakeId = stake?.id || CONTAGEM_STAKE_ID;

  if (mounted && user && !canAccessGestaoModule(user, stakeId)) {
    return (
      <div className="flex flex-col pb-8 gap-4 w-full max-w-3xl mx-auto pt-4">
        <EmptyState
          icon="lock"
          title="Acesso restrito"
          description="Seu perfil não possui permissão para visualizar ou editar o módulo Gestão."
          action={
            <Link href="/estaca/inicio" className="no-underline">
              <PrimaryButton iconLeft="home">Voltar ao Início</PrimaryButton>
            </Link>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
}
