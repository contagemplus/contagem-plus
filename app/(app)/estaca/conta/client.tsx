"use client";
import { MaterialSymbol, Card, SecondaryButton } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';

import { useEffect, useState } from 'react';

export default function EstacaContaClient() {
  const { user, logout } = useAuth();
  const { stake, units } = useStakeScope();
  
  if (!user || user.role !== 'estaca') return null;

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Minha Conta</h1>
        <p className="text-on-surface-variant text-sm">Gerencie seu acesso à estaca</p>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-surface-border">
          <div className="w-16 h-16 bg-primary-container rounded-full flex items-center justify-center text-on-primary-container shrink-0">
            <MaterialSymbol name="person" size={32} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-on-surface">{user.username}</h2>
            <div className="flex items-center gap-1.5 text-sm font-medium text-on-primary-container mt-1 bg-primary-container w-fit px-3 py-1 rounded-full border border-primary/20">
              <MaterialSymbol name="shield" size={14} />
              Usuário da Estaca
            </div>
          </div>
        </div>

        <div className="space-y-4 mb-8">
          <div>
            <div className="text-sm font-bold text-on-surface-variant uppercase tracking-wider mb-1">ID do Usuário</div>
            <div className="text-on-surface font-medium">{user.id}</div>
          </div>
          <div>
            <div className="text-sm font-bold text-on-surface-variant uppercase tracking-wider mb-1">Unidades Vinculadas</div>
            <div className="text-on-surface font-medium">{units.length} unidades de {stake.name}</div>
          </div>
        </div>

        <SecondaryButton 
          className="w-full text-error border-error-container hover:bg-error-container/20 gap-2 flex items-center justify-center"
          onClick={logout}
        >
          <MaterialSymbol name="logout" size={18} />
          Sair da Conta
        </SecondaryButton>
      </Card>
    </div>
  );
}
