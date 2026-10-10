'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, MaterialSymbol } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  getStakeHomeSummary,
  type StakeHomeSummary,
} from '@/lib/services/stake-home';

export default function StakeHome() {
  const { stake, units: scopeUnits } = useStakeScope();
  const [summary, setSummary] = useState<StakeHomeSummary | null>(() => {
    if (stake?.id) {
      try {
        return getStakeHomeSummary(stake.id, { units: scopeUnits });
      } catch {
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    if (stake?.id) {
      const data = getStakeHomeSummary(stake.id, { units: scopeUnits });
      setSummary(data);
    }
  }, [stake?.id, scopeUnits]);

  if (!summary) {
    return (
      <div className="space-y-6 animate-pulse" id="stake-home-loading">
        <div className="space-y-2">
          <div className="h-4 w-32 bg-surface-container-high rounded" />
          <div className="h-8 w-64 bg-surface-container-high rounded" />
          <div className="h-4 w-48 bg-surface-container-high rounded" />
        </div>
        <div className="h-32 bg-surface-container-high rounded-2xl" />
        <div className="h-64 bg-surface-container-high rounded-2xl" />
      </div>
    );
  }

  const { participation } = summary;

  return (
    <div className="space-y-6 sm:space-y-8" id="stake-home-container">
      {/* 1. Cabeçalho Institucional */}
      <header className="space-y-2" id="stake-home-header">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-management/10 text-management border border-management/20 w-fit">
          <MaterialSymbol name="domain" size={16} />
          <span>Estaca Contagem</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-management tracking-tight">
          {stake.name || 'Estaca Contagem'}
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant max-w-2xl leading-relaxed">
          Acompanhamento das unidades e apoio aos líderes
        </p>
      </header>

      {/* 2. Resumo da Participação: Participação da Estaca */}
      <Card
        id="card-participacao-estaca"
        className="p-5 sm:p-6 border border-outline-variant/30 bg-surface-container-lowest"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-management/10 text-management flex items-center justify-center shrink-0">
                <MaterialSymbol name="groups" size={20} />
              </div>
              <h2 className="text-lg font-bold text-on-surface">
                Participação da Estaca
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Último domingo ({participation.targetSundayDisplay})
            </p>
          </div>

          <div className="shrink-0 flex items-center">
            {participation.trend === 'up' && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <MaterialSymbol name="trending_up" size={16} />
                <span>Comparação com domingo anterior: {participation.differenceText}</span>
              </span>
            )}
            {participation.trend === 'down' && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                <MaterialSymbol name="trending_down" size={16} />
                <span>Comparação com domingo anterior: {participation.differenceText}</span>
              </span>
            )}
            {participation.trend === 'neutral' && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-surface-container-low text-on-surface-variant border border-outline-variant/30">
                <MaterialSymbol name="trending_flat" size={16} />
                <span>Comparação com domingo anterior: {participation.differenceText}</span>
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-outline-variant/20 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
          <div>
            <span className="text-xs uppercase tracking-wider font-semibold text-on-surface-variant block">
              Participação no domingo
            </span>
            <span className="text-3xl sm:text-4xl font-extrabold text-management tracking-tight">
              {participation.currentTotal.toLocaleString('pt-BR')}
            </span>
          </div>

          <div className="text-xs sm:text-sm text-on-surface-variant/90 self-end sm:pb-1">
            <span>
              Domingo anterior ({participation.previousSundayDisplay}):{' '}
              <strong className="font-semibold text-on-surface">
                {participation.previousTotal.toLocaleString('pt-BR')}
              </strong>
            </span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-outline-variant/15 flex items-center gap-2 text-xs text-on-surface-variant/80">
          <MaterialSymbol name="info" size={16} className="text-management/70 shrink-0" />
          <span>
            Informações para apoiar os líderes das unidades, sem ranking ou comparação entre alas e ramos.
          </span>
        </div>
      </Card>

      {/* 3. Card Principal: Frequência das Unidades */}
      <Card
        id="card-frequencia-unidades"
        className="p-5 sm:p-6 border border-outline-variant/30 bg-surface-container-lowest"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-management/10 text-management flex items-center justify-center shrink-0">
                <MaterialSymbol name="event_available" size={20} />
              </div>
              <h2 className="text-lg font-bold text-on-surface">
                Frequência das unidades
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              Acompanhe quais unidades já lançaram a frequência do último domingo ({summary.targetSundayDisplay})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-management bg-management/10 px-3 py-1 rounded-full border border-management/20">
              {summary.launchedUnitsCount} de {summary.totalUnitsCount} unidades concluídas
            </span>
          </div>
        </div>

        {summary.units.length > 0 ? (
          <div className="divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/30 overflow-hidden bg-surface">
            {summary.units.map(unit => {
              const isLancado = unit.status === 'lancado';
              return (
                <Link
                  key={unit.unitId}
                  href={`/estaca/inicio/unidades/${unit.unitId}`}
                  id={`unit-status-${unit.unitId}`}
                  className="flex items-center justify-between p-3.5 sm:px-4 hover:bg-surface-container-low transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-surface-container text-management flex items-center justify-center shrink-0 group-hover:bg-management/10 transition-colors">
                      <MaterialSymbol name="apartment" size={20} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm sm:text-base text-on-surface truncate group-hover:text-management transition-colors">
                        {unit.unitName}
                      </p>
                      {!unit.hasSacrament && (
                        <p className="text-[11px] text-on-surface-variant">
                          Sem reunião sacramental no domingo
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-2">
                    {isLancado ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <MaterialSymbol name="check_circle" size={16} />
                        <span>Lançado</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        <MaterialSymbol name="schedule" size={16} />
                        <span>Pendente</span>
                      </span>
                    )}
                    <div className="text-on-surface-variant/40 group-hover:text-management transition-colors">
                      <MaterialSymbol name="chevron_right" size={20} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="p-6 text-center text-sm text-on-surface-variant rounded-xl bg-surface-container-low">
            Nenhuma unidade vinculada a esta estaca.
          </div>
        )}
      </Card>


      {/* 4. Informações importantes */}
      <section className="space-y-4" id="section-informacoes-importantes">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-on-surface">
            Informações importantes
          </h3>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Informações importantes para auxiliar a liderança da Estaca.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <Card className="p-4 sm:p-5 border border-outline-variant/30 bg-surface-container-lowest">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-management/10 text-management flex items-center justify-center shrink-0">
                <MaterialSymbol name="notifications" size={22} />
              </div>
              <div>
                <h4 className="font-semibold text-on-surface text-sm sm:text-base">
                  Informações recentes
                </h4>
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  Atualizações e informações importantes serão apresentadas neste espaço.
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5 border border-outline-variant/30 bg-surface-container-lowest">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-management/10 text-management flex items-center justify-center shrink-0">
                <MaterialSymbol name="event" size={22} />
              </div>
              <div>
                <h4 className="font-semibold text-on-surface text-sm sm:text-base">
                  Próximas reuniões e eventos
                </h4>
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  Reuniões e eventos importantes da Estaca serão apresentados neste espaço.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* 4. Acesso às áreas da Estaca */}
      <section className="space-y-4" id="section-acesso-rapido-estaca">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-on-surface">
            Acesso rápido
          </h3>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Acesse rapidamente as áreas da Estaca.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          {summary.futureModules.map(module => (
            <Link
              key={module.id}
              href={module.href || '#'}
              id={`quick-access-${module.id}`}
              className={module.href ? 'block' : 'block pointer-events-none'}
            >
            <Card
              id={`future-module-${module.id}`}
              className="p-4 sm:p-5 border border-outline-variant/30 bg-surface-container-lowest transition-all hover:bg-surface-container-low"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-management/10 text-management flex items-center justify-center shrink-0">
                    <MaterialSymbol name={module.icon} size={22} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-semibold text-on-surface text-sm sm:text-base">
                      {module.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                      {module.description}
                    </p>
                  </div>
                </div>


              </div>
            </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

