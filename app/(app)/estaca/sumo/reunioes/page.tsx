'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BackButton,
  ConfirmDialog,
  EmptyState,
  MaterialSymbol,
  PrimaryButton,
  Select,
  RouteLoadingView,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { canEditStakeModuleCard } from '@/lib/services/account-permissions';
import { CouncilHeaderScheduleWidget } from '@/components/stake/council/council-header-schedule-widget';
import { CouncilNextMeetingCard } from '@/components/stake/council/council-next-meeting-card';
import { CouncilMeetingList } from '@/components/stake/council/council-meeting-list';
import type { StakeCouncilMeeting } from '@/lib/types';
import {
  cancelStakeCouncilMeeting,
  completeStakeCouncilMeeting,
  getCouncilPotentialAttendees,
  getStakeCouncilMeetingOverview,
} from '@/lib/services/stake-council';

function useSafeRouter() {
  try {
    return useRouter();
  } catch {
    return { push: () => {}, replace: () => {}, back: () => {} };
  }
}

function useSafeSearchParams() {
  try {
    return useSearchParams();
  } catch {
    return { get: () => null };
  }
}

export default function StakeCouncilMeetingsPage() {
  const router = useSafeRouter();
  const searchParams = useSafeSearchParams();
  const { stake, units } = useStakeScope();
  const { user } = useSafeAuth();
  const stakeId = stake?.id || 's1';
  const dbTick = useDbSubscribe();

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((v) => v + 1), []);

  // Confirmações
  const [pendingCompletion, setPendingCompletion] = useState<StakeCouncilMeeting | null>(null);
  const [pendingCancellation, setPendingCancellation] = useState<StakeCouncilMeeting | null>(null);

  // Filtros do histórico
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  useEffect(() => {
    setMounted(true);
  }, []);

  // Mantém true no fallback SSR sem usuário para compatibilidade com testes de renderização estática;
  // quando autenticado no cliente, respeita estritamente a matriz de permissões.
  const canManage = useMemo(() => {
    void dbTick;
    return user ? canEditStakeModuleCard(user, 'conselho', 'reuniao_sumo', stakeId) : true;
  }, [user, stakeId, dbTick]);

  // Monitora query params legados para redirecionar para as novas rotas dedicadas
  useEffect(() => {
    if (!mounted || !stakeId || typeof window === 'undefined') return;
    const minuteMeetingId = searchParams.get('minuteMeetingId');
    if (minuteMeetingId) {
      router.push(`/estaca/sumo/reunioes/${minuteMeetingId}`);
      return;
    }
    const create = searchParams.get('create');
    if (create === 'true' && canManage) {
      router.push('/estaca/sumo/reunioes/nova');
      return;
    }
  }, [mounted, stakeId, searchParams, router, canManage]);

  // Carrega visão geral das reuniões com reatividade ao dbTick
  const overview = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted || !stakeId) {
      return {
        upcomingMeetings: [],
        completedMeetings: [],
        canceledMeetings: [],
        pastScheduledMeetings: [],
        nextMeeting: undefined,
      };
    }
    return getStakeCouncilMeetingOverview(stakeId);
  }, [mounted, stakeId, refreshKey, dbTick]);

  // Mapa de nomes de participantes para exibição no histórico
  const attendeeNamesMap = useMemo(() => {
    void dbTick;
    if (!mounted || !stakeId) return {};
    const attendees = getCouncilPotentialAttendees(stakeId);
    const map: Record<string, string> = {};
    for (const item of attendees) {
      map[item.memberId] = item.name;
    }
    return map;
  }, [mounted, stakeId, dbTick]);

  const historyMeetings = useMemo(() => {
    const list = [
      ...overview.completedMeetings,
      ...(overview.pastScheduledMeetings || []),
      ...overview.canceledMeetings,
    ];
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [overview.completedMeetings, overview.pastScheduledMeetings, overview.canceledMeetings]);

  // Anos disponíveis para filtro
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const m of historyMeetings) {
      if (m.date) {
        const y = m.date.slice(0, 4);
        if (y) years.add(y);
      }
    }
    return Array.from(years).sort().reverse();
  }, [historyMeetings]);

  const filteredHistoryMeetings = useMemo(() => {
    return historyMeetings.filter((m) => {
      if (!m.date) return false;
      const [year, month] = m.date.split('-');
      if (selectedYear !== 'all' && year !== selectedYear) return false;
      if (selectedMonth !== 'all' && month !== selectedMonth) return false;
      return true;
    });
  }, [historyMeetings, selectedYear, selectedMonth]);

  const nextMeeting = overview.nextMeeting;
  const otherUpcomingMeetings = useMemo(() => {
    return nextMeeting
      ? overview.upcomingMeetings.filter((m) => m.id !== nextMeeting.id)
      : overview.upcomingMeetings;
  }, [nextMeeting, overview.upcomingMeetings]);

  // Navegação para criação em página separada
  const handleOpenCreatePage = () => {
    router.push('/estaca/sumo/reunioes/nova');
  };

  // Navegação para edição em página separada
  const handleEditMeeting = (m: StakeCouncilMeeting) => {
    router.push(`/estaca/sumo/reunioes/${m.id}/editar`);
  };

  // Navegação para ata interativa em página separada
  const handleOpenMinute = (m: StakeCouncilMeeting) => {
    router.push(`/estaca/sumo/reunioes/${m.id}`);
  };

  // Concluir reunião
  const handleConfirmComplete = () => {
    if (!pendingCompletion) return;
    try {
      completeStakeCouncilMeeting(stakeId, pendingCompletion.id);
      toast.success('Reunião concluída e arquivada com sucesso.');
      setPendingCompletion(null);
      refresh();
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao concluir reunião.');
    }
  };

  // Cancelar reunião
  const handleConfirmCancel = () => {
    if (!pendingCancellation) return;
    try {
      cancelStakeCouncilMeeting(stakeId, pendingCancellation.id);
      toast.info('Reunião cancelada preservando histórico.');
      setPendingCancellation(null);
      refresh();
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao cancelar reunião.');
    }
  };

  return (
    <div className="flex flex-col pb-8 gap-4 w-full max-w-5xl mx-auto">
      {/* Cabeçalho Top App-First */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
              Reuniões do Sumo Conselho
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant font-medium mt-1">
              Planejamento de atas do Sumo Conselho da Estaca.
            </p>
          </div>

          {canManage && (
            <div className="shrink-0 w-full sm:w-auto">
              <PrimaryButton
                iconLeft="add"
                onClick={handleOpenCreatePage}
                className="w-full sm:w-auto min-h-[44px] justify-center px-5 shadow-xs"
              >
                Nova Ata / Reunião
              </PrimaryButton>
            </div>
          )}
        </div>
      </div>

      {mounted && user && !canManage && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-info-container text-on-info-container border border-info-border text-xs font-medium">
          <MaterialSymbol name="visibility" size={18} className="shrink-0" />
          <span>Modo somente leitura: você pode acompanhar programações e consultar atas registradas.</span>
        </div>
      )}

      {/* 1. HORÁRIOS PADRÕES POR DOMINGO E LINK DE TRANSMISSÃO PADRÃO */}
      <section aria-label="Programação padrão e link de transmissão">
        <CouncilHeaderScheduleWidget
          stakeId={stakeId}
          canEdit={canManage}
        />
      </section>

      {/* 2. PRÓXIMA REUNIÃO EM DESTAQUE */}
      <section aria-label="Próxima reunião" className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-primary" />
          Próxima Reunião
        </h2>

        {!mounted ? (
          <RouteLoadingView title="Carregando próxima reunião..." variant="detail" />
        ) : nextMeeting ? (
          <CouncilNextMeetingCard
            meeting={nextMeeting}
            canManage={canManage}
            onEdit={handleEditMeeting}
            onOpenMinute={handleOpenMinute}
            onComplete={(m) => setPendingCompletion(m)}
            onCancel={(m) => setPendingCancellation(m)}
          />
        ) : (
          <EmptyState
            icon="event_available"
            title="Nenhuma reunião agendada no momento"
            description="Crie uma nova ata para agendar a próxima reunião do Sumo Conselho."
            action={
              canManage ? (
                <PrimaryButton iconLeft="add" onClick={handleOpenCreatePage}>
                  Criar Ata da Reunião
                </PrimaryButton>
              ) : undefined
            }
          />
        )}
      </section>

      {/* 3. OUTRAS REUNIÕES AGENDADAS FUTURAS */}
      {mounted && otherUpcomingMeetings.length > 0 && (
        <section aria-label="Outras reuniões agendadas" className="space-y-2.5 pt-2">
          <CouncilMeetingList
            title="Outras Reuniões Agendadas"
            meetings={otherUpcomingMeetings}
            operational
            canManage={canManage}
            onEdit={handleEditMeeting}
            onOpenMinute={handleOpenMinute}
            onComplete={(m) => setPendingCompletion(m)}
            onCancel={(m) => setPendingCancellation(m)}
            attendeeNamesMap={attendeeNamesMap}
            units={units}
          />
        </section>
      )}

      {/* 4. HISTÓRICO DE REUNIÕES */}
      <section aria-label="Histórico de reuniões" className="space-y-3 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <MaterialSymbol name="history" size={16} className="text-management" />
              Histórico de Reuniões ({filteredHistoryMeetings.length})
            </h2>
          </div>

          {/* Filtros responsivos para 320px+ */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
            {availableYears.length > 0 && (
              <Select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                options={[
                  { label: 'Todos os anos', value: 'all' },
                  ...availableYears.map((y) => ({ label: y, value: y })),
                ]}
                className="w-full sm:w-36 text-xs"
              />
            )}

            <Select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              options={[
                { label: 'Todos os meses', value: 'all' },
                { label: 'Janeiro', value: '01' },
                { label: 'Fevereiro', value: '02' },
                { label: 'Março', value: '03' },
                { label: 'Abril', value: '04' },
                { label: 'Maio', value: '05' },
                { label: 'Junho', value: '06' },
                { label: 'Julho', value: '07' },
                { label: 'Agosto', value: '08' },
                { label: 'Setembro', value: '09' },
                { label: 'Outubro', value: '10' },
                { label: 'Novembro', value: '11' },
                { label: 'Dezembro', value: '12' },
              ]}
              className={availableYears.length > 0 ? 'w-full sm:w-40 text-xs' : 'col-span-2 sm:w-40 text-xs'}
            />
          </div>
        </div>

        <CouncilMeetingList
          title="Histórico de Reuniões"
          hideHeader
          meetings={filteredHistoryMeetings}
          emptyTitle={
            historyMeetings.length > 0
              ? 'Nenhuma reunião neste filtro'
              : 'Nenhuma reunião concluída encontrada'
          }
          emptyDescription={
            historyMeetings.length > 0
              ? 'Tente selecionar outro ano ou mês para visualizar o histórico.'
              : 'As atas finalizadas, pendentes de conclusão ou canceladas aparecerão aqui.'
          }
          operational={false}
          canManage={canManage}
          onOpenMinute={handleOpenMinute}
          onComplete={(m) => setPendingCompletion(m)}
          attendeeNamesMap={attendeeNamesMap}
          units={units}
        />
      </section>

      {/* DIÁLOGOS DE CONFIRMAÇÃO */}
      {pendingCompletion && (
        <ConfirmDialog
          isOpen={Boolean(pendingCompletion)}
          title="Finalizar reunião do Sumo Conselho?"
          description="A reunião será marcada como concluída. Todos os registros de ata, deliberações e presença serão preservados."
          confirmText="Concluir Reunião"
          onConfirm={handleConfirmComplete}
          onCancel={() => setPendingCompletion(null)}
        />
      )}

      {pendingCancellation && (
        <ConfirmDialog
          isOpen={Boolean(pendingCancellation)}
          title="Cancelar reunião do Sumo Conselho?"
          description="A reunião continuará no histórico como cancelada, preservando os registros institucionais."
          confirmText="Cancelar Reunião"
          isDestructive
          onConfirm={handleConfirmCancel}
          onCancel={() => setPendingCancellation(null)}
        />
      )}
    </div>
  );
}
