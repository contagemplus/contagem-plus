'use client';

import React, { useEffect, useState, useMemo, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AppBottomSheet,
  BackButton,
  Card,
  ConfirmDialog,
  EmptyState,
  IconBadge,
  Input,
  MaterialSymbol,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  Select,
  StatusChip,
  toast,
  type StatusChipVariant,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  CONFERENCE_AUTHORITY_ROLE_OPTIONS,
  canManageStakeConference,
  createStakeConferenceSession,
  deleteStakeConference,
  getDefaultConferenceWeekendDates,
  getStakeConferenceAttendanceOverview,
  getStakeConferenceDetail,
  getStakeConferenceSessionSummaryMeta,
  updateStakeConference,
} from '@/lib/services/stake-conferences';
import {
  listConferenceForms,
  listConferenceResponses,
  syncConferenceFormsFromServer,
} from '@/lib/services/conference-confirmation-forms';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type {
  StakeConferenceSessionType,
  StakeConferenceStatus,
} from '@/lib/types';

const CONFERENCE_STATUS_META: Record<
  StakeConferenceStatus,
  { label: string; variant: StatusChipVariant; icon: string }
> = {
  scheduled: { label: 'Planejada', variant: 'info', icon: 'event_available' },
  draft: { label: 'Rascunho', variant: 'warning', icon: 'edit_note' },
  completed: { label: 'Concluída', variant: 'success', icon: 'check_circle' },
  canceled: { label: 'Cancelada', variant: 'neutral', icon: 'cancel' },
};

function getSessionTypeChipMeta(type: StakeConferenceSessionType): {
  label: string;
  variant: StatusChipVariant;
} {
  switch (type) {
    case 'opening_event':
      return { label: 'Atividade de Abertura', variant: 'friend' };
    case 'leadership_session':
      return { label: 'Liderança', variant: 'primary' };
    case 'adult_session':
      return { label: 'Adultos', variant: 'info' };
    case 'general_session':
      return { label: 'Sessão Geral', variant: 'success' };
    default:
      return { label: 'Sessão Especial', variant: 'neutral' };
  }
}

export default function StakeConferenceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;

  const { stake } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Sheets de Edição e Adição (adaptativos: Bottom Sheet no mobile, Dialog no desktop)
  const [editConfSheetOpen, setEditConfSheetOpen] = useState(false);
  const [addSessionSheetOpen, setAddSessionSheetOpen] = useState(false);
  const [confirmDeleteConfOpen, setConfirmDeleteConfOpen] = useState(false);

  // Estados de Edição da Conferência
  const [editTitle, setEditTitle] = useState('');
  const [editStatus, setEditStatus] = useState<StakeConferenceStatus>('scheduled');
  const [editTheme, setEditTheme] = useState('');
  const [editScripture, setEditScripture] = useState('');
  const [editAuthority, setEditAuthority] = useState('');
  const [editAuthorityRole, setEditAuthorityRole] = useState('Setenta de Área');

  // Estados de Criação de Sessão
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [newSessionType, setNewSessionType] =
    useState<StakeConferenceSessionType>('general_session');
  const [newSessionDate, setNewSessionDate] = useState('');
  const [newSessionTime, setNewSessionTime] = useState('10:00');
  const [newSessionLocation, setNewSessionLocation] = useState('Capela da Sede da Estaca');
  const [newSessionConducting, setNewSessionConducting] = useState('');
  const [newSessionActivityTheme, setNewSessionActivityTheme] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !conferenceId) return;
    let active = true;
    void syncConferenceFormsFromServer(conferenceId).then(() => {
      if (active) setRefreshKey((k) => k + 1);
    });
    return () => {
      active = false;
    };
  }, [mounted, conferenceId]);

  const canManage = useMemo(() => {
    void dbTick;
    return Boolean(user && canManageStakeConference(user, stakeId));
  }, [user, stakeId, dbTick]);

  const detail = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, refreshKey, dbTick]);

  const attendanceOverview = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceAttendanceOverview(conferenceId);
  }, [mounted, conferenceId, refreshKey, dbTick]);

  const confirmationSummary = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted || !conferenceId) return { formsCount: 0, responsesCount: 0 };
    return {
      formsCount: listConferenceForms(conferenceId).length,
      responsesCount: listConferenceResponses(conferenceId).length,
    };
  }, [mounted, conferenceId, refreshKey, dbTick]);

  const conference = detail?.conference;
  const sessions = useMemo(() => detail?.sessions || [], [detail?.sessions]);
  const assignments = useMemo(() => detail?.assignments || [], [detail?.assignments]);
  const transmissions = useMemo(() => detail?.transmissions || [], [detail?.transmissions]);

  const assignedCount = useMemo(
    () =>
      assignments.filter(
        (a) => (a.leaderNames && a.leaderNames.length > 0) || Boolean(a.leaderName)
      ).length,
    [assignments]
  );

  const openEditSheet = () => {
    if (!conference || !canManage) return;
    setEditTitle(conference.title || '');
    setEditStatus(conference.status || 'scheduled');
    setEditTheme(conference.theme || '');
    setEditScripture(conference.scripture || '');
    setEditAuthority(conference.presidingAuthority || '');
    setEditAuthorityRole(conference.presidingAuthorityRole || 'Setenta de Área');
    setEditConfSheetOpen(true);
  };

  const handleSaveConference = () => {
    if (!conference || !canManage) return;
    try {
      updateStakeConference({
        ...conference,
        title: editTitle.trim() || conference.title,
        status: editStatus,
        theme: editTheme.trim(),
        scripture: editScripture.trim(),
        presidingAuthority: editAuthority.trim(),
        presidingAuthorityRole: editAuthorityRole.trim(),
      });
      toast.success('Informações da conferência atualizadas com sucesso!');
      setEditConfSheetOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar conferência.';
      toast.error(msg);
    }
  };

  const handleDeleteConference = () => {
    if (!conferenceId || !canManage) return;
    try {
      deleteStakeConference(conferenceId);
      toast.success('Conferência excluída com sucesso.');
      router.push('/estaca/sumo/conferencias');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao excluir conferência.';
      toast.error(msg);
    }
  };

  const openAddSessionSheet = () => {
    if (!canManage) return;
    const year = conference?.year || new Date().getFullYear();
    const month = conference?.month || 11;
    const weekend = getDefaultConferenceWeekendDates(year, month);
    setNewSessionTitle('Sessão Geral');
    setNewSessionType('general_session');
    setNewSessionDate(weekend.sundayDate);
    setNewSessionTime('10:00');
    setNewSessionLocation('Capela da Sede da Estaca');
    setNewSessionConducting('');
    setNewSessionActivityTheme('');
    setAddSessionSheetOpen(true);
  };

  const handleCreateSession = () => {
    if (!canManage) return;
    if (!conferenceId || !newSessionTitle.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(newSessionDate)) {
      toast.error('Informe o título e uma data válida para a sessão.');
      return;
    }
    try {
      createStakeConferenceSession(conferenceId, {
        title: newSessionTitle.trim(),
        type: newSessionType,
        date: newSessionDate,
        startTime: newSessionTime,
        location: newSessionLocation.trim() || 'Capela da Sede da Estaca',
        conductingLeader: newSessionConducting.trim(),
        activityTheme:
          newSessionType === 'opening_event' ? newSessionActivityTheme.trim() : undefined,
        presidingAuthority: conference?.presidingAuthority,
        presidingAuthorityRole: conference?.presidingAuthorityRole,
      });
      toast.success('Sessão adicionada com sucesso!');
      setAddSessionSheetOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao adicionar sessão.';
      toast.error(msg);
    }
  };

  if (!mounted) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/conferencias" />
        </div>
        <RouteLoadingView title="Carregando conferência..." variant="detail" />
      </div>
    );
  }

  if (!conference) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/conferencias" />
        </div>
        <EmptyState
          icon="event_busy"
          title="Conferência não encontrada"
          description="Não foi possível localizar esta conferência da Estaca neste dispositivo."
          action={
            <PrimaryButton
              type="button"
              onClick={() => router.push('/estaca/sumo/conferencias')}
              iconLeft="arrow_back"
            >
              Voltar para Conferências
            </PrimaryButton>
          }
        />
      </div>
    );
  }

  const statusMeta =
    CONFERENCE_STATUS_META[conference.status] || CONFERENCE_STATUS_META.scheduled;
  const transmissionUnitsCount = transmissions.filter((t) => t.isTransmission).length;

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto min-w-0">
      {/* Botão Voltar */}
      <div className="pt-1">
        <BackButton href="/estaca/sumo/conferencias" />
      </div>

      {/* Topo com Título, Status e Botão de Edição */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-outline-variant/30">
        <div className="space-y-1.5 min-w-0">
          <StatusChip
            size="sm"
            variant={statusMeta.variant}
            icon={statusMeta.icon}
            label={statusMeta.label}
          />
          <h1 className="typography-headline text-on-surface">{conference.title}</h1>
        </div>

        {canManage && (
          <SecondaryButton
            type="button"
            onClick={openEditSheet}
            iconLeft="edit"
            className="text-xs sm:text-sm font-semibold w-full sm:w-auto shrink-0"
          >
            Editar conferência
          </SecondaryButton>
        )}
      </header>

      {/* Aviso discreto no modo consulta */}
      {!canManage && (
        <div
          role="status"
          className="flex items-start sm:items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-info-container text-on-info-container border border-info-border/70 text-xs font-medium"
        >
          <MaterialSymbol name="info" size={18} className="shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Visualização em modo consulta. Alterações na conferência e nas atas são feitas pela Presidência da Estaca ou Secretários.
          </span>
        </div>
      )}

      {/* Card 1: Tema, Escritura e Autoridade Presidente */}
      <section aria-label="Informações Principais">
        <Card className="p-4 sm:p-6 bg-surface border border-outline-variant/40 space-y-4">
          <div className="space-y-1.5">
            <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
              Tema da Conferência
            </span>
            {conference.theme ? (
              <p className="typography-title text-on-surface font-bold">
                &ldquo;{conference.theme}&rdquo;
              </p>
            ) : (
              <p className="typography-body-sm text-on-surface-variant italic">
                Nenhum tema cadastrado para esta conferência.
              </p>
            )}

            {conference.scripture && (
              <p className="text-xs sm:text-sm font-bold text-management flex items-center gap-1.5 pt-0.5">
                <MaterialSymbol name="menu_book" size={18} />
                <span>{conference.scripture}</span>
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-outline-variant/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                Autoridade Presidente
              </span>
              <p className="text-sm sm:text-base font-bold text-on-surface">
                {conference.presidingAuthority || 'Presidente da Estaca'}
              </p>
              {conference.presidingAuthorityRole && (
                <p className="text-xs font-semibold text-management">
                  {conference.presidingAuthorityRole}
                </p>
              )}
            </div>
          </div>
        </Card>
      </section>

      {/* Cards de Acesso Rápido: Confirmação de Presença, Frequência e Responsabilidades */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-0.5">
        {/* Card: Confirmação de Presença */}
        <Link
          href={`/estaca/sumo/conferencias/${conferenceId}/confirmacoes`}
          className="block group no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management rounded-2xl"
        >
          <Card className="p-3.5 sm:p-5 border border-outline-variant/40 bg-surface hover:border-management/40 hover:bg-surface-container-low/40 transition-all shadow-xs hover:shadow-sm cursor-pointer h-full flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <IconBadge icon="how_to_reg" variant="success" size="md" />
                <div className="min-w-0">
                  <h2 className="font-bold text-base text-on-surface group-hover:text-management transition-colors">
                    Confirmação de Presença
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Formulários e lista de confirmados
                  </p>
                </div>
              </div>
              <MaterialSymbol
                name="chevron_right"
                size={22}
                className="text-on-surface-variant group-hover:text-management group-hover:translate-x-0.5 transition-all shrink-0"
              />
            </div>

            <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-on-surface-variant">
              <span>
                {confirmationSummary.formsCount > 0
                  ? `${confirmationSummary.formsCount} ${confirmationSummary.formsCount === 1 ? 'formulário' : 'formulários'}`
                  : 'Total confirmado:'}
              </span>
              <span className="font-extrabold text-sm text-on-success-container tabular-nums">
                {confirmationSummary.responsesCount}{' '}
                {confirmationSummary.responsesCount === 1 ? 'pessoa' : 'pessoas'}
              </span>
            </div>
          </Card>
        </Link>

        {/* Card: Frequência das Sessões */}
        <Link
          href={`/estaca/sumo/conferencias/${conferenceId}/frequencia`}
          className="block group no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management rounded-2xl"
        >
          <Card className="p-3.5 sm:p-5 border border-outline-variant/40 bg-surface hover:border-management/40 hover:bg-surface-container-low/40 transition-all shadow-xs hover:shadow-sm cursor-pointer h-full flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <IconBadge icon="fact_check" variant="management" size="md" />
                <div className="min-w-0">
                  <h2 className="font-bold text-base text-on-surface group-hover:text-management transition-colors">
                    Frequência das Sessões
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Contagem numérica e adesivos coloridos
                  </p>
                </div>
              </div>
              <MaterialSymbol
                name="chevron_right"
                size={22}
                className="text-on-surface-variant group-hover:text-management group-hover:translate-x-0.5 transition-all shrink-0"
              />
            </div>

            <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-on-surface-variant">
              {(() => {
                const sessionSummaries = attendanceOverview?.sessions || [];
                const launchedSessionsCount = sessionSummaries.filter((s) => s.total > 0).length;
                const generalOverview = sessionSummaries.find(
                  (s) => s.session.type === 'general_session'
                );

                if (generalOverview && generalOverview.total > 0) {
                  return (
                    <>
                      <span>
                        {launchedSessionsCount > 1
                          ? `Sessão Geral (${launchedSessionsCount} sessões):`
                          : 'Sessão Geral:'}
                      </span>
                      <span className="font-extrabold text-sm text-management tabular-nums">
                        {generalOverview.total} presentes
                      </span>
                    </>
                  );
                }

                if (launchedSessionsCount > 0 && attendanceOverview) {
                  return (
                    <>
                      <span>
                        {launchedSessionsCount}{' '}
                        {launchedSessionsCount === 1 ? 'sessão lançada' : 'sessões lançadas'}:
                      </span>
                      <span className="font-extrabold text-sm text-management tabular-nums">
                        {attendanceOverview.total} registros
                      </span>
                    </>
                  );
                }

                return (
                  <>
                    <span>Total registrado:</span>
                    <span className="font-extrabold text-sm text-management tabular-nums">
                      0 presentes
                    </span>
                  </>
                );
              })()}
            </div>
          </Card>
        </Link>

        {/* Card: Responsabilidades e Designações */}
        <Link
          href={`/estaca/sumo/conferencias/${conferenceId}/responsabilidades`}
          className="block group no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management rounded-2xl"
        >
          <Card className="p-3.5 sm:p-5 border border-outline-variant/40 bg-surface hover:border-management/40 hover:bg-surface-container-low/40 transition-all shadow-xs hover:shadow-sm cursor-pointer h-full flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <IconBadge icon="assignment_ind" variant="primary" size="md" />
                <div className="min-w-0">
                  <h2 className="font-bold text-base text-on-surface group-hover:text-primary transition-colors">
                    Responsabilidades
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Sumo Conselho e transmissão
                  </p>
                </div>
              </div>
              <MaterialSymbol
                name="chevron_right"
                size={22}
                className="text-on-surface-variant group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0"
              />
            </div>

            <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between gap-2 text-xs font-semibold text-on-surface-variant">
              <span>Designações:</span>
              <span className="font-extrabold text-sm text-primary tabular-nums text-right">
                {assignedCount} de {assignments.length} designadas
                {transmissionUnitsCount > 0 ? ` · ${transmissionUnitsCount} capela(s)` : ''}
              </span>
            </div>
          </Card>
        </Link>
      </section>

      {/* Seção: Sessões da Conferência */}
      <section className="space-y-3 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="typography-title text-on-surface font-bold">
              Sessões e Programação
            </h2>
            <p className="typography-body-sm text-on-surface-variant">
              Toque em uma sessão para abrir a ata interativa, oradores e hinos.
            </p>
          </div>

          {canManage && (
            <PrimaryButton
              type="button"
              onClick={openAddSessionSheet}
              iconLeft="add"
              className="text-xs sm:text-sm font-semibold w-full sm:w-auto shrink-0"
            >
              Nova sessão
            </PrimaryButton>
          )}
        </div>

        {sessions.length === 0 ? (
          <EmptyState
            icon="calendar_month"
            title="Nenhuma sessão cadastrada"
            description="Adicione sessões para organizar os oradores, hinos e registrar as atas das reuniões."
            action={
              canManage ? (
                <PrimaryButton type="button" onClick={openAddSessionSheet} iconLeft="add">
                  Adicionar Primeira Sessão
                </PrimaryButton>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-3">
            {sessions.map((sess) => {
              const typeChip = getSessionTypeChipMeta(sess.type);
              const sessOverview = attendanceOverview?.sessions.find(
                (s) => s.session.id === sess.id
              );
              const sessTotal = sessOverview?.total || 0;
              const summaryMeta = getStakeConferenceSessionSummaryMeta(sess);

              let formattedDate = sess.date;
              try {
                const parsed = parseISO(sess.date);
                formattedDate = format(parsed, "EEEE, dd 'de' MMMM", { locale: ptBR });
                formattedDate =
                  formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
              } catch {
                // Fallback
              }

              return (
                <Link
                  key={sess.id}
                  href={`/estaca/sumo/conferencias/${conferenceId}/sessao/${sess.id}`}
                  className="block group no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management rounded-2xl"
                >
                  <Card className="p-4 sm:p-5 border border-outline-variant/40 bg-surface hover:border-management/40 hover:bg-surface-container-low/40 transition-all shadow-xs hover:shadow-sm cursor-pointer space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusChip
                            size="sm"
                            variant={typeChip.variant}
                            label={typeChip.label}
                          />
                          <span className="text-xs font-semibold text-on-surface-variant">
                            {formattedDate} {sess.startTime ? `· ${sess.startTime}` : ''}
                          </span>
                          {sessTotal > 0 && (
                            <StatusChip
                              size="sm"
                              variant="success"
                              icon="groups"
                              label={`${sessTotal} presentes`}
                            />
                          )}
                        </div>

                        <h3 className="text-base sm:text-lg font-bold text-on-surface group-hover:text-management transition-colors">
                          {sess.title}
                        </h3>
                      </div>

                      <div className="shrink-0 text-on-surface-variant group-hover:text-management group-hover:translate-x-0.5 transition-all">
                        <MaterialSymbol name="chevron_right" size={24} />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-on-surface-variant pt-2 border-t border-outline-variant/20">
                      {sess.location && (
                        <span className="flex items-center gap-1">
                          <MaterialSymbol name="location_on" size={16} />
                          <span>{sess.location}</span>
                        </span>
                      )}

                      {sess.conductingLeader && (
                        <span className="flex items-center gap-1">
                          <MaterialSymbol name="record_voice_over" size={16} />
                          <span>Dirigente: {sess.conductingLeader}</span>
                        </span>
                      )}

                      {summaryMeta.hasMinuteData && (
                        <span className="flex items-center gap-1 font-semibold text-on-success-container">
                          <MaterialSymbol name="description" size={16} />
                          <span>Ata preenchida</span>
                        </span>
                      )}

                      {summaryMeta.hymnsCount > 0 && (
                        <span className="flex items-center gap-1">
                          <MaterialSymbol name="music_note" size={16} />
                          <span>
                            {summaryMeta.hymnsCount}{' '}
                            {summaryMeta.hymnsCount === 1 ? 'hino' : 'hinos'}
                          </span>
                        </span>
                      )}

                      {summaryMeta.speakersCount > 0 && (
                        <span className="flex items-center gap-1">
                          <MaterialSymbol name="mic" size={16} />
                          <span>
                            {summaryMeta.speakersCount}{' '}
                            {summaryMeta.speakersCount === 1 ? 'orador' : 'oradores'}
                          </span>
                        </span>
                      )}
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* BOTTOM SHEET: EDITAR INFORMAÇÕES GERAIS DA CONFERÊNCIA */}
      {canManage && (
        <>
          <AppBottomSheet
            isOpen={editConfSheetOpen}
            onClose={() => setEditConfSheetOpen(false)}
            title="Editar Conferência"
            subtitle="Atualize dados gerais, status e autoridade presidente"
            actions={
              <>
                <SecondaryButton
                  type="button"
                  onClick={() => setEditConfSheetOpen(false)}
                  className="flex-1 sm:flex-initial"
                >
                  Cancelar
                </SecondaryButton>
                <PrimaryButton
                  type="button"
                  onClick={handleSaveConference}
                  className="flex-1 sm:flex-initial"
                >
                  Salvar Alterações
                </PrimaryButton>
              </>
            }
          >
            <div className="space-y-4">
              <Input
                label="Título da Conferência"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />

              <Select
                label="Status da Conferência"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as StakeConferenceStatus)}
                options={[
                  { value: 'scheduled', label: 'Planejada' },
                  { value: 'draft', label: 'Rascunho' },
                  { value: 'completed', label: 'Concluída' },
                  { value: 'canceled', label: 'Cancelada' },
                ]}
              />

              <Input
                label="Tema Principal"
                placeholder="Ex: Prosseguir com Firmeza em Cristo"
                value={editTheme}
                onChange={(e) => setEditTheme(e.target.value)}
              />

              <Input
                label="Escritura de Referência"
                placeholder="Ex: 2 Néfi 31:20"
                value={editScripture}
                onChange={(e) => setEditScripture(e.target.value)}
              />

              <Input
                label="Autoridade Presidente"
                placeholder="Ex: Élder Carlos A. Godoy"
                value={editAuthority}
                onChange={(e) => setEditAuthority(e.target.value)}
              />

              <Select
                label="Chamado"
                value={editAuthorityRole}
                onChange={(e) => setEditAuthorityRole(e.target.value)}
                options={CONFERENCE_AUTHORITY_ROLE_OPTIONS.map((role) => ({
                  value: role,
                  label: role,
                }))}
              />

              <div className="pt-3 border-t border-outline-variant/25">
                <button
                  type="button"
                  onClick={() => {
                    setEditConfSheetOpen(false);
                    setConfirmDeleteConfOpen(true);
                  }}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-error-container text-on-error-container border border-error-border/70 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
                >
                  <MaterialSymbol name="delete" size={18} />
                  <span>Excluir conferência</span>
                </button>
              </div>
            </div>
          </AppBottomSheet>

          {/* BOTTOM SHEET: ADICIONAR NOVA SESSÃO */}
          <AppBottomSheet
            isOpen={addSessionSheetOpen}
            onClose={() => setAddSessionSheetOpen(false)}
            title="Adicionar Sessão"
            subtitle="Configure horário, local e tipo da reunião"
            actions={
              <>
                <SecondaryButton
                  type="button"
                  onClick={() => setAddSessionSheetOpen(false)}
                  className="flex-1 sm:flex-initial"
                >
                  Cancelar
                </SecondaryButton>
                <PrimaryButton
                  type="button"
                  onClick={handleCreateSession}
                  className="flex-1 sm:flex-initial"
                >
                  Adicionar Sessão
                </PrimaryButton>
              </>
            }
          >
            <div className="space-y-4">
              <Input
                label="Nome da Sessão"
                placeholder="Ex: Sessão Geral, Sessão para Jovens"
                value={newSessionTitle}
                onChange={(e) => setNewSessionTitle(e.target.value)}
              />

              <Select
                label="Tipo de Sessão"
                value={newSessionType}
                onChange={(e) => {
                  const type = e.target.value as StakeConferenceSessionType;
                  setNewSessionType(type);
                  if (
                    !newSessionTitle ||
                    newSessionTitle === 'Sessão Geral' ||
                    newSessionTitle === 'Atividade de Abertura' ||
                    newSessionTitle === 'Sessão para Adultos' ||
                    newSessionTitle === 'Sessão de Liderança' ||
                    newSessionTitle === 'Sessão dos Jovens'
                  ) {
                    if (type === 'opening_event') setNewSessionTitle('Atividade de Abertura');
                    else if (type === 'general_session') setNewSessionTitle('Sessão Geral');
                    else if (type === 'adult_session') setNewSessionTitle('Sessão para Adultos');
                    else if (type === 'leadership_session')
                      setNewSessionTitle('Sessão de Liderança');
                    else if (type === 'youth_session') setNewSessionTitle('Sessão dos Jovens');
                  }

                  const year = conference?.year || new Date().getFullYear();
                  const month = conference?.month || 11;
                  const weekend = getDefaultConferenceWeekendDates(year, month);
                  const defaultDatesSet = new Set([
                    weekend.fridayDate,
                    weekend.saturdayDate,
                    weekend.sundayDate,
                  ]);
                  if (defaultDatesSet.has(newSessionDate)) {
                    const nextDate =
                      type === 'opening_event'
                        ? weekend.fridayDate
                        : type === 'general_session'
                        ? weekend.sundayDate
                        : weekend.saturdayDate;
                    setNewSessionDate(nextDate);
                  }
                }}
                options={[
                  { value: 'general_session', label: 'Sessão Geral (Domingo)' },
                  { value: 'adult_session', label: 'Sessão para Adultos (Sábado)' },
                  { value: 'leadership_session', label: 'Sessão de Liderança (Sábado)' },
                  { value: 'youth_session', label: 'Sessão dos Jovens (Sábado manhã)' },
                  { value: 'opening_event', label: 'Atividade de Abertura (Sexta)' },
                  { value: 'custom', label: 'Outra / Sessão Personalizada' },
                ]}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Data"
                  type="date"
                  value={newSessionDate}
                  onChange={(e) => setNewSessionDate(e.target.value)}
                />

                <Input
                  label="Horário de Início"
                  type="time"
                  value={newSessionTime}
                  onChange={(e) => setNewSessionTime(e.target.value)}
                />
              </div>

              <Input
                label="Local da Reunião"
                value={newSessionLocation}
                onChange={(e) => setNewSessionLocation(e.target.value)}
              />

              <Input
                label="Líder Dirigente"
                placeholder="Ex: Presidente da Estaca ou Conselheiro"
                value={newSessionConducting}
                onChange={(e) => setNewSessionConducting(e.target.value)}
              />

              {newSessionType === 'opening_event' && (
                <Input
                  label="Tema da Atividade (opcional)"
                  placeholder="Ex: Noite de Louvor e Testemunho dos Jovens"
                  value={newSessionActivityTheme}
                  onChange={(e) => setNewSessionActivityTheme(e.target.value)}
                />
              )}
            </div>
          </AppBottomSheet>

          {/* CONFIRMAÇÃO DE EXCLUSÃO DA CONFERÊNCIA */}
          <ConfirmDialog
            isOpen={confirmDeleteConfOpen}
            onCancel={() => setConfirmDeleteConfOpen(false)}
            onConfirm={handleDeleteConference}
            title="Excluir Conferência da Estaca"
            description="Tem certeza de que deseja excluir esta conferência? Todas as sessões, atas e contagens associadas serão removidas permanentemente."
            confirmText="Sim, excluir"
            cancelText="Voltar"
            isDestructive={true}
          />
        </>
      )}
    </div>
  );
}
