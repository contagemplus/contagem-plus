'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ErrorState,
  MaterialSymbol,
  SkeletonPage,
} from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { resolveHomeGreetingHeader } from '@/lib/utils/home-greeting';
import {
  canAccessGestaoModule,
  canEditStakeModuleCard,
} from '@/lib/services/account-permissions';
import {
  getStakeHomeOperationalInsights,
  getStakeHomeSummary,
  getStakeLeadershipBirthdays,
  type StakeHomeOperationalInsights,
  type StakeHomeSummary,
  type StakeLeadershipBirthdayCategory,
  type StakeLeadershipBirthdaysResult,
} from '@/lib/services/stake-home';
import { StakeParticipationHero } from '@/components/stake/home/StakeParticipationHero';
import { StakeUnitsSection } from '@/components/stake/home/StakeUnitsSection';
import { StakeFollowUpSection } from '@/components/stake/home/StakeFollowUpSection';
import { StakeAttentionCard } from '@/components/stake/home/StakeAttentionCard';
import { StakeAgendaCard } from '@/components/stake/home/StakeAgendaCard';
import { StakeBirthdaysSection } from '@/components/stake/home/StakeBirthdaysSection';
import { StakeHomeSheets } from '@/components/stake/home/StakeHomeSheets';
import type { ActiveDetailSheet } from '@/components/stake/home/types';

export default function StakeHome() {
  const { stake, units: scopeUnits } = useStakeScope();
  const { user } = useSafeAuth();
  const dbVersion = useDbSubscribe();
  const [mounted, setMounted] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [activeSheet, setActiveSheet] = useState<ActiveDetailSheet>(null);
  const [unitFilter, setUnitFilter] = useState<'all' | 'pending'>('all');
  const [isBirthdaysSheetOpen, setIsBirthdaysSheetOpen] = useState(false);
  const [birthdayFilter, setBirthdayFilter] = useState<'upcoming' | 'week' | 'month'>('upcoming');
  const [selectedMonthOffset, setSelectedMonthOffset] = useState<number>(0);
  const [birthdayCategoryFilter, setBirthdayCategoryFilter] = useState<
    'all' | StakeLeadershipBirthdayCategory
  >('all');

  useEffect(() => {
    setMounted(true);
  }, []);

  const greetingHeader = useMemo(() => {
    void dbVersion;
    return resolveHomeGreetingHeader({
      user,
      stakeId: stake?.id,
      mounted,
    });
  }, [user, stake?.id, mounted, dbVersion]);

  const { summary, insights, leadershipBirthdays, hasError } = useMemo<{
    summary: StakeHomeSummary | null;
    insights: StakeHomeOperationalInsights | null;
    leadershipBirthdays: StakeLeadershipBirthdaysResult | null;
    hasError: boolean;
  }>(() => {
    void dbVersion;
    void retryCount;
    if (!stake?.id) {
      return {
        summary: null,
        insights: null,
        leadershipBirthdays: null,
        hasError: false,
      };
    }
    try {
      return {
        summary: getStakeHomeSummary(stake.id, { units: scopeUnits }),
        insights: getStakeHomeOperationalInsights(stake.id, { units: scopeUnits }),
        leadershipBirthdays: getStakeLeadershipBirthdays(stake.id, { units: scopeUnits }),
        hasError: false,
      };
    } catch {
      return {
        summary: null,
        insights: null,
        leadershipBirthdays: null,
        hasError: true,
      };
    }
  }, [stake?.id, scopeUnits, dbVersion, retryCount]);

  if (hasError) {
    return (
      <div className="flex flex-col pb-8 gap-5 w-full max-w-5xl mx-auto" id="stake-home-error">
        <ErrorState
          title="Erro ao carregar a Visão Geral"
          description="Não foi possível consolidar os indicadores da Estaca neste momento."
          onRetry={() => setRetryCount((prev) => prev + 1)}
        />
      </div>
    );
  }

  if (!summary) {
    return (
      <div id="stake-home-loading">
        <SkeletonPage />
      </div>
    );
  }

  const { participation } = summary;
  const pendingLastSunday = insights?.pendingSummary.pendingUnitsLastSunday ?? [];
  const backlogUnits = insights?.pendingSummary.unitsWithRecentBacklog ?? [];
  const council = insights?.councilMeeting ?? null;
  const alerts = insights?.attendanceAlerts;
  const radar = insights?.interventionRadar;
  const events = insights?.upcomingEvents;

  const isTodaySunday = mounted ? new Date().getDay() === 0 : false;
  const allUnitsLaunched =
    summary.totalUnitsCount > 0 &&
    summary.launchedUnitsCount === summary.totalUnitsCount;
  const launchProgressPercent =
    summary.totalUnitsCount > 0
      ? Math.round((summary.launchedUnitsCount / summary.totalUnitsCount) * 100)
      : 0;

  const canAccessGestao =
    !user || canAccessGestaoModule(user, stake?.id);
  const canManageCouncil =
    user && stake?.id
      ? canEditStakeModuleCard(user, 'conselho', 'reuniao_sumo', stake.id)
      : true;

  return (
    <div
      className="flex flex-col pb-8 gap-5 w-full max-w-5xl mx-auto"
      id="stake-home-container"
    >
      {/* 1. Cabeçalho Minimalista Personalizado */}
      <header
        className="flex items-start justify-between gap-3 pt-0.5"
        id="stake-home-header"
      >
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-on-surface leading-tight">
            {greetingHeader.title}
          </h1>
          {greetingHeader.subtitle && (
            <p className="text-xs font-medium text-on-surface-variant leading-snug mt-0.5 break-words">
              {greetingHeader.subtitle}
            </p>
          )}
        </div>
        <span className="text-xs font-medium text-on-surface-variant tabular-nums shrink-0 pt-1">
          Dom. {summary.targetSundayDisplay.slice(0, 5)}
        </span>
      </header>

      {/* 2. Alerta Prioritário de Domingo Concluído ou Pendência */}
      {isTodaySunday && allUnitsLaunched && (
        <section
          id="section-alerta-domingo-concluido"
          className="rounded-xl border border-success-border/80 bg-success-container/60 p-3.5 flex items-start gap-3"
        >
          <span className="w-9 h-9 rounded-full bg-success-container border border-success-border/70 flex items-center justify-center shrink-0">
            <MaterialSymbol
              name="task_alt"
              size={20}
              aria-hidden="true"
              className="text-on-success-container"
            />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-on-success-container">
              Frequências concluídas ({summary.targetSundayDisplay.slice(0, 5)})
            </h2>
            <p className="text-xs text-on-surface mt-0.5 tabular-nums">
              Todas as {summary.totalUnitsCount} unidades lançadas ·{' '}
              {participation.currentTotal.toLocaleString('pt-BR')} participantes.
            </p>
          </div>
        </section>
      )}

      {pendingLastSunday.length > 0 && (
        <section
          id="section-alerta-pendencia-estaca"
          className="rounded-xl border border-warning-border/80 bg-warning-container p-3.5 flex items-start gap-3"
        >
          <span className="w-9 h-9 rounded-full bg-surface border border-warning-border/80 flex items-center justify-center shrink-0">
            <MaterialSymbol
              name="calendar_month"
              size={20}
              aria-hidden="true"
              className="text-on-warning-container"
            />
          </span>
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <h2 className="text-sm font-semibold text-on-warning-container tabular-nums">
                {pendingLastSunday.length}{' '}
                {pendingLastSunday.length === 1
                  ? 'unidade pendente'
                  : 'unidades pendentes'}{' '}
                em {summary.targetSundayDisplay.slice(0, 5)}
              </h2>
              <p className="text-xs text-on-surface mt-0.5 leading-relaxed">
                {pendingLastSunday.map((u) => u.unitName).join(', ')}
                {backlogUnits.length > 0
                  ? ` · Acúmulo (4 sem.): ${backlogUnits
                      .map((u) => `${u.unitName} (${u.pendingSundaysCount})`)
                      .join(', ')}`
                  : ''}
              </p>
            </div>
            {canAccessGestao && (
              <Link
                href="/estaca/gestao/frequencia-retroativa"
                className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-xl font-medium text-xs sm:text-sm bg-surface text-on-surface border border-warning-border/60 hover:bg-surface-container-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <MaterialSymbol
                  name="history"
                  size={18}
                  aria-hidden="true"
                  className="text-on-warning-container"
                />
                <span>Liberar frequência retroativa</span>
              </Link>
            )}
          </div>
        </section>
      )}

      {/* 3. Participação Consolidada + Grade de Unidades (side-by-side no desktop, empilhado no mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7">
          <StakeParticipationHero
            summary={summary}
            allUnitsLaunched={allUnitsLaunched}
            launchProgressPercent={launchProgressPercent}
          />
        </div>
        <div className="lg:col-span-5">
          <StakeUnitsSection
            units={summary.units}
            launchedUnitsCount={summary.launchedUnitsCount}
            totalUnitsCount={summary.totalUnitsCount}
            pendingCount={pendingLastSunday.length}
            unitFilter={unitFilter}
            onChangeFilter={setUnitFilter}
          />
        </div>
      </div>

      {/* 4. Acompanhamento das Unidades (3 cards enxutos sem rodapé repetitivo) */}
      {alerts && (
        <StakeFollowUpSection alerts={alerts} onOpenSheet={setActiveSheet} />
      )}

      {/* 5. Painel Operacional: Pontos de Atenção + Agenda da Estaca */}
      <div
        className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch"
        id="section-informacoes-importantes"
      >
        <StakeAttentionCard radar={radar} onOpenSheet={setActiveSheet} />
        <StakeAgendaCard
          council={council}
          events={events}
          canManageCouncil={canManageCouncil}
        />
      </div>

      {/* 6. Aniversariantes da Liderança */}
      <StakeBirthdaysSection
        leadershipBirthdays={leadershipBirthdays}
        onOpenAll={() => {
          setBirthdayCategoryFilter('all');
          setBirthdayFilter(
            leadershipBirthdays && leadershipBirthdays.thisWeekCount > 0
              ? 'week'
              : 'upcoming'
          );
          setIsBirthdaysSheetOpen(true);
        }}
      />

      {/* 7. Bottom Sheets */}
      <StakeHomeSheets
        mounted={mounted}
        isBirthdaysSheetOpen={isBirthdaysSheetOpen}
        onCloseBirthdaysSheet={() => setIsBirthdaysSheetOpen(false)}
        leadershipBirthdays={leadershipBirthdays}
        birthdayFilter={birthdayFilter}
        onChangeBirthdayFilter={setBirthdayFilter}
        selectedMonthOffset={selectedMonthOffset}
        onChangeMonthOffset={setSelectedMonthOffset}
        birthdayCategoryFilter={birthdayCategoryFilter}
        onChangeBirthdayCategory={setBirthdayCategoryFilter}
        activeSheet={activeSheet}
        onCloseActiveSheet={() => setActiveSheet(null)}
      />
    </div>
  );
}
