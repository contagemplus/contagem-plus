'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BackButton,
  Card,
  ConfirmDialog,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  toast,
} from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { db } from '@/lib/storage';
import {
  formatWeekdayDate,
  deleteMissionaryCoordinationMeeting,
  getUserMissionaryPermissions,
  isMissionaryDraftVisibleToUser,
} from '@/lib/services/stake-mission-coordination';
import {
  buildGuidedMeetingWhatsAppSummary,
  buildWhatsAppPeopleMetaForUnit,
  discardGuidedMeetingDraft,
  formatBrazilianDate,
  formatCovenantMilestoneSummary,
  formatMissionaryActionStatusLabel,
  formatMissionaryQuestionLabel,
} from '@/lib/services/missionary-guided-service';
import { copyToClipboard } from '@/lib/utils/clipboard';
import type { MissionaryCoordinationAction, MissionaryCoordinationMeeting, Unit } from '@/lib/types';

export interface MissionaryMeetingDetailViewProps {
  scopeMode: 'estaca' | 'unidade';
  stakeId: string;
  meetingId: string;
  fixedUnitId?: string;
  basePath: string;
}

export function MissionaryMeetingDetailView({
  scopeMode,
  stakeId,
  meetingId,
  fixedUnitId,
  basePath,
}: MissionaryMeetingDetailViewProps) {
  const router = useRouter();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();

  const [mounted, setMounted] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Carrega a reunião respeitando isolamento de unidade e privacidade de rascunho por conta
  const meeting: MissionaryCoordinationMeeting | undefined = useMemo(() => {
    void dbTick;
    if (!mounted || !meetingId) return undefined;
    const found = db.getMissionaryCoordinationMeeting(meetingId);
    if (!found) return undefined;
    if (scopeMode === 'unidade' && fixedUnitId && found.unitId !== fixedUnitId) {
      return undefined;
    }
    if (!isMissionaryDraftVisibleToUser(found, user)) {
      return undefined;
    }
    return found;
  }, [mounted, meetingId, scopeMode, fixedUnitId, user, dbTick]);

  // Carrega a unidade correspondente
  const unit: Unit | undefined = useMemo(() => {
    void dbTick;
    if (!meeting?.unitId) return undefined;
    return db.getUnit(meeting.unitId);
  }, [meeting?.unitId, dbTick]);

  // Permissões
  const permissions = useMemo(() => {
    void dbTick;
    if (!mounted || !stakeId) return { canViewAll: true, canEditAll: true, editableUnitIds: [] };
    return getUserMissionaryPermissions(user || null, stakeId);
  }, [mounted, stakeId, user, dbTick]);

  const canEdit = useMemo(() => {
    if (!meeting) return false;
    if (scopeMode === 'unidade') {
      return Boolean(fixedUnitId && meeting.unitId === fixedUnitId);
    }
    if (permissions.canEditAll) return true;
    return permissions.editableUnitIds.includes(meeting.unitId);
  }, [meeting, scopeMode, fixedUnitId, permissions]);

  // Ações vinculadas a esta reunião
  const createdActions: MissionaryCoordinationAction[] = useMemo(() => {
    void dbTick;
    if (!meeting || !stakeId) return [];
    const allActions = db.getMissionaryActions(stakeId, meeting.unitId);
    return allActions.filter(
      a => a.meetingId === meeting.id || meeting.newActionItemIds?.includes(a.id)
    );
  }, [meeting, stakeId, dbTick]);

  // Ações revisadas nesta reunião (com detalhes originais)
  const reviewedActionsWithDetails = useMemo(() => {
    void dbTick;
    if (!meeting?.reviewedActionUpdates || !stakeId) return [];
    const allActions = db.getMissionaryActions(stakeId, meeting.unitId);
    return meeting.reviewedActionUpdates.map(rev => {
      const original = allActions.find(a => a.id === rev.actionId);
      return {
        ...rev,
        originalAction: original,
      };
    });
  }, [meeting, stakeId, dbTick]);

  const handleConfirmDelete = () => {
    if (!stakeId || !meeting) return;
    try {
      if (meeting.isDraft) {
        discardGuidedMeetingDraft(stakeId, meeting.id, user);
      } else {
        deleteMissionaryCoordinationMeeting(stakeId, meeting.id, user);
      }
      setIsDeleteConfirmOpen(false);
      toast.success('Registro de reunião excluído com sucesso.');
      router.push(basePath);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao excluir reunião.');
    }
  };

  const handleCopySummary = async () => {
    if (!meeting) return;
    try {
      const eligiblePeople = buildWhatsAppPeopleMetaForUnit(meeting.unitId);
      const text = buildGuidedMeetingWhatsAppSummary({
        unitName: unit?.name || 'Unidade',
        date: meeting.date,
        discussions: meeting.discussions,
        eligiblePeople,
        newActions: createdActions,
        generalTopics: meeting.generalTopics,
        generalNotes: meeting.notes,
      });
      const copied = await copyToClipboard(text);
      if (copied) {
        toast.success('Plano de ação copiado para o WhatsApp!');
      } else {
        toast.error('Não foi possível copiar automaticamente.');
      }
    } catch {
      toast.error('Não foi possível copiar automaticamente.');
    }
  };

  if (!mounted) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-on-surface-variant">
        <MaterialSymbol name="progress_activity" size={32} className="animate-spin text-primary" />
        <p className="text-sm font-semibold">Carregando detalhes da reunião...</p>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto py-8">
        <BackButton href={basePath} />
        <Card className="p-8 text-center space-y-4 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest">
          <MaterialSymbol name="event_busy" size={48} className="text-on-surface-variant/50 mx-auto" />
          <div>
            <h2 className="text-xl font-bold text-on-surface">Reunião não encontrada</h2>
            <p className="text-sm text-on-surface-variant mt-1">
              O registro solicitado pode ter sido excluído, finalizado por outro líder ou pertence a outra conta.
            </p>
          </div>
          <div className="pt-2">
            <PrimaryButton
              onClick={() => router.push(basePath)}
              className="px-6 min-h-[44px] font-semibold text-sm"
            >
              Voltar para Coordenação Missionária
            </PrimaryButton>
          </div>
        </Card>
      </div>
    );
  }

  const displayDate = formatWeekdayDate(meeting.date) || meeting.date.split('-').reverse().join('/');
  const isDraft = Boolean(meeting.isDraft);
  const presentParticipants = meeting.participants?.filter(p => p.present) || [];
  const absentParticipants = meeting.participants?.filter(p => !p.present) || [];

  const renderProgressReportLabel = (val?: string) => {
    if (val === 'sim') return 'Sim, atualizado';
    if (val === 'nao') return 'Não atualizado';
    if (val === 'nao_se_aplica') return 'Não se aplica';
    return 'Não informado';
  };

  return (
    <div className="space-y-6 sm:space-y-8 max-w-4xl mx-auto pb-12" id="meeting-detail-container">
      {/* 1. Cabeçalho com Voltar e Ações */}
      <header className="space-y-3 pt-1">
        <BackButton href={basePath} />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <StatusChip size="sm" variant="primary" label={unit?.name || 'Unidade'} />
              <StatusChip
                size="sm"
                variant={isDraft ? 'warning' : 'success'}
                label={isDraft ? 'Rascunho em Edição' : 'Reunião Realizada'}
              />
              <StatusChip
                size="sm"
                variant={meeting.format === 'online' ? 'primary' : 'neutral'}
                label={meeting.format === 'online' ? 'Online' : 'Presencial'}
              />
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
              Ata de Coordenação Missionária
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              {meeting.weekNumber}ª semana · {displayDate} {meeting.time ? `às ${meeting.time}` : ''}
            </p>
          </div>

          {/* Botões de Ação */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <SecondaryButton
              iconLeft="content_copy"
              onClick={handleCopySummary}
              className="min-h-[44px] px-3.5 text-xs font-semibold"
            >
              Copiar plano
            </SecondaryButton>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setIsDeleteConfirmOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] rounded-xl border border-error-border bg-error-container/60 text-on-error-container hover:bg-error-container font-bold text-xs transition cursor-pointer select-none active:scale-95"
                  title="Excluir registro desta reunião"
                  aria-label="Excluir registro desta reunião"
                >
                  <MaterialSymbol name="delete" size={18} />
                  <span className="hidden sm:inline">Excluir</span>
                </button>

                <PrimaryButton
                  iconLeft={isDraft ? 'play_arrow' : 'edit'}
                  onClick={() =>
                    router.push(
                      `${basePath}/reuniao?unitId=${meeting.unitId}&meetingId=${meeting.id}`
                    )
                  }
                  className="px-4 min-h-[44px] text-xs sm:text-sm font-bold shadow-xs active:scale-95 cursor-pointer"
                >
                  {isDraft ? 'Continuar reunião' : 'Editar reunião'}
                </PrimaryButton>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 2. Informações Gerais da Reunião */}
      <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-4 rounded-2xl shadow-xs">
        <div className="pb-2 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="info" size={20} className="text-primary" />
            <h2 className="text-base sm:text-lg font-bold text-on-surface">Informações da Sessão</h2>
          </div>
          <span className="text-xs text-on-surface-variant font-medium">
            Registrado por: <strong>{meeting.createdBy || 'Liderança'}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
          <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25">
            <span className="text-xs text-on-surface-variant font-medium block">Data e Horário</span>
            <span className="font-bold text-on-surface text-sm sm:text-base mt-0.5 block">
              {displayDate}
            </span>
            <span className="text-xs text-on-surface-variant">
              {meeting.time ? `Início às ${meeting.time}` : 'Horário não informado'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25">
            <span className="text-xs text-on-surface-variant font-medium block">Semana e Unidade</span>
            <span className="font-bold text-on-surface text-sm sm:text-base mt-0.5 block">
              {unit?.name || 'Unidade'}
            </span>
            <span className="text-xs text-on-surface-variant">
              {meeting.weekNumber}ª semana do mês
            </span>
          </div>

          <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25">
            <span className="text-xs text-on-surface-variant font-medium block">Local / Transmissão</span>
            {meeting.format === 'online' && meeting.onlineLink ? (
              <div className="mt-0.5 space-y-1">
                <span className="font-bold text-primary block truncate text-xs">
                  Reunião Online
                </span>
                <a
                  href={meeting.onlineLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 min-h-[36px] text-xs text-primary hover:underline font-semibold"
                >
                  <MaterialSymbol name="open_in_new" size={14} />
                  <span>Acessar link</span>
                </a>
              </div>
            ) : meeting.location ? (
              <span className="font-bold text-on-surface block text-xs sm:text-sm mt-0.5 truncate">
                {meeting.location}
              </span>
            ) : (
              <span className="text-xs text-on-surface-variant italic mt-0.5 block">
                Presencial na capela
              </span>
            )}
          </div>
        </div>

        {/* Participantes */}
        <div className="pt-2 border-t border-outline-variant/20 space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
            Participantes ({presentParticipants.length} presentes)
          </span>

          {meeting.participants && meeting.participants.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {presentParticipants.map((p, idx) => (
                  <StatusChip
                    key={idx}
                    size="md"
                    variant="success"
                    icon="check_circle"
                    label={`${p.name}${p.callingTitle ? ` (${p.callingTitle})` : ''}`}
                  />
                ))}
              </div>

              {absentParticipants.length > 0 && (
                <div className="pt-1 space-y-1">
                  <span className="text-xs text-on-surface-variant font-medium block">
                    Ausentes:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {absentParticipants.map((p, idx) => (
                      <StatusChip
                        key={idx}
                        size="sm"
                        variant="neutral"
                        icon="cancel"
                        label={`${p.name}${p.callingTitle ? ` (${p.callingTitle})` : ''}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-on-surface-variant italic">
              Nenhum participante registrado individualmente.
            </p>
          )}
        </div>
      </Card>

      {/* 3. Pessoas Acompanhadas na Reunião */}
      <section aria-label="Pessoas Acompanhadas">
        <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-4 rounded-2xl shadow-xs">
          <div className="pb-2 border-b border-outline-variant/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MaterialSymbol name="group" size={20} className="text-primary" />
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Pessoas Acompanhadas ({meeting.discussions?.length || 0})
              </h2>
            </div>
            <p className="text-xs text-on-surface-variant hidden sm:block">
              Amigos da Igreja, Novos Membros e Membros Retornando
            </p>
          </div>

          {meeting.discussions && meeting.discussions.length > 0 ? (
            <div className="space-y-3">
              {meeting.discussions.map(disc => {
                const categoryChip =
                  disc.category === 'amigo'
                    ? { label: 'Amigo da Igreja', variant: 'friend' as const }
                    : disc.category === 'novo_membro'
                    ? { label: 'Novo Membro Batizado', variant: 'new-member' as const }
                    : { label: 'Retornando / Apoio', variant: 'attention' as const };

                return (
                  <div
                    key={disc.personId}
                    className="p-3.5 sm:p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-on-surface text-sm sm:text-base">
                          {disc.personName}
                        </span>
                        <StatusChip size="sm" variant={categoryChip.variant} label={categoryChip.label} />
                      </div>

                      <Link
                        href={`/unidade/membros/${disc.personId}/historico?unitId=${meeting.unitId}&returnUrl=${encodeURIComponent(
                          `${basePath}/reuniao/${meeting.id}`
                        )}`}
                        className="inline-flex items-center gap-1 min-h-[44px] px-2 -mx-2 rounded-xl text-xs font-bold text-primary hover:underline self-start sm:self-auto"
                      >
                        <MaterialSymbol name="history" size={16} />
                        <span>Ver histórico individual</span>
                      </Link>
                    </div>

                    {(() => {
                      const milestoneItems = formatCovenantMilestoneSummary(disc.covenantProgressPatch);
                      const answerEntries = Object.entries(disc.answers || {}).filter(([, val]) =>
                        Boolean(val && String(val).trim())
                      );
                      const hasFriendUpdates = Boolean(
                        disc.friendUpdates &&
                          (disc.friendUpdates.beingTaughtByMissionaries !== undefined ||
                            disc.friendUpdates.targetBaptismDate)
                      );

                      if (milestoneItems.length === 0 && answerEntries.length === 0 && !hasFriendUpdates) {
                        return !disc.notes ? (
                          <p className="text-xs text-on-surface-variant italic">
                            Sem respostas registradas para esta pessoa.
                          </p>
                        ) : null;
                      }

                      return (
                        <div className="space-y-2.5 pt-2 border-t border-outline-variant/20 text-xs">
                          {milestoneItems.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {milestoneItems.map(mItem => (
                                <div
                                  key={mItem.key}
                                  className="p-2.5 rounded-lg bg-surface border border-outline-variant/25 flex items-start justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <span className="font-semibold text-on-surface-variant block">
                                      {mItem.label}:
                                    </span>
                                    <span className="text-on-surface font-bold mt-0.5 block">
                                      {mItem.valueLabel}
                                    </span>
                                  </div>
                                  {mItem.isCompleted && (
                                    <MaterialSymbol
                                      name="check_circle"
                                      size={16}
                                      className="text-on-success-container shrink-0 mt-0.5"
                                    />
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {hasFriendUpdates && (
                            <div className="flex flex-wrap gap-1.5">
                              {disc.friendUpdates?.beingTaughtByMissionaries !== undefined && (
                                <StatusChip
                                  size="sm"
                                  variant={disc.friendUpdates.beingTaughtByMissionaries ? 'info' : 'neutral'}
                                  label={
                                    disc.friendUpdates.beingTaughtByMissionaries
                                      ? 'Sendo ensinado pelos missionários'
                                      : 'Sem ensino regular no momento'
                                  }
                                />
                              )}
                              {disc.friendUpdates?.targetBaptismDate && (
                                <StatusChip
                                  size="sm"
                                  variant="friend"
                                  label={`Meta batismal: ${formatBrazilianDate(disc.friendUpdates.targetBaptismDate)}`}
                                />
                              )}
                            </div>
                          )}

                          {answerEntries.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {answerEntries.map(([qKey, aValue]) => (
                                <div key={qKey} className="p-2.5 rounded-lg bg-surface border border-outline-variant/25">
                                  <span className="font-semibold text-on-surface-variant block">
                                    {formatMissionaryQuestionLabel(qKey)}:
                                  </span>
                                  <span className="text-on-surface font-bold mt-0.5 block">
                                    {String(aValue)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {disc.notes && (
                      <div className="p-2.5 rounded-lg bg-surface border border-outline-variant/25 text-xs">
                        <span className="font-semibold text-on-surface-variant block">Observações:</span>
                        <p className="text-on-surface mt-0.5 whitespace-pre-line">{disc.notes}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs sm:text-sm text-on-surface-variant italic py-2">
              Nenhuma pessoa registrada nas discussões desta reunião.
            </p>
          )}
        </Card>
      </section>

      {/* 4. Plano de Ação e Novas Designações Definidas */}
      <section aria-label="Plano de Ação">
        <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-4 rounded-2xl shadow-xs">
          <div className="pb-2 border-b border-outline-variant/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MaterialSymbol name="checklist" size={20} className="text-primary" />
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Plano de Ação Definido ({createdActions.length})
              </h2>
            </div>
            <p className="text-xs text-on-surface-variant hidden sm:block">
              Compromissos estabelecidos para a próxima semana
            </p>
          </div>

          {createdActions.length > 0 ? (
            <div className="space-y-2.5">
              {createdActions.map(action => {
                const formattedDate = action.dueDate ? formatBrazilianDate(action.dueDate) : action.when;

                return (
                  <div
                    key={action.id}
                    className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-on-surface text-sm sm:text-base">
                          {action.what}
                        </span>
                        {action.relatedPersonName && (
                          <StatusChip size="sm" variant="primary" label={`Para: ${action.relatedPersonName}`} />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
                        <span className="inline-flex items-center gap-1 font-medium text-on-surface">
                          <MaterialSymbol name="person" size={15} className="text-primary" />
                          <span>Responsável: <strong>{action.who}</strong></span>
                        </span>

                        {action.how && (
                          <span className="inline-flex items-center gap-1">
                            <MaterialSymbol name="handshake" size={15} className="text-primary" />
                            <span>Como: {action.how}</span>
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 font-semibold text-primary">
                          <MaterialSymbol name="event" size={15} />
                          <span>Prazo: {formattedDate}</span>
                        </span>
                      </div>
                    </div>

                    <StatusChip
                      size="md"
                      variant={
                        action.status === 'completed'
                          ? 'success'
                          : action.status === 'not_completed'
                          ? 'error'
                          : action.status === 'cancelled'
                          ? 'neutral'
                          : 'info'
                      }
                      label={formatMissionaryActionStatusLabel(action.status)}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs sm:text-sm text-on-surface-variant italic py-2">
              Nenhuma ação nova registrada nesta reunião.
            </p>
          )}
        </Card>
      </section>

      {/* 5. Revisão de Decisões Anteriores */}
      {reviewedActionsWithDetails.length > 0 && (
        <section aria-label="Compromissos Anteriores Revisados">
          <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-4 rounded-2xl shadow-xs">
            <div className="pb-2 border-b border-outline-variant/20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MaterialSymbol name="history" size={20} className="text-primary" />
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  Compromissos Anteriores Revisados ({reviewedActionsWithDetails.length})
                </h2>
              </div>
              <p className="text-xs text-on-surface-variant hidden sm:block">
                Acompanhamento das ações definidas em reuniões passadas
              </p>
            </div>

            <div className="space-y-2.5">
              {reviewedActionsWithDetails.map((rev, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm"
                >
                  <div>
                    <span className="font-bold text-on-surface text-sm block">
                      {rev.originalAction?.what || 'Ação anterior'}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      Responsável: {rev.originalAction?.who || 'Não informado'}
                      {rev.originalAction?.relatedPersonName && ` · Pessoa: ${rev.originalAction.relatedPersonName}`}
                    </span>
                    {rev.notes && (
                      <p className="text-xs text-on-surface bg-surface p-2 rounded-lg border border-outline-variant/20 mt-1.5 italic">
                        &ldquo;{rev.notes}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0 flex-wrap">
                    <StatusChip
                      size="sm"
                      variant={rev.status === 'completed' ? 'success' : rev.status === 'not_completed' ? 'error' : 'neutral'}
                      label={`Status: ${formatMissionaryActionStatusLabel(rev.status)}`}
                    />
                    {rev.outcome && (
                      <StatusChip
                        size="sm"
                        variant={
                          rev.outcome === 'achieved'
                            ? 'success'
                            : rev.outcome === 'change_approach'
                            ? 'warning'
                            : 'info'
                        }
                        label={
                          rev.outcome === 'achieved'
                            ? 'Objetivo alcançado'
                            : rev.outcome === 'needs_follow_up'
                            ? 'Precisa continuar'
                            : rev.outcome === 'change_approach'
                            ? 'Mudar abordagem'
                            : 'A avaliar'
                        }
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </section>
      )}

      {/* 6. Pautas Gerais e Deliberações */}
      {meeting.generalTopics && (
        <section aria-label="Pautas Gerais">
          <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-4 rounded-2xl shadow-xs">
            <div className="pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <MaterialSymbol name="forum" size={20} className="text-primary" />
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  Amar, Compartilhar, Convidar e Alinhamentos
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 flex items-center justify-between gap-2">
                <span className="font-semibold text-on-surface-variant">Relatório no Caminho do Convênio:</span>
                <span className="font-bold text-on-surface text-right">
                  {renderProgressReportLabel(meeting.generalTopics.progressReportUpdated)}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 flex items-center justify-between gap-2">
                <span className="font-semibold text-on-surface-variant">Novas Indicações Missionárias:</span>
                <span className="font-bold text-on-surface">
                  {meeting.generalTopics.newReferrals === 'sim' ? 'Sim' : 'Não'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 flex items-center justify-between gap-2">
                <span className="font-semibold text-on-surface-variant">Visitação e Convites:</span>
                <span className="font-bold text-on-surface">
                  {meeting.generalTopics.visitingOpportunities === 'sim' ? 'Sim' : 'Não'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 flex items-center justify-between gap-2">
                <span className="font-semibold text-on-surface-variant">Participação dos Jovens:</span>
                <span className="font-bold text-on-surface">
                  {meeting.generalTopics.youthInvolvement === 'sim' ? 'Sim' : 'Não'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 flex items-center justify-between gap-2">
                <span className="font-semibold text-on-surface-variant">Conselho da Ala:</span>
                <span className="font-bold text-on-surface">
                  {meeting.generalTopics.wardCouncilMatters === 'sim' ? 'Sim' : 'Não'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 flex items-center justify-between gap-2">
                <span className="font-semibold text-on-surface-variant">Apoio da Estaca Solicitado:</span>
                <StatusChip
                  size="sm"
                  variant={meeting.generalTopics.stakeSupportNeeded === 'sim' ? 'warning' : 'neutral'}
                  label={meeting.generalTopics.stakeSupportNeeded === 'sim' ? 'Sim, solicitado' : 'Não'}
                />
              </div>
            </div>

            {meeting.generalTopics.wardCouncilMatters === 'sim' && (
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 text-xs">
                <strong className="font-semibold text-on-surface-variant block mb-1">
                  Assuntos para Levar ao Conselho da Ala:
                </strong>
                <p className="text-on-surface whitespace-pre-line">
                  {meeting.generalTopics.wardCouncilMattersDetail || 'Encaminhado ao Conselho da Ala.'}
                </p>
              </div>
            )}

            {meeting.generalTopics.stakeSupportNeeded === 'sim' && (
              <div className="p-3 rounded-xl bg-primary-container border border-primary/25 text-on-primary-container text-xs">
                <strong className="font-bold block mb-1">
                  Detalhes do Apoio da Estaca Solicitado:
                </strong>
                <p className="whitespace-pre-line">
                  {meeting.generalTopics.stakeSupportNeededDetail || 'Solicitação de apoio ou treinamento da liderança da Estaca.'}
                </p>
              </div>
            )}
          </Card>
        </section>
      )}

      {/* 7. Anotações Gerais da Reunião */}
      {meeting.notes && (
        <section aria-label="Anotações Gerais">
          <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-3 rounded-2xl shadow-xs">
            <div className="pb-2 border-b border-outline-variant/20 flex items-center gap-2">
              <MaterialSymbol name="notes" size={20} className="text-primary" />
              <h2 className="text-base sm:text-lg font-bold text-on-surface">Anotações Gerais da Reunião</h2>
            </div>
            <p className="text-xs sm:text-sm text-on-surface whitespace-pre-line bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/25 leading-relaxed">
              {meeting.notes}
            </p>
          </Card>
        </section>
      )}

      <ConfirmDialog
        isOpen={isDeleteConfirmOpen}
        title="Excluir registro desta reunião?"
        description="Esta ação removerá permanentemente o registro desta reunião de coordenação missionária."
        confirmText="Excluir reunião"
        cancelText="Cancelar"
        isDestructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setIsDeleteConfirmOpen(false)}
      />
    </div>
  );
}
