"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, EmptyState, MaterialSymbol, PrimaryButton } from "@/components/design-system";
import { useSafeAuth } from "@/components/auth-provider";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { listManagedUnits } from "@/lib/services/stake-management";
import { canAccessStakeModuleCard } from "@/lib/services/account-permissions";
import { CONTAGEM_STAKE_ID } from "@/lib/services/stakes";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { CriticalAreaDialog } from "@/components/stake/management/critical-area-dialog";
import { CONFIRMED_UNITS_SESSION_KEY, writeSessionFlag } from "@/lib/storage/keys";

function useSafeRouter() {
  try {
    return useRouter();
  } catch {
    return { push: () => { } };
  }
}

export default function GestaoClient() {
  const { user } = useSafeAuth();
  const router = useSafeRouter();
  const { stake } = useStakeScope();
  const stakeId = stake?.id || CONTAGEM_STAKE_ID;

  const [showCriticalWarning, setShowCriticalWarning] = useState(false);

  const dbTick = useDbSubscribe();

  const canSeeCard = (cardId: string) =>
    !user || canAccessStakeModuleCard(user, "gestao", cardId, stakeId);

  const hasAnyVisibleCard =
    canSeeCard("frequencia_retroativa") ||
    canSeeCard("gerenciamento_contas") ||
    canSeeCard("unidades_estaca") ||
    canSeeCard("grupos_vinculados") ||
    canSeeCard("base_dados_backup");

  const stakeUnits = useMemo(() => {
    void dbTick;
    return listManagedUnits(stakeId);
  }, [stakeId, dbTick]);

  const activeCount = stakeUnits.filter((u) => u.unit.active !== false).length;
  const inactiveCount = stakeUnits.filter((u) => u.unit.active === false).length;

  const handleOpenUnidades = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowCriticalWarning(true);
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto pb-10">
      {/* Cabeçalho */}
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface" id="title-gestao">
          Gestão
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant font-medium">
          Painel de gerenciamento e suporte
        </p>
        <span className="sr-only">Estaca Contagem</span>
      </header>

      {/* Lista de Módulos em Cards */}
      {!hasAnyVisibleCard ? (
        <EmptyState
          icon="lock"
          title="Acesso restrito"
          description="Você não possui cards liberados no módulo Gestão."
          action={
            <Link href="/estaca/inicio" className="no-underline">
              <PrimaryButton iconLeft="home">Voltar ao Início</PrimaryButton>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {/* 1. Frequência Retroativa */}
          {canSeeCard("frequencia_retroativa") && (
            <Link
              href="/estaca/gestao/frequencia-retroativa"
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
              id="card-frequencia-retroativa"
            >
              <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="history_edu" size={26} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-semibold text-on-surface leading-snug">
                      Frequência Retroativa
                    </h2>
                    <p className="text-sm sm:text-base text-on-surface-variant mt-1 leading-relaxed">
                      Gerar link para liberação de frequência fora de domingo
                    </p>
                  </div>
                  <MaterialSymbol name="chevron_right" size={22} className="text-on-surface-variant shrink-0" />
                </div>
              </Card>
            </Link>
          )}

          {/* 2. Gerenciamento de Contas */}
          {canSeeCard("gerenciamento_contas") && (
            <Link
              href="/estaca/gestao/contas"
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
              id="card-gerenciamento-contas"
            >
              <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="manage_accounts" size={26} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-semibold text-on-surface leading-snug">
                      Gerenciamento de Contas
                    </h2>
                    <p className="text-sm sm:text-base text-on-surface-variant mt-1 leading-relaxed">
                      Criar e administrar contas de acesso e convites de liderança
                    </p>
                  </div>
                  <MaterialSymbol name="chevron_right" size={22} className="text-on-surface-variant shrink-0" />
                </div>
              </Card>
            </Link>
          )}

          {/* 3. Unidades da Estaca */}
          {canSeeCard("unidades_estaca") && (
            <Link
              href="/estaca/gestao/unidades"
              onClick={handleOpenUnidades}
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
              id="card-unidades-estaca"
            >
              <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="domain" size={26} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-semibold text-on-surface leading-snug">
                      Unidades da Estaca
                    </h2>
                    <p className="text-sm sm:text-base text-on-surface-variant mt-1 leading-relaxed">
                      Gerenciar Alas e Ramos da estaca ({activeCount} Ativas · {inactiveCount} Inativas)
                    </p>
                  </div>
                  <MaterialSymbol name="chevron_right" size={22} className="text-on-surface-variant shrink-0" />
                </div>
              </Card>
            </Link>
          )}

          {/* 3. Grupos Vinculados */}
          {canSeeCard("grupos_vinculados") && (
            <Link
              href="/estaca/gestao/unidades"
              onClick={handleOpenUnidades}
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
              id="card-grupos-vinculados"
            >
              <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="groups" size={26} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-semibold text-on-surface leading-snug">
                      Grupos Vinculados
                    </h2>
                    <p className="text-sm sm:text-base text-on-surface-variant mt-1 leading-relaxed">
                      Supervisão e acompanhamento das congregações dependentes
                    </p>
                  </div>
                  <MaterialSymbol name="chevron_right" size={22} className="text-on-surface-variant shrink-0" />
                </div>
              </Card>
            </Link>
          )}

          {/* 4. Base de Dados & Backup */}
          {canSeeCard("base_dados_backup") && (
            <Link
              href="/estaca/gestao/base-dados"
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
              id="card-base-dados"
            >
              <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="database" size={26} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-semibold text-on-surface leading-snug">
                      Base de Dados & Backup
                    </h2>
                    <p className="text-sm sm:text-base text-on-surface-variant mt-1 leading-relaxed">
                      Configurações de indicadores, parâmetros e segurança dos dados do sistema
                    </p>
                  </div>
                  <MaterialSymbol name="chevron_right" size={22} className="text-on-surface-variant shrink-0" />
                </div>
              </Card>
            </Link>
          )}
        </div>
      )}

      {/* Aviso de Área Crítica com Caixa de Seleção */}
      <CriticalAreaDialog
        isOpen={showCriticalWarning}
        onCancel={() => setShowCriticalWarning(false)}
        onConfirm={() => {
          setShowCriticalWarning(false);
          writeSessionFlag(CONFIRMED_UNITS_SESSION_KEY, true);
          router.push("/estaca/gestao/unidades");
        }}
      />
    </div>
  );
}
