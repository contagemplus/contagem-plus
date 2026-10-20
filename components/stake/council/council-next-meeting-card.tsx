'use client';

import React, { useState } from 'react';
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  toast,
} from '@/components/design-system';
import type { StakeCouncilMeeting } from '@/lib/types';
import { formatMeetingDateDisplay } from '@/lib/services/stake-summary';
import { getDayOfWeekName } from '@/lib/services/stake-council';
import { meetingStatusLabel } from './council-meeting-list';
import { copyToClipboard } from '@/lib/utils';

interface CouncilNextMeetingCardProps {
  meeting: StakeCouncilMeeting;
  canManage?: boolean;
  onEdit: (meeting: StakeCouncilMeeting) => void;
  onOpenMinute?: (meeting: StakeCouncilMeeting) => void;
}

export function CouncilNextMeetingCard({
  meeting,
  canManage = true,
  onEdit,
  onOpenMinute,
}: CouncilNextMeetingCardProps) {
  const [copied, setCopied] = useState(false);

  const isOnline =
    meeting.meetingFormat === 'online' ||
    Boolean(meeting.onlineUrl && !meeting.location);
  const dayOfWeek = getDayOfWeekName(meeting.date);
  const displayDate = formatMeetingDateDisplay(meeting.date);

  const topics = meeting.agendaTopics && meeting.agendaTopics.length > 0
    ? meeting.agendaTopics
    : meeting.minuteTopics && meeting.minuteTopics.length > 0
    ? meeting.minuteTopics.map(t => t.title)
    : [];

  const handleCopyInvite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const currentHour = new Date().getHours();
    let greeting = 'Prezados irmãos, seguem as informações da nossa próxima reunião:';
    if (currentHour >= 12 && currentHour < 18) {
      greeting = 'Boa tarde, queridos irmãos. Seguem as informações da nossa reunião:';
    } else if (currentHour >= 18 || currentHour < 5) {
      greeting = 'Boa noite, queridos irmãos. Seguem as informações da nossa reunião:';
    } else {
      greeting = 'Bom dia, queridos irmãos. Seguem as informações da nossa reunião:';
    }

    const time = meeting.time || '06:30';
    const link = meeting.onlineUrl?.trim() || 'Link será disponibilizado pela Presidência';

    const rawTopics = topics.length > 0
      ? topics
      : ['Alinhamentos gerais da Estaca', 'Deliberações do Sumo Conselho'];

    const formattedTopics = rawTopics
      .map((t, idx) => `${idx + 1}. ${t}`)
      .join('\n');

    let text = `${greeting}

📋 *REUNIÃO DO SUMO CONSELHO*

📅 *Data:* ${displayDate} (${dayOfWeek})
⏰ *Horário:* ${time}`;

    if (isOnline || meeting.onlineUrl) {
      text += `\n📍 *Formato:* Online\n🔗 *Link da Transmissão:*\n${link}`;
    } else if (meeting.location) {
      text += `\n📍 *Local:* ${meeting.location}`;
    }

    text += `\n\n📌 *Assuntos Planejados:*\n${formattedTopics}\n\nContamos com a pontualidade e presença de todos!`;

    try {
      const success = await copyToClipboard(text);
      if (success) {
        setCopied(true);
        toast.success('Mensagem da reunião copiada para a área de transferência!');
        setTimeout(() => setCopied(false), 2500);
      } else {
        toast.error('Erro ao copiar mensagem.');
      }
    } catch {
      toast.error('Erro ao copiar mensagem.');
    }
  };

  return (
    <Card className="p-4 sm:p-6 border border-management/20 bg-surface-container-lowest space-y-4">
      {/* Topo: Header com título, chip de formato e botão Copiar integrado */}
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant/20 pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold uppercase tracking-wider text-management">
            Próximo Sumo Conselho
          </span>
          <StatusChip
            label={isOnline ? 'Online' : 'Presencial'}
            variant={isOnline ? 'info' : 'neutral'}
          />
        </div>

        <button
          type="button"
          onClick={handleCopyInvite}
          title="Copiar mensagem da reunião"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-surface-container-low hover:bg-surface-container-high text-management border border-outline-variant/30 transition shadow-2xs active:scale-95 cursor-pointer shrink-0"
        >
          <MaterialSymbol
            name={copied ? 'check' : 'content_copy'}
            size={16}
            className={copied ? 'text-green-600' : 'text-management'}
          />
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
      </div>

      {/* Corpo: Ícone + Data e Horário Lado a Lado */}
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-management/10 text-management">
          <MaterialSymbol name="event_upcoming" size={26} />
        </span>
        <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap min-w-0 flex-1">
          <h3 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
            {displayDate}
          </h3>
          {meeting.time && (
            <span className="inline-flex items-center gap-1.5 text-base sm:text-lg font-bold text-management bg-management/10 px-2.5 py-1 rounded-xl">
              <MaterialSymbol name="schedule" size={18} />
              <span>{meeting.time}</span>
            </span>
          )}
        </div>
      </div>

      {/* Ações principais do card */}
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 w-full pt-1">

          {isOnline && meeting.onlineUrl ? (
            <a
              href={meeting.onlineUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline w-full sm:w-[175px]"
            >
              <PrimaryButton iconLeft="videocam" className="w-full h-11 justify-center">
                Entrar na reunião
              </PrimaryButton>
            </a>
          ) : null}

          {canManage && (
            <>
              <div className="w-full sm:w-[175px]">
                <SecondaryButton
                  iconLeft="edit_calendar"
                  onClick={() => onEdit(meeting)}
                  className="w-full h-11 justify-center"
                >
                  Editar programação
                </SecondaryButton>
              </div>
              {onOpenMinute && (
                <div className="w-full sm:w-[175px]">
                  <SecondaryButton
                    iconLeft="menu_book"
                    onClick={() => onOpenMinute(meeting)}
                    className="w-full h-11 justify-center"
                  >
                    Ata da reunião
                  </SecondaryButton>
                </div>
              )}
            </>
          )}
        </div>

      {/* Detalhes de Formato / Local */}
      <div className="rounded-xl bg-surface-container-low p-3.5 space-y-1.5 text-sm">
        {isOnline ? (
          <div className="flex items-start gap-2.5 text-on-surface">
            <MaterialSymbol name="videocam" size={19} className="text-management shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-sm">Reunião Online</span>
              {meeting.onlineUrl && (
                <p className="text-xs text-on-surface-variant break-all mt-0.5">
                  {meeting.onlineUrl}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 text-on-surface">
            <MaterialSymbol name="location_on" size={19} className="text-management shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-sm">Local da reunião:</span>
              <p className="text-on-surface text-sm mt-0.5">
                {meeting.location || 'Centro da Estaca - Sala do Sumo Conselho'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Assuntos planejados: ocultado completamente se não existirem assuntos cadastrados */}
      {topics.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
            <MaterialSymbol name="format_list_bulleted" size={16} />
            Assuntos planejados
          </h4>
          <ul className="space-y-2 rounded-xl bg-surface-container-low p-4">
            {topics.map((topic, index) => (
              <li key={`next-meeting-topic-${index}`} className="flex items-start gap-2.5 text-sm text-on-surface">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-management/10 text-xs font-bold text-management">
                  {index + 1}
                </span>
                <span className="font-medium break-words pt-0.5">{topic}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
