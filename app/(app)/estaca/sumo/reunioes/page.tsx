'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  MaterialSymbol,
  PrimaryButton,
  Select,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import { CouncilMeetingList } from '@/components/stake/council/council-meeting-list';
import { CouncilRegularScheduleCard } from '@/components/stake/council/council-regular-schedule-card';
import { CouncilNextMeetingCard } from '@/components/stake/council/council-next-meeting-card';
import dynamic from 'next/dynamic';
import type { CouncilMeetingInitialFormData } from '@/components/stake/council/council-meeting-create-modal';

const CouncilMeetingCreateModal = dynamic(
  () => import('@/components/stake/council/council-meeting-create-modal').then((mod) => mod.CouncilMeetingCreateModal),
  { ssr: false }
);

const CouncilMeetingMinuteEditor = dynamic(
  () => import('@/components/stake/council/council-meeting-minute-editor').then((mod) => mod.CouncilMeetingMinuteEditor),
  { ssr: false }
);
import type { StakeCouncilMeeting } from '@/lib/types';
import {
  cancelStakeCouncilMeeting,
  canManageCouncilMeetings,
  completeStakeCouncilMeeting,
  createStakeCouncilMeeting,
  getCouncilPotentialAttendees,
  getStakeCouncilMeeting,
  getStakeCouncilMeetingOverview,
  updateStakeCouncilMeeting,
  type UpdateStakeCouncilMeetingInput,
} from '@/lib/services/stake-council';

function useSafeAuth() {
  try {
    return useAuth();
  } catch {
    return { user: null, login: () => false, logout: () => {}, isLoading: false };
  }
}

export default function StakeCouncilMeetingsPage() {
  const { stake, units } = useStakeScope();
  const { user } = useSafeAuth();

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey(v => v + 1);

  // Estados de modais
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingMeetingInitial, setEditingMeetingInitial] = useState<Partial<CouncilMeetingInitialFormData> | null>(null);

  const [minuteEditorMeeting, setMinuteEditorMeeting] = useState<StakeCouncilMeeting | null>(null);
  const [isSavingMinute, setIsSavingMinute] = useState(false);
  const [isSavingCreate, setIsSavingCreate] = useState(false);

  const [pendingCompletion, setPendingCompletion] = useState<StakeCouncilMeeting | null>(null);
  const [pendingCancellation, setPendingCancellation] = useState<StakeCouncilMeeting | null>(null);

  // Filtros do histórico
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  useEffect(() => {
    setMounted(true);
  }, []);

  // Abrir editor de ata ou modal de criação automaticamente se query params estiverem presentes
  useEffect(() => {
    if (!mounted || !stake?.id || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const minuteMeetingId = params.get('minuteMeetingId');
    if (minuteMeetingId) {
      const targetMeeting = getStakeCouncilMeeting(stake.id, minuteMeetingId);
      if (targetMeeting) {
        setMinuteEditorMeeting(targetMeeting);
      }
    }
    const create = params.get('create');
    if (create === 'true') {
      setEditingMeetingInitial(null);
      setCreateModalOpen(true);
    }
  }, [mounted, stake?.id]);

  const overview = useMemo(() => {
    void refreshKey;
    if (!mounted || !stake.id) {
      return {
        upcomingMeetings: [],
        completedMeetings: [],
        canceledMeetings: [],
        nextMeeting: undefined,
      };
    }
    return getStakeCouncilMeetingOverview(stake.id);
  }, [mounted, stake.id, refreshKey]);

  const canManage = mounted ? (user ? canManageCouncilMeetings(user, stake.id) : true) : true;

  // Mapa de nomes de participantes para exibição no histórico
  const attendeeNamesMap = useMemo(() => {
    if (!mounted || !stake.id) return {};
    const attendees = getCouncilPotentialAttendees(stake.id);
    const map: Record<string, string> = {};
    for (const item of attendees) {
      map[item.memberId] = item.name;
    }
    return map;
  }, [mounted, stake.id]);

  // Abertura do modal de criação inicial
  const handleOpenCreateModal = () => {
    setEditingMeetingInitial(null);
    setCreateModalOpen(true);
  };

  // Abertura da edição de dados básicos/programação da reunião agendada
  const handleEditScheduledMeeting = (meeting: StakeCouncilMeeting) => {
    setEditingMeetingInitial({
      meetingId: meeting.id,
      date: meeting.date,
      time: meeting.time || '',
      format: meeting.meetingFormat || (meeting.onlineUrl && !meeting.location ? 'online' : 'in_person'),
      location: meeting.location || '',
      onlineUrl: meeting.onlineUrl || '',
      topics: meeting.agendaTopics || [],
    });
    setCreateModalOpen(true);
  };

  // Salvamento do formulário de criação/edição inicial
  const handleSaveInitialMeeting = (data: CouncilMeetingInitialFormData) => {
    setIsSavingCreate(true);
    try {
      if (data.meetingId) {
        updateStakeCouncilMeeting(stake.id, data.meetingId, {
          date: data.date,
          time: data.time,
          location: data.location,
          onlineUrl: data.onlineUrl,
          meetingFormat: data.format,
          agendaTopics: data.topics,
        });
        toast.success('Pauta da reunião atualizada com sucesso.');
      } else {
        createStakeCouncilMeeting(stake.id, {
          date: data.date,
          time: data.time,
          location: data.location,
          onlineUrl: data.onlineUrl,
          meetingFormat: data.format,
          agendaTopics: data.topics,
          status: 'scheduled',
        });
        toast.success('Reunião do Sumo Conselho agendada.');
      }
      setCreateModalOpen(false);
      setEditingMeetingInitial(null);
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar a reunião.');
    } finally {
      setIsSavingCreate(false);
    }
  };

  // Abertura do editor da ata completa
  const handleOpenMinute = (meeting: StakeCouncilMeeting) => {
    setMinuteEditorMeeting(meeting);
  };

  // Salvamento da ata completa
  const handleSaveMinute = (meetingId: string, changes: UpdateStakeCouncilMeetingInput) => {
    setIsSavingMinute(true);
    try {
      updateStakeCouncilMeeting(stake.id, meetingId, changes);
      toast.success('Ata do Sumo Conselho salva com sucesso.');
      setMinuteEditorMeeting(null);
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar a ata.');
    } finally {
      setIsSavingMinute(false);
    }
  };

  const completeMeeting = () => {
    if (!pendingCompletion) return;
    try {
      completeStakeCouncilMeeting(stake.id, pendingCompletion.id);
      setPendingCompletion(null);
      refresh();
      toast.success('Reunião concluída e mantida no histórico institucional.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível concluir a reunião.');
    }
  };

  const cancelMeeting = () => {
    if (!pendingCancellation) return;
    try {
      cancelStakeCouncilMeeting(stake.id, pendingCancellation.id);
      setPendingCancellation(null);
      refresh();
      toast.success('Reunião cancelada e preservada no histórico.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível cancelar a reunião.');
    }
  };

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    const currentYear = new Date().getFullYear().toString();
    years.add(currentYear);
    for (const m of overview.completedMeetings) {
      if (m.date) {
        years.add(m.date.slice(0, 4));
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [overview.completedMeetings]);

  const monthOptions = [
    { value: 'all', label: 'Mês' },
    { value: '01', label: 'Janeiro' },
    { value: '02', label: 'Fevereiro' },
    { value: '03', label: 'Março' },
    { value: '04', label: 'Abril' },
    { value: '05', label: 'Maio' },
    { value: '06', label: 'Junho' },
    { value: '07', label: 'Julho' },
    { value: '08', label: 'Agosto' },
    { value: '09', label: 'Setembro' },
    { value: '10', label: 'Outubro' },
    { value: '11', label: 'Novembro' },
    { value: '12', label: 'Dezembro' },
  ];

  const filteredCompletedMeetings = useMemo(() => {
    return overview.completedMeetings.filter(m => {
      if (!m.date) return false;
      const [year, month] = m.date.split('-');
      if (selectedYear !== 'all' && year !== selectedYear) return false;
      if (selectedMonth !== 'all' && month !== selectedMonth) return false;
      return true;
    });
  }, [overview.completedMeetings, selectedYear, selectedMonth]);

  const nextMeeting = overview.nextMeeting;
  const otherUpcomingMeetings = useMemo(() => {
    return nextMeeting
      ? overview.upcomingMeetings.filter(m => m.id !== nextMeeting.id)
      : overview.upcomingMeetings;
  }, [nextMeeting, overview.upcomingMeetings]);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Cabeçalho da página */}
      <header className="space-y-4">
        <Link
          href="/estaca/sumo"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-semibold text-management hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <MaterialSymbol name="arrow_back" size={19} />
          Voltar
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-management">
              Reuniões do Sumo Conselho
            </h1>
            <p className="text-sm sm:text-base text-on-surface-variant">
              Agenda, atas e histórico das reuniões
            </p>
          </div>
          {canManage && (
            <div className="w-full sm:w-auto flex justify-center sm:justify-end">
              <PrimaryButton
                iconLeft="add"
                onClick={handleOpenCreateModal}
                className="w-full sm:w-auto min-w-[170px] justify-center"
              >
                Nova reunião
              </PrimaryButton>
            </div>
          )}
        </div>
      </header>

      {/* 1. HIERARQUIA: Programação fixa das reuniões do Sumo Conselho (sempre visível) */}
      <section aria-label="Programação das reuniões">
        <CouncilRegularScheduleCard
          stakeId={stake.id}
          canEdit={canManage}
          onUpdated={() => refresh()}
        />
      </section>

      {/* 2. HIERARQUIA: Próxima reunião (principal ponto de acesso) */}
      <section aria-label="Próxima reunião" className="space-y-3">
        {!mounted ? (
          <Card className="p-5 text-sm text-on-surface-variant">Carregando agenda...</Card>
        ) : nextMeeting ? (
          <CouncilNextMeetingCard
            meeting={nextMeeting}
            canManage={canManage}
            onEdit={handleEditScheduledMeeting}
            onOpenMinute={handleOpenMinute}
          />
        ) : (
          <EmptyState
            icon="event_available"
            title="Nenhuma reunião agendada"
            description="Quando uma reunião for agendada, ela aparecerá aqui com sua pauta e link/local."
            action={
              canManage ? (
                <PrimaryButton iconLeft="add" onClick={handleOpenCreateModal}>
                  Agendar reunião
                </PrimaryButton>
              ) : undefined
            }
          />
        )}
      </section>

      {/* Reuniões agendadas adicionais (caso haja mais de uma no futuro além da próxima) */}
      {mounted && otherUpcomingMeetings.length > 0 && (
        <section aria-label="Outras reuniões agendadas" className="space-y-3 pt-2">
          <CouncilMeetingList
            title="Outras reuniões agendadas"
            meetings={otherUpcomingMeetings}
            emptyTitle="Nenhuma outra reunião agendada"
            emptyDescription="Não há reuniões futuras além da próxima reunião em destaque."
            operational
            canManage={canManage}
            onEdit={handleEditScheduledMeeting}
            onOpenMinute={handleOpenMinute}
            onComplete={setPendingCompletion}
            onCancel={setPendingCancellation}
          />
        </section>
      )}

      {/* 3. HIERARQUIA: Histórico das reuniões (concluídas, com atas expansíveis) */}
      {mounted && (
        <section aria-label="Histórico das reuniões" className="space-y-4 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-on-surface">Histórico das reuniões</h2>
              <p className="text-xs text-on-surface-variant">Atas, deliberações e memórias anteriores</p>
            </div>

            {/* Filtros: Ano e Mês */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-36">
                <Select
                  value={selectedYear}
                  onChange={e => setSelectedYear(e.target.value)}
                  options={[
                    { value: 'all', label: 'Ano' },
                    ...availableYears.map(y => ({ value: y, label: y })),
                  ]}
                />
              </div>
              <div className="w-44">
                <Select
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(e.target.value)}
                  options={monthOptions}
                />
              </div>
            </div>
          </div>

          <CouncilMeetingList
            title=""
            meetings={filteredCompletedMeetings}
            emptyTitle="Nenhuma reunião concluída no período"
            emptyDescription="Não há reuniões concluídas registradas para os filtros selecionados."
            canManage={canManage}
            onOpenMinute={handleOpenMinute}
            attendeeNamesMap={attendeeNamesMap}
          />
        </section>
      )}

      {/* Reuniões canceladas (exibição discreta apenas quando existirem) */}
      {mounted && overview.canceledMeetings.length > 0 && (
        <section aria-label="Reuniões canceladas" className="pt-2">
          <details className="group rounded-xl border border-outline-variant/30 overflow-hidden bg-surface-container-lowest">
            <summary className="p-3.5 sm:p-4 cursor-pointer hover:bg-surface-container-low/40 transition flex items-center justify-between gap-2 list-none select-none [&::-webkit-details-marker]:hidden">
              <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <MaterialSymbol name="cancel" size={16} className="text-on-surface-variant" />
                Reuniões canceladas ({overview.canceledMeetings.length})
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-container text-on-surface-variant transition-transform duration-200 group-open:rotate-180">
                <MaterialSymbol name="expand_more" size={18} />
              </span>
            </summary>
            <div className="p-4 border-t border-outline-variant/30">
              <CouncilMeetingList
                title="Canceladas"
                meetings={overview.canceledMeetings}
                emptyTitle="Nenhuma reunião cancelada"
                emptyDescription="Reuniões canceladas são preservadas e aparecerão aqui."
              />
            </div>
          </details>
        </section>
      )}

      {/* ALTERAÇÃO 3: Modal de Criação / Edição inicial da reunião */}
      {createModalOpen && (
        <CouncilMeetingCreateModal
          isOpen={createModalOpen}
          onClose={() => {
            setCreateModalOpen(false);
            setEditingMeetingInitial(null);
          }}
          onSave={handleSaveInitialMeeting}
          isLoading={isSavingCreate}
          initialData={editingMeetingInitial}
        />
      )}

      {/* ALTERAÇÕES 4, 5 e 6: Editor completo de Ata, Chamados e Participantes */}
      {minuteEditorMeeting !== null && (
        <CouncilMeetingMinuteEditor
          stakeId={stake.id}
          meeting={minuteEditorMeeting}
          units={units}
          isOpen={minuteEditorMeeting !== null}
          onClose={() => setMinuteEditorMeeting(null)}
          onSave={handleSaveMinute}
          isLoading={isSavingMinute}
        />
      )}

      {/* Diálogos de confirmação */}
      {pendingCompletion !== null && (
        <ConfirmDialog
          isOpen={pendingCompletion !== null}
          title="Finalizar reunião?"
          description="A reunião será movida para o histórico como concluída. Todos os registros de ata, pauta e deliberações serão preservados."
          confirmText="Finalizar reunião"
          onConfirm={completeMeeting}
          onCancel={() => setPendingCompletion(null)}
        />
      )}

      {pendingCancellation !== null && (
        <ConfirmDialog
          isOpen={pendingCancellation !== null}
          title="Cancelar reunião?"
          description="Nenhum registro será apagado. A reunião continuará disponível na seção Canceladas para consulta institucional."
          confirmText="Cancelar reunião"
          isDestructive
          onConfirm={cancelMeeting}
          onCancel={() => setPendingCancellation(null)}
        />
      )}
    </div>
  );
}
