'use client';

import React, { useEffect, useState } from 'react';
import { BackButton, EmptyState } from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  canAccessStakeModuleCard,
  canEditStakeModuleCard,
} from '@/lib/services/account-permissions';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';

export interface GestaoModuleGuardProps {
  cardId: string;
  backHref: string;
  requiredLevel?: 'view' | 'edit';
  title?: string;
  description?: string;
  children: React.ReactNode;
}

/**
 * Bloqueia acesso direto a rotas do módulo Gestão quando o usuário logado
 * não possui permissão de visualização ou edição para o card correspondente.
 * Mantém renderização normal quando não há usuário no contexto (ex.: testes SSR).
 */
export function GestaoModuleGuard({
  cardId,
  backHref,
  requiredLevel = 'edit',
  title,
  description,
  children,
}: GestaoModuleGuardProps) {
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  void dbTick;
  const stakeId = user?.stakeId || CONTAGEM_STAKE_ID;

  if (mounted && user) {
    const allowed =
      requiredLevel === 'view'
        ? canAccessStakeModuleCard(user, 'gestao', cardId, stakeId)
        : canEditStakeModuleCard(user, 'gestao', cardId, stakeId);

    if (!allowed) {
      const defaultTitle =
        requiredLevel === 'view' ? 'Acesso restrito' : 'Edição não permitida';
      const defaultDescription =
        requiredLevel === 'view'
          ? 'Você não possui permissão para acessar esta área da Gestão.'
          : 'Seu nível de permissão atual permite apenas visualização nesta área.';

      return (
        <div className="flex flex-col pb-8 gap-4 w-full max-w-5xl mx-auto">
          <div className="pt-1">
            <BackButton href={backHref} />
          </div>
          <EmptyState
            icon="lock"
            title={title ?? defaultTitle}
            description={description ?? defaultDescription}
          />
        </div>
      );
    }
  }

  return <>{children}</>;
}
