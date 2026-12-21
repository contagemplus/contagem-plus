'use client';

import React, { useEffect, useState } from 'react';
import { BackButton, EmptyState } from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { canEditStakeModuleCard } from '@/lib/services/account-permissions';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';

export interface CouncilEditGuardProps {
  module?: 'conselho' | 'gestao';
  cardId: string;
  backHref: string;
  title?: string;
  description?: string;
  children: React.ReactNode;
}

/**
 * Bloqueia acesso direto a rotas de criação/edição quando o usuário logado
 * possui apenas permissão de visualização ou não tem acesso ao card.
 * Mantém renderização normal quando não há usuário no contexto (ex.: testes SSR).
 */
export function CouncilEditGuard({
  module = 'conselho',
  cardId,
  backHref,
  title = 'Edição não permitida',
  description = 'Seu nível de permissão atual permite apenas visualização nesta área.',
  children,
}: CouncilEditGuardProps) {
  const { user } = useSafeAuth();
  const { stake } = useStakeScope();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  void dbTick;
  const stakeId = stake?.id || CONTAGEM_STAKE_ID;

  if (mounted && user && !canEditStakeModuleCard(user, module, cardId, stakeId)) {
    return (
      <div className="flex flex-col pb-8 gap-4 w-full max-w-4xl mx-auto">
        <div className="pt-1">
          <BackButton href={backHref} />
        </div>
        <EmptyState icon="lock" title={title} description={description} />
      </div>
    );
  }

  return <>{children}</>;
}
