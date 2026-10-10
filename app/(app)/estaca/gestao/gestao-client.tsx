"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Card, MaterialSymbol } from "@/components/design-system";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { listManagedUnits } from "@/lib/services/stake-management";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { CriticalAreaDialog } from "@/components/stake/management/critical-area-dialog";

export default function GestaoClient() {
  const { stake } = useStakeScope();
  const stakeId = stake?.id || "s1";

  const [showCriticalWarning, setShowCriticalWarning] = useState(false);

  const dbTick = useDbSubscribe();

  const stakeUnits = useMemo(() => {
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
      <div className="space-y-3">
        {/* 1. Frequência Retroativa */}
        <Link
          href="/estaca/gestao/frequencia-retroativa"
          className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
          id="card-frequencia-retroativa"
        >
          <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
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

        {/* 2. Gerenciamento de Contas */}
        <Link
          href="/estaca/gestao/contas"
          className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
          id="card-gerenciamento-contas"
        >
          <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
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

        {/* 3. Unidades da Estaca */}
        <Link
          href="/estaca/gestao/unidades"
          onClick={handleOpenUnidades}
          className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
          id="card-unidades-estaca"
        >
          <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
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

        {/* 3. Grupos Vinculados */}
        <Link
          href="/estaca/gestao/unidades"
          onClick={handleOpenUnidades}
          className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
          id="card-grupos-vinculados"
        >
          <Card className="p-4 sm:p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-colors rounded-2xl">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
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

        {/* 4. Usuários & Acessos */}
        <div className="block rounded-2xl" id="card-usuarios-acessos">
          <Card className="p-4 sm:p-5 border border-outline-variant/30 rounded-2xl opacity-75">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
                <MaterialSymbol name="admin_panel_settings" size={26} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg font-semibold text-on-surface leading-snug">
                  Usuários & Acessos
                </h2>
                <p className="text-sm sm:text-base text-on-surface-variant mt-1 leading-relaxed">
                  Controle de permissões e credenciais de liderança
                </p>
              </div>
              <MaterialSymbol name="lock" size={20} className="text-on-surface-variant/60 shrink-0" />
            </div>
          </Card>
        </div>

        {/* 5. Base de Dados & Backup */}
        <div className="block rounded-2xl" id="card-base-dados">
          <Card className="p-4 sm:p-5 border border-outline-variant/30 rounded-2xl opacity-75">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
                <MaterialSymbol name="database" size={26} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg font-semibold text-on-surface leading-snug">
                  Base de Dados & Backup
                </h2>
                <p className="text-sm sm:text-base text-on-surface-variant mt-1 leading-relaxed">
                  Exportação e segurança dos dados do sistema
                </p>
              </div>
              <MaterialSymbol name="sync" size={20} className="text-on-surface-variant/60 shrink-0" />
            </div>
          </Card>
        </div>
      </div>

      {/* Aviso de Área Crítica com Caixa de Seleção */}
      <CriticalAreaDialog
        isOpen={showCriticalWarning}
        onCancel={() => setShowCriticalWarning(false)}
        onConfirm={() => {
          setShowCriticalWarning(false);
          try {
            sessionStorage.setItem("contagem_unidades_confirmed", "true");
          } catch {}
          if (typeof window !== "undefined") {
            window.location.href = "/estaca/gestao/unidades";
          }
        }}
      />
    </div>
  );
}
