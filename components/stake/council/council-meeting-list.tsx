'use client';

import React from 'react';
import {
  AppAccordion,
  Card,
  EmptyState,
  MaterialSymbol,
  StatusChip,
  TextButton,
} from '@/components/design-system';
import type { StakeCouncilMeeting, StakeCouncilMeetingStatus, Unit } from '@/lib/types';
import { formatMeetingDateDisplay } from '@/lib/services/stake-summary';
import { formatAnnouncementUnits, getDayOfWeekName } from '@/lib/services/stake-council';
import { FormattedTextView } from './formatted-text-view';

interface CouncilMeetingListProps {
  title: string;
  hideHeader?: boolean;
  meetings: StakeCouncilMeeting[];
  emptyTitle?: string;
  emptyDescription?: string;
  operational?: boolean;
  canManage?: boolean;
  onEdit?: (meeting: StakeCouncilMeeting) => void;
  onComplete?: (meeting: StakeCouncilMeeting) => void;
  onCancel?: (meeting: StakeCouncilMeeting) => void;
  onOpenMinute?: (meeting: StakeCouncilMeeting) => void;
  attendeeNamesMap?: Record<string, string>;
  units?: Unit[];
}

const statusPresentation: Record<StakeCouncilMeetingStatus, {
  label: string;
  variant: 'info' | 'success' | 'neutral';
}> = {
  scheduled: { label: 'Agendada', variant: 'info' },
  completed: { label: 'Concluída', variant: 'success' },
  canceled: { label: 'Cancelada', variant: 'neutral' },
};

export function meetingStatusLabel(status: StakeCouncilMeetingStatus): string {
  return statusPresentation[status].label;
}

function topicsLabel(count: number): string {
  return count === 1 ? '1 assunto' : `${count} assuntos`;
}

function formatMeetingFormatLabel(meeting: StakeCouncilMeeting): string {
  if (meeting.meetingFormat === 'online') return 'Online';
  if (meeting.meetingFormat === 'in_person') return 'Presencial';
  if (meeting.onlineUrl && !meeting.location) return 'Online';
  return 'Presencial';
}

/**
 * Card expansível de Reunião Histórica (Concluída).
 * Exibe data, formato, assuntos tratados, mensagem espiritual, direcionamentos,
 * apoios, desobrigações e participantes de forma institucional.
 * Oculta completamente quaisquer blocos que não possuam dados registrados.
 */
function HistoricalMeetingCard({
  meeting,
  canManage = false,
  onOpenMinute,
  onComplete,
  attendeeNamesMap,
  units,
}: {
  meeting: StakeCouncilMeeting;
  canManage?: boolean;
  onOpenMinute?: (meeting: StakeCouncilMeeting) => void;
  onComplete?: (meeting: StakeCouncilMeeting) => void;
  attendeeNamesMap?: Record<string, string>;
  units?: Unit[];
}) {
  const dayOfWeek = getDayOfWeekName(meeting.date);
  const formatLabel = formatMeetingFormatLabel(meeting);
  const topicsCount =
    meeting.minuteTopics?.length || meeting.agendaTopics?.length || 0;
  const attendeesCount = meeting.attendeeMemberIds?.length || 0;
  const sustainedCount = meeting.callingsSustained?.length || 0;
  const releasedCount = meeting.callingsReleased?.length || 0;

  const hasLeadershipOrPrayers = Boolean(
    meeting.presidedBy || meeting.conductedBy || meeting.firstPrayer || meeting.closingPrayer
  );
  const hasSpiritualMessage = Boolean(
    meeting.spiritualMessage || meeting.spiritualMessageSpeaker
  );
  const hasMinuteTopics = Boolean(
    meeting.minuteTopics && meeting.minuteTopics.length > 0
  );
  const hasAgendaTopics = Boolean(
    meeting.agendaTopics && meeting.agendaTopics.length > 0
  );
  const hasTopics = hasMinuteTopics || hasAgendaTopics;
  const hasSustained = Boolean(
    meeting.callingsSustained && meeting.callingsSustained.length > 0
  );
  const hasReleased = Boolean(
    meeting.callingsReleased && meeting.callingsReleased.length > 0
  );
  const hasCallings = hasSustained || hasReleased;
  const hasAttendees = Boolean(
    meeting.attendeeMemberIds && meeting.attendeeMemberIds.length > 0
  );
  const hasAnnouncements = Boolean(
    meeting.announcements && meeting.announcements.some((a) => a.trim())
  );
  const hasNotes = Boolean(meeting.notes?.trim());

  return (
    <AppAccordion
      className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest"
      headerClassName="p-4 sm:p-5 items-start"
      bodyClassName="p-4 sm:p-6 space-y-6 bg-surface-container-lowest border-t border-outline-variant/30"
      leading={
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-management/10 text-management mt-0.5">
          <MaterialSymbol name="history_edu" size={22} />
        </span>
      }
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-on-surface text-base">
            {formatMeetingDateDisplay(meeting.date)}
            {meeting.time ? ` · ${meeting.time}` : ''}
          </span>
          <StatusChip label={formatLabel} variant={formatLabel === 'Online' ? 'info' : 'neutral'} />
          {meeting.status === 'completed' ? (
            <StatusChip label="Concluída" variant="success" />
          ) : meeting.status === 'scheduled' ? (
            <StatusChip label="Data transcorrida" variant="warning" />
          ) : (
            <StatusChip label="Cancelada" variant="error" />
          )}
        </span>
      }
      subtitle={
        <span className="block space-y-2 mt-0.5">
          <span className="block text-xs text-on-surface-variant font-medium uppercase tracking-wide">
            {dayOfWeek}
            {meeting.location ? ` · ${meeting.location}` : meeting.onlineUrl ? ' · Reunião Online' : ''}
          </span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
            {topicsCount > 0 && (
              <span className="inline-flex items-center gap-1 font-medium">
                <MaterialSymbol name="format_list_bulleted" size={15} />
                {topicsLabel(topicsCount)}
              </span>
            )}
            {attendeesCount > 0 && (
              <span className="inline-flex items-center gap-1 font-medium">
                <MaterialSymbol name="group" size={15} />
                {attendeesCount} {attendeesCount === 1 ? 'presente' : 'presentes'}
              </span>
            )}
            {sustainedCount > 0 && (
              <span className="inline-flex items-center gap-1 text-management font-semibold">
                <MaterialSymbol name="how_to_reg" size={15} />
                {sustainedCount} {sustainedCount === 1 ? 'apoio' : 'apoios'}
              </span>
            )}
            {releasedCount > 0 && (
              <span className="inline-flex items-center gap-1 text-on-surface-variant font-medium">
                <MaterialSymbol name="person_remove" size={15} />
                {releasedCount} {releasedCount === 1 ? 'desobrigação' : 'desobrigações'}
              </span>
            )}
          </span>
        </span>
      }
      badge={
        <span className="text-xs font-semibold text-management hidden sm:inline">
          Ata
        </span>
      }
    >
      {/* Conteúdo Expansível da Reunião Concluída */}
      <div className="space-y-6">
        {/* 1. Liderança e Orações (oculto completamente se nada foi informado) */}
        {hasLeadershipOrPrayers && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="badge" size={16} />
              Liderança e orações
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm bg-surface-container-low p-3.5 rounded-xl">
              {meeting.presidedBy && (
                <div>
                  <span className="text-on-surface-variant font-medium">Presidiu: </span>
                  <span className="font-semibold text-on-surface">{meeting.presidedBy}</span>
                </div>
              )}
              {meeting.conductedBy && (
                <div>
                  <span className="text-on-surface-variant font-medium">Dirigiu: </span>
                  <span className="font-semibold text-on-surface">{meeting.conductedBy}</span>
                </div>
              )}
              {meeting.firstPrayer && (
                <div>
                  <span className="text-on-surface-variant font-medium">Orou na abertura: </span>
                  <span className="font-semibold text-on-surface">{meeting.firstPrayer}</span>
                </div>
              )}
              {meeting.closingPrayer && (
                <div>
                  <span className="text-on-surface-variant font-medium">Orou no encerramento: </span>
                  <span className="font-semibold text-on-surface">{meeting.closingPrayer}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. Mensagem Espiritual (oculto completamente se não houver mensagem) */}
        {hasSpiritualMessage && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="auto_stories" size={16} />
              Mensagem Espiritual
            </h4>
            <div className="bg-surface-container-low p-3.5 rounded-xl space-y-1.5 text-xs sm:text-sm">
              {meeting.spiritualMessageSpeaker && (
                <p className="font-bold text-on-surface">
                  Compartilhada por: {meeting.spiritualMessageSpeaker}
                </p>
              )}
              {meeting.spiritualMessage && (
                <FormattedTextView
                  text={meeting.spiritualMessage}
                  className="text-xs sm:text-sm text-on-surface-variant"
                />
              )}
            </div>
          </div>
        )}

        {/* 3. Assuntos Tratados & Direcionamentos (oculto completamente se vazio) */}
        {hasTopics && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="subject" size={16} />
              Assuntos tratados e direcionamentos
            </h4>

            {hasMinuteTopics ? (
              <div className="space-y-3">
                {meeting.minuteTopics!.map((topic, index) => (
                  <div
                    key={`min-topic-${index}`}
                    className="border border-outline-variant/30 rounded-xl p-3.5 sm:p-4 bg-surface-container-low space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-management text-[11px] font-bold text-on-primary mt-0.5">
                        {index + 1}
                      </span>
                      <h5 className="font-bold text-sm sm:text-base text-on-surface">
                        {topic.title}
                      </h5>
                    </div>

                    {topic.discussion && (
                      <div className="pl-7 space-y-1">
                        <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                          Discussão realizada:
                        </span>
                        <FormattedTextView
                          text={topic.discussion}
                          className="text-xs sm:text-sm text-on-surface"
                        />
                      </div>
                    )}

                    {topic.direction && (
                      <div className="ml-7 rounded-xl bg-management/5 border border-management/20 p-3 space-y-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1">
                          <MaterialSymbol name="flag" size={15} />
                          Direcionamento definido pelo conselho:
                        </span>
                        <FormattedTextView
                          text={topic.direction}
                          className="text-xs sm:text-sm text-on-surface font-medium"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <ul className="space-y-1.5 rounded-xl bg-surface-container-low p-3.5 text-sm">
                {meeting.agendaTopics!.map((topic, index) => (
                  <li key={`agenda-${index}`} className="flex items-start gap-2 text-on-surface">
                    <span className="font-semibold text-management">{index + 1}.</span>
                    <span>{topic}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* 4. Chamados Tratados: Apoios e Desobrigações (oculta blocos vazios) */}
        {hasCallings && (
          <div className="space-y-3 pt-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="supervised_user_circle" size={16} />
              Chamados tratados na reunião
            </h4>

            <div className={`grid gap-4 ${hasSustained && hasReleased ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
              {/* Bloco de Apoios (só exibe se houver apoios) */}
              {hasSustained && (
                <div className="rounded-xl border border-outline-variant/30 p-3.5 bg-surface-container-low space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1">
                    <MaterialSymbol name="how_to_reg" size={16} />
                    Apoios ({meeting.callingsSustained!.length})
                  </span>
                  <ul className="space-y-2 pt-1">
                    {meeting.callingsSustained!.map((calling, i) => {
                      const allUnitNames = units?.map((u) => u.name) || [];
                      const ann = formatAnnouncementUnits(calling.targetUnitNames, allUnitNames);
                      return (
                        <li
                          key={`calling-sustained-${i}`}
                          className="p-2.5 rounded-lg bg-surface border border-outline-variant/20 text-xs sm:text-sm space-y-1.5"
                        >
                          <p className="font-bold text-on-surface">{calling.personName}</p>
                          <p className="text-on-surface-variant font-medium">
                            {calling.callingName}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-xs px-2 py-0.5 rounded bg-management/10 text-management font-semibold">
                              {calling.type === 'unit'
                                ? calling.unitName || 'Unidade'
                                : 'Estaca'}
                            </span>
                            {calling.responsibleLeaderName && (
                              <span className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                Designação: {calling.responsibleLeaderName}
                              </span>
                            )}
                            {ann && (
                              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-md bg-warning-container text-on-warning-container border border-warning-border font-medium shadow-2xs">
                                <MaterialSymbol name="campaign" size={13} className="text-on-warning-container shrink-0" />
                                <span>
                                  {ann.prefix}
                                  <strong className="font-bold text-on-warning-container">{ann.body}</strong>
                                </span>
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Bloco de Desobrigações (só exibe se houver desobrigações) */}
              {hasReleased && (
                <div className="rounded-xl border border-outline-variant/30 p-3.5 bg-surface-container-low space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1">
                    <MaterialSymbol name="person_remove" size={16} />
                    Desobrigações ({meeting.callingsReleased!.length})
                  </span>
                  <ul className="space-y-2 pt-1">
                    {meeting.callingsReleased!.map((calling, i) => {
                      const allUnitNames = units?.map((u) => u.name) || [];
                      const ann = formatAnnouncementUnits(calling.targetUnitNames, allUnitNames);
                      return (
                        <li
                          key={`calling-released-${i}`}
                          className="p-2.5 rounded-lg bg-surface border border-outline-variant/20 text-xs sm:text-sm space-y-1.5"
                        >
                          <p className="font-bold text-on-surface">{calling.personName}</p>
                          <p className="text-on-surface-variant font-medium">
                            {calling.callingName}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-xs px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-semibold">
                              {calling.type === 'unit'
                                ? calling.unitName || 'Unidade'
                                : 'Estaca'}
                            </span>
                            {ann && (
                              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-md bg-warning-container text-on-warning-container border border-warning-border font-medium shadow-2xs">
                                <MaterialSymbol name="campaign" size={13} className="text-on-warning-container shrink-0" />
                                <span>
                                  {ann.prefix}
                                  <strong className="font-bold text-on-warning-container">{ann.body}</strong>
                                </span>
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 5. Participantes da Reunião (só exibe se houver participantes) */}
        {hasAttendees && (
          <div className="space-y-2 pt-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="group" size={16} />
              Líderes presentes ({meeting.attendeeMemberIds!.length})
            </h4>
            <div className="flex flex-wrap gap-2 pt-1">
              {meeting.attendeeMemberIds!.map((memberId, i) => {
                const resolvedName = attendeeNamesMap?.[memberId] || memberId;
                return (
                  <span
                    key={`attendee-${i}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface-container-low text-on-surface border border-outline-variant/30"
                  >
                    <MaterialSymbol name="check_circle" size={14} className="text-on-success-container" />
                    {resolvedName}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* 6. Anúncios e Notas (somente quando preenchidos) */}
        {hasAnnouncements && (
          <div className="space-y-2 pt-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="campaign" size={16} />
              Anúncios da Estaca
            </h4>
            <div className="bg-surface-container-low p-3.5 rounded-xl space-y-2">
              {meeting.announcements!.filter((a) => a.trim()).map((item, idx) => (
                <FormattedTextView
                  key={`hist-ann-${idx}`}
                  text={item}
                  className="text-xs sm:text-sm text-on-surface"
                />
              ))}
            </div>
          </div>
        )}

        {hasNotes && (
          <div className="space-y-2 pt-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
              <MaterialSymbol name="notes" size={16} />
              Anotações gerais
            </h4>
            <div className="bg-surface-container-low p-3.5 rounded-xl">
              <FormattedTextView
                text={meeting.notes}
                className="text-xs sm:text-sm text-on-surface-variant"
              />
            </div>
          </div>
        )}

        {/* 7. Ações do histórico */}
        {(onOpenMinute || (canManage && meeting.status === 'scheduled' && onComplete)) && (
          <div className="pt-3 border-t border-outline-variant/30 flex flex-wrap items-center justify-end gap-2">
            {canManage && meeting.status === 'scheduled' && onComplete && (
              <TextButton
                className="min-h-[40px] text-on-success-container"
                onClick={() => onComplete(meeting)}
              >
                Finalizar reunião
              </TextButton>
            )}
            {onOpenMinute && (
              <TextButton className="min-h-[40px]" onClick={() => onOpenMinute(meeting)}>
                {meeting.status === 'scheduled'
                  ? canManage ? 'Preencher ata pendente' : 'Ver ata'
                  : canManage ? 'Editar ata desta reunião' : 'Ver ata completa'}
              </TextButton>
            )}
          </div>
        )}
      </div>
    </AppAccordion>
  );
}

export function CouncilMeetingList({
  title,
  hideHeader = false,
  meetings,
  emptyTitle = 'Nenhuma reunião encontrada',
  emptyDescription = 'Não há reuniões nesta categoria.',
  operational = false,
  canManage = true,
  onEdit,
  onComplete,
  onCancel,
  onOpenMinute,
  attendeeNamesMap,
  units,
}: CouncilMeetingListProps) {
  const isHistoryList = title.toLowerCase().includes('histórico');

  return (
    <section aria-label={title} className="space-y-3">
      {!hideHeader && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-on-surface">{title}</h2>
          <span className="text-xs text-on-surface-variant">{meetings.length}</span>
        </div>
      )}

      {meetings.length === 0 ? (
        <EmptyState icon="event_busy" title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="space-y-3">
          {meetings.map(meeting => {
            // Na lista de histórico, usa o card expansível detalhado (concluídas, transcorridas e canceladas)
            if (isHistoryList) {
              return (
                <HistoricalMeetingCard
                  key={meeting.id}
                  meeting={meeting}
                  canManage={canManage}
                  onOpenMinute={onOpenMinute}
                  onComplete={onComplete}
                  attendeeNamesMap={attendeeNamesMap}
                  units={units}
                />
              );
            }

            // Para reuniões agendadas ou canceladas, mantém a estrutura original com compatibilidade total
            const presentation = statusPresentation[meeting.status];
            const topicsCount =
              meeting.agendaTopics?.length || meeting.minuteTopics?.length || 0;
            const attendeesCount = meeting.attendeeMemberIds?.length || 0;
            return (
              <Card key={meeting.id} className="p-4 sm:p-5 border border-outline-variant/30 space-y-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-management/10 text-management">
                    <MaterialSymbol name="calendar_month" size={21} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-on-surface">
                        {formatMeetingDateDisplay(meeting.date)}
                        {meeting.time ? ` · ${meeting.time}` : ''}
                      </h3>
                      <StatusChip label={presentation.label} variant={presentation.variant} />
                    </div>
                    {(meeting.location || meeting.onlineUrl) && (
                      <p className="mt-1 text-sm text-on-surface-variant break-words">
                        {meeting.location || 'Reunião online'}
                        {meeting.onlineUrl ? ` · ${meeting.onlineUrl}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5">
                    <MaterialSymbol name="format_list_bulleted" size={17} />
                    {topicsLabel(topicsCount)}
                  </span>
                  {attendeesCount > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <MaterialSymbol name="group" size={17} />
                      {attendeesCount} {attendeesCount === 1 ? 'participante' : 'participantes'}
                    </span>
                  )}
                </div>

                {meeting.agendaTopics && meeting.agendaTopics.length > 0 && (
                  <ul className="space-y-1.5 rounded-xl bg-surface-container-low p-3">
                    {meeting.agendaTopics.map((topic, index) => (
                      <li key={`${meeting.id}-topic-${index}`} className="flex items-start gap-2 text-sm text-on-surface">
                        <span className="font-semibold text-management">{index + 1}.</span>
                        <span className="break-words">{topic}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {operational && canManage && meeting.status === 'scheduled' && (
                  <div className="flex flex-wrap justify-end gap-1.5 border-t border-outline-variant/20 pt-2">
                    <TextButton className="min-h-[40px]" onClick={() => onEdit?.(meeting)}>Editar</TextButton>
                    {onOpenMinute && (
                      <TextButton className="min-h-[40px]" onClick={() => onOpenMinute(meeting)}>Preencher ata</TextButton>
                    )}
                    <TextButton className="min-h-[40px]" onClick={() => onComplete?.(meeting)}>Finalizar</TextButton>
                    <TextButton className="min-h-[40px] text-error" onClick={() => onCancel?.(meeting)}>
                      Cancelar reunião
                    </TextButton>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
