'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  BackButton,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  StatusChip,
  toast,
} from '@/components/design-system';
import { FormattedTextView } from './formatted-text-view';
import type { StakeCouncilMeeting, Unit } from '@/lib/types';
import {
  getCouncilPotentialAttendees,
  formatAnnouncementUnits,
  updateStakeCouncilMeeting,
} from '@/lib/services/stake-council';
import { db } from '@/lib/storage';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn, copyToClipboard } from '@/lib/utils';

export interface CouncilMeetingInteractiveMinuteProps {
  meeting: StakeCouncilMeeting;
  units: Unit[];
  stakeId: string;
  onEdit: () => void;
  onMeetingUpdated?: (updated: StakeCouncilMeeting) => void;
  onClose?: () => void;
  onCompleteMeeting?: () => void;
  onCancelMeeting?: () => void;
  canManage?: boolean;
}

function SectionCard({
  id,
  number,
  title,
  icon,
  activeSectionId,
  onToggleFocus,
  isPulpitMode,
  headerActions,
  onCopy,
  copyTooltip,
  children,
}: {
  id: string;
  number: number;
  title: string;
  icon?: string;
  activeSectionId: string | null;
  onToggleFocus: (id: string) => void;
  isPulpitMode: boolean;
  headerActions?: React.ReactNode;
  onCopy?: () => void;
  copyTooltip?: string;
  children: React.ReactNode;
}) {
  const isFocused = activeSectionId === id;
  const isFaded = activeSectionId !== null && !isFocused;
  const [copied, setCopied] = useState(false);

  const handleCopyClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onCopy) return;
    onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section
      id={`section-${id}`}
      className={cn(
        'group bg-surface rounded-2xl border transition-all duration-300 p-4 sm:p-6 select-text',
        isFocused
          ? 'border-primary ring-4 ring-primary/15 shadow-md opacity-100'
          : isFaded
            ? 'border-outline-variant/30 opacity-35 shadow-none grayscale-[20%]'
            : 'border-outline-variant/50 shadow-xs opacity-100'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 mb-3.5 border-b border-outline-variant/20">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              'w-8 h-8 rounded-full font-extrabold flex items-center justify-center shrink-0 transition-colors',
              isFocused
                ? 'bg-primary text-on-primary'
                : 'bg-primary/10 text-primary font-bold',
              isPulpitMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
            )}
          >
            {number}
          </span>
          <div className="flex items-center gap-2 min-w-0">
            {icon && (
              <MaterialSymbol
                name={icon}
                size={20}
                className={isFocused ? 'text-primary shrink-0' : 'text-on-surface-variant shrink-0'}
              />
            )}
            <h2
              className={cn(
                'font-bold tracking-tight text-on-surface break-words',
                isPulpitMode ? 'text-xl sm:text-2xl font-extrabold' : 'text-base sm:text-lg'
              )}
            >
              {title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {headerActions}
          {onCopy && (
            <button
              type="button"
              onClick={handleCopyClick}
              title={copyTooltip || `Copiar ${title}`}
              aria-label={copyTooltip || `Copiar ${title}`}
              className={cn(
                'inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer select-none active:scale-95',
                copied
                  ? 'bg-success-container text-on-success-container border-success-border shadow-xs font-bold'
                  : 'bg-surface-container-high/60 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface border-outline-variant/40 hover:border-outline-variant shadow-2xs'
              )}
            >
              <MaterialSymbol
                name={copied ? 'check' : 'content_copy'}
                size={14}
                className={copied ? 'text-on-success-container' : 'text-primary'}
              />
              <span>{copied ? 'Copiado!' : 'Copiar'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleFocus(id)}
            aria-pressed={isFocused}
            title={isFocused ? 'Sair do foco desta etapa' : 'Focar nesta etapa durante a leitura'}
            className={cn(
              'inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors cursor-pointer select-none',
              isFocused
                ? 'bg-info-container text-on-info-container border-info-border font-bold'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant/40 hover:bg-surface-container-high hover:text-on-surface'
            )}
          >
            <MaterialSymbol name={isFocused ? 'visibility_off' : 'visibility'} size={14} />
            <span className="hidden sm:inline">{isFocused ? 'Sair do foco' : 'Focar'}</span>
          </button>
        </div>
      </div>

      <div>{children}</div>
    </section>
  );
}

export function CouncilMeetingInteractiveMinute({
  meeting,
  units,
  stakeId,
  onEdit,
  onMeetingUpdated,
  onClose,
  onCompleteMeeting,
  onCancelMeeting,
  canManage = true,
}: CouncilMeetingInteractiveMinuteProps) {
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [isPulpitMode, setIsPulpitMode] = useState(false);
  const [readingModeSimplified, setReadingModeSimplified] = useState(
    Boolean(meeting.simplifiedAffairs)
  );
  const [attendeeIds, setAttendeeIds] = useState<string[]>(
    meeting.attendeeMemberIds ? [...meeting.attendeeMemberIds] : []
  );
  const [isEditingAttendance, setIsEditingAttendance] = useState(false);
  const [draftAttendeeIds, setDraftAttendeeIds] = useState<string[]>([]);
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);

  useEffect(() => {
    setReadingModeSimplified(Boolean(meeting.simplifiedAffairs));
  }, [meeting.simplifiedAffairs]);

  useEffect(() => {
    setAttendeeIds(meeting.attendeeMemberIds ? [...meeting.attendeeMemberIds] : []);
  }, [meeting.id, meeting.attendeeMemberIds]);

  // Lista consolidada de unidades ativas da estaca para cálculo de anúncios inteligentes
  const allUnits = useMemo(() => {
    if (units && units.length > 0) return units.filter((u) => u.active !== false);
    try {
      const fromDb = db.getUnitsByStake(stakeId);
      if (fromDb && fromDb.length > 0) return fromDb.filter((u) => u.active !== false);
    } catch { }
    return [];
  }, [units, stakeId]);

  // Formata data amigável
  const formattedDate = useMemo(() => {
    try {
      const safe = meeting.date.includes('T') ? meeting.date : `${meeting.date}T12:00:00`;
      return format(parseISO(safe), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
    } catch {
      return meeting.date;
    }
  }, [meeting.date]);

  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
  }, [meeting.date, meeting.time, meeting.status]);

  // Identifica visualmente reunião com data transcorrida (sem mutação no banco)
  const isPastScheduled = useMemo(() => {
    if (meeting.status !== 'scheduled' || nowMs === null) return false;
    try {
      const timeStr = meeting.time && meeting.time.trim() ? meeting.time.trim() : '06:30';
      const [h, m] = timeStr.split(':').map((v) => parseInt(v, 10) || 0);
      const rawDate = meeting.date.includes('T') ? meeting.date.split('T')[0] : meeting.date;
      const [y, mon, d] = rawDate.split('-').map((v) => parseInt(v, 10));
      const meetingDate = new Date(y, (mon || 1) - 1, d || 1, h, m, 0, 0);
      return meetingDate.getTime() < nowMs;
    } catch {
      return false;
    }
  }, [meeting.date, meeting.time, meeting.status, nowMs]);

  // Lista de líderes e presentes
  const allOccupiedLeaders = useMemo(() => {
    return getCouncilPotentialAttendees(stakeId);
  }, [stakeId]);

  const presentLeaders = useMemo(() => {
    if (!attendeeIds || attendeeIds.length === 0) return [];
    return allOccupiedLeaders.filter((l) => attendeeIds.includes(l.memberId));
  }, [allOccupiedLeaders, attendeeIds]);

  const handleToggleFocus = (sectionId: string) => {
    setActiveSectionId((prev) => (prev === sectionId ? null : sectionId));
  };

  const handleStartEditAttendance = () => {
    setDraftAttendeeIds([...attendeeIds]);
    setIsEditingAttendance(true);
  };

  const handleToggleDraftAttendee = (memberId: string) => {
    setDraftAttendeeIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleCancelEditAttendance = () => {
    setIsEditingAttendance(false);
  };

  const handleSaveAttendance = () => {
    setIsSavingAttendance(true);
    try {
      const updated = updateStakeCouncilMeeting(stakeId, meeting.id, {
        attendeeMemberIds: draftAttendeeIds,
      });
      setAttendeeIds(updated.attendeeMemberIds ? [...updated.attendeeMemberIds] : []);
      setIsEditingAttendance(false);
      onMeetingUpdated?.(updated);
      toast.success('Presença de líderes atualizada com sucesso!');
    } catch {
      toast.error('Erro ao salvar presença de líderes.');
    } finally {
      setIsSavingAttendance(false);
    }
  };

  // Copiar somente desobrigações
  const handleCopyReleases = async () => {
    if (!meeting.callingsReleased || meeting.callingsReleased.length === 0) return;
    const lines: string[] = [];
    lines.push(`📋 *DESOBRIGAÇÕES*`);
    if (meeting.releasesNote) lines.push(`_${meeting.releasesNote}_`);
    for (const r of meeting.callingsReleased) {
      let line = '';
      if (readingModeSimplified) {
        line = `• *${r.personName}* — ${r.callingName}`;
      } else {
        const title = r.gender === 'F' ? 'Irmã' : 'Irmão';
        const verb = r.gender === 'F' ? 'desobrigada' : 'desobrigado';
        line = `• ${title} *${r.personName}* está sendo ${verb} como *${r.callingName}*.`;
      }
      const ann = formatAnnouncementUnits(r.targetUnitNames, allUnits);
      if (ann) {
        line += ` (${ann.full})`;
      }
      lines.push(line);
    }
    if (!readingModeSimplified) {
      lines.push('');
      lines.push(`_"Os que desejarem manifestar agradecimento por seus serviços prestados podem fazê-lo levantando a mão."_`);
    }

    try {
      const success = await copyToClipboard(lines.join('\n'));
      if (success) {
        toast.success('Desobrigações copiadas com sucesso!');
      } else {
        toast.error('Erro ao copiar desobrigações.');
      }
    } catch {
      toast.error('Erro ao copiar desobrigações.');
    }
  };

  // Copiar somente apoios
  const handleCopySustainings = async () => {
    if (!meeting.callingsSustained || meeting.callingsSustained.length === 0) return;
    const lines: string[] = [];
    lines.push(`📋 *APOIOS*`);
    if (meeting.sustainingsNote) lines.push(`_${meeting.sustainingsNote}_`);
    for (const s of meeting.callingsSustained) {
      let line = '';
      if (readingModeSimplified) {
        line = `• *${s.personName}* — ${s.callingName}`;
      } else {
        const title = s.gender === 'F' ? 'Irmã' : 'Irmão';
        const verb = s.gender === 'F' ? 'chamada' : 'chamado';
        line = `• ${title} *${s.personName}* está sendo ${verb} para servir como *${s.callingName}*.`;
      }
      if (s.responsibleLeaderName) {
        line += ` (Designação: ${s.responsibleLeaderName})`;
      }
      const ann = formatAnnouncementUnits(s.targetUnitNames, allUnits);
      if (ann) {
        line += ` (${ann.full})`;
      }
      lines.push(line);
    }
    if (!readingModeSimplified) {
      lines.push('');
      lines.push(`_"Os que apoiam o irmão (ou a irmã) no chamado, manifestem-se levantando a mão. Os que se opuserem, se houver, manifestem-se."_`);
    }

    try {
      const success = await copyToClipboard(lines.join('\n'));
      if (success) {
        toast.success('Apoios copiados com sucesso!');
      } else {
        toast.error('Erro ao copiar apoios.');
      }
    } catch {
      toast.error('Erro ao copiar apoios.');
    }
  };

  // Copiar ata formatada para WhatsApp / Documento
  const handleCopyMinute = async () => {
    const lines: string[] = [];
    lines.push(`📋 *ATA DA REUNIÃO DO SUMO CONSELHO*`);
    lines.push(`📅 Data: ${formattedDate} às ${meeting.time || '06:30'}`);
    lines.push(`📍 Formato: ${meeting.meetingFormat === 'in_person' ? 'Presencial' : 'Online'}`);
    if (meeting.onlineUrl) lines.push(`🔗 Link: ${meeting.onlineUrl}`);
    lines.push('');

    if (meeting.presidedBy) lines.push(`*Presidida por:* ${meeting.presidedBy}`);
    if (meeting.conductedBy) lines.push(`*Dirigida por:* ${meeting.conductedBy}`);
    if (meeting.firstPrayer) lines.push(`*Oração de Abertura:* ${meeting.firstPrayer}`);
    if (meeting.spiritualMessageSpeaker) {
      lines.push(`*Ensinamento por:* ${meeting.spiritualMessageSpeaker}`);
      if (meeting.spiritualMessage) lines.push(`_${meeting.spiritualMessage}_`);
    }
    lines.push('');

    // Desobrigações
    if (meeting.callingsReleased && meeting.callingsReleased.length > 0) {
      lines.push(`*DESOBRIGAÇÕES:*`);
      if (meeting.releasesNote) lines.push(`_${meeting.releasesNote}_`);
      for (const r of meeting.callingsReleased) {
        let line = `• ${r.personName} — ${r.callingName}`;
        const ann = formatAnnouncementUnits(r.targetUnitNames, allUnits);
        if (ann) {
          line += ` (${ann.full})`;
        }
        lines.push(line);
      }
      lines.push('');
    }

    // Apoios
    if (meeting.callingsSustained && meeting.callingsSustained.length > 0) {
      lines.push(`*APOIOS:*`);
      if (meeting.sustainingsNote) lines.push(`_${meeting.sustainingsNote}_`);
      for (const s of meeting.callingsSustained) {
        let line = `• ${s.personName} — ${s.callingName}`;
        if (s.responsibleLeaderName) {
          line += ` (Designação: ${s.responsibleLeaderName})`;
        }
        const ann = formatAnnouncementUnits(s.targetUnitNames, allUnits);
        if (ann) {
          line += ` (${ann.full})`;
        }
        lines.push(line);
      }
      lines.push('');
    }

    // Anúncios
    if (meeting.announcements && meeting.announcements.length > 0) {
      lines.push(`*ANÚNCIOS DA ESTACA:*`);
      meeting.announcements.forEach((a, i) => lines.push(`${i + 1}. ${a}`));
      lines.push('');
    }

    // Assuntos
    if (meeting.minuteTopics && meeting.minuteTopics.length > 0) {
      lines.push(`*ASSUNTOS TRATADOS:*`);
      meeting.minuteTopics.forEach((t, i) => {
        lines.push(`*${i + 1}. ${t.title}*`);
        if (t.discussion) lines.push(`${t.discussion}`);
      });
      lines.push('');
    }

    // Frequência
    if (presentLeaders.length > 0) {
      lines.push(`*PRESENÇA (${presentLeaders.length} líderes presentes):*`);
      presentLeaders.forEach((l) => lines.push(`• ${l.name} (${l.callingTitle})`));
      lines.push('');
    }

    if (meeting.closingPrayer) lines.push(`*Oração de Encerramento:* ${meeting.closingPrayer}`);

    try {
      const success = await copyToClipboard(lines.join('\n'));
      if (success) {
        toast.success('Texto da ata copiado com sucesso para a área de transferência!');
      } else {
        toast.error('Erro ao copiar texto da ata.');
      }
    } catch {
      toast.error('Erro ao copiar texto da ata.');
    }
  };


  // Contagem dinâmica sequencial das seções que realmente têm conteúdo
  let stepCounter = 0;
  const hasPresidency = Boolean(meeting.presidedBy || meeting.conductedBy);
  const stepPresidency = hasPresidency ? ++stepCounter : null;

  const hasOpening = Boolean(meeting.firstPrayer);
  const stepOpening = hasOpening ? ++stepCounter : null;

  const hasSpiritual = Boolean(meeting.spiritualMessageSpeaker || meeting.spiritualMessage);
  const stepSpiritual = hasSpiritual ? ++stepCounter : null;

  const hasReleases = Boolean(meeting.callingsReleased && meeting.callingsReleased.length > 0);
  const stepReleases = hasReleases ? ++stepCounter : null;

  const hasSustainings = Boolean(meeting.callingsSustained && meeting.callingsSustained.length > 0);
  const stepSustainings = hasSustainings ? ++stepCounter : null;

  const hasAnnouncements = Boolean(meeting.announcements && meeting.announcements.length > 0);
  const stepAnnouncements = hasAnnouncements ? ++stepCounter : null;

  const hasTopics = Boolean(meeting.minuteTopics && meeting.minuteTopics.length > 0);
  const stepTopics = hasTopics ? ++stepCounter : null;

  const hasAttendance = presentLeaders.length > 0 || (canManage && allOccupiedLeaders.length > 0);
  const stepAttendance = hasAttendance ? ++stepCounter : null;

  const hasClosing = Boolean(meeting.closingPrayer);
  const stepClosing = hasClosing ? ++stepCounter : null;

  const hasNotes = Boolean(meeting.notes);
  const stepNotes = hasNotes ? ++stepCounter : null;

  return (
    <div className="flex flex-col gap-4 w-full max-w-4xl mx-auto pb-12 select-text">
      {/* Barra Superior e Modos Mobile-First */}
      <div className="flex flex-col gap-3.5 p-3.5 sm:p-5 bg-surface rounded-2xl border border-outline-variant/40 shadow-xs">
        {/* Cabeçalho: Título, Status e Data */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            {onClose && (
              <BackButton onClick={onClose} className="-ml-1 -mt-1" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-on-surface tracking-tight">
                  Ata do Sumo Conselho
                </h1>
                {meeting.status === 'completed' ? (
                  <StatusChip label="Concluída" variant="success" />
                ) : meeting.status === 'canceled' ? (
                  <StatusChip label="Cancelada" variant="error" />
                ) : isPastScheduled ? (
                  <StatusChip label="Data transcorrida" variant="warning" />
                ) : (
                  <StatusChip label="Agendada" variant="info" />
                )}
              </div>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5 font-medium">
                {formattedDate} às {meeting.time || '06:30'} ·{' '}
                {meeting.meetingFormat === 'in_person' ? 'Presencial' : 'Online'}
              </p>
            </div>
          </div>
        </div>

        {/* Toolbar de Ações - Otimizada para Mobile First */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/20">
          {/* Alternar Modo de Leitura: Completo vs Simplificado */}
          <button
            type="button"
            onClick={() => setReadingModeSimplified((prev) => !prev)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm transition-all cursor-pointer select-none active:scale-95',
              readingModeSimplified
                ? 'bg-warning-container text-on-warning-container border-warning-border font-bold shadow-2xs'
                : 'bg-surface-container-low text-on-surface border-outline-variant/60 hover:bg-surface-container-high font-medium'
            )}
            title="Alterna entre Guia Completo e Modo Simplificado"
          >
            <MaterialSymbol
              name="short_text"
              size={18}
              className={readingModeSimplified ? 'text-on-warning-container' : 'text-on-surface-variant'}
            />
            <span>Modo Simplificado</span>
            {readingModeSimplified && (
              <span className="w-2 h-2 rounded-full bg-on-warning-container" />
            )}
          </button>

          {/* Alternar Modo Púlpito */}
          <button
            type="button"
            onClick={() => setIsPulpitMode((prev) => !prev)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer select-none active:scale-95',
              isPulpitMode
                ? 'bg-primary text-on-primary border-primary shadow-xs'
                : 'bg-surface-container-low text-on-surface border-outline-variant/60 hover:bg-surface-container-high'
            )}
            title="Alterna visualização de púlpito com tipografia expandida"
          >
            <MaterialSymbol name="record_voice_over" size={18} />
            <span>Modo Púlpito</span>
          </button>

          {/* Copiar Ata para WhatsApp */}
          <button
            type="button"
            onClick={handleCopyMinute}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low text-on-surface hover:bg-surface-container-high text-xs sm:text-sm font-semibold transition-all cursor-pointer select-none active:scale-95"
            title="Copiar texto da ata para WhatsApp"
          >
            <MaterialSymbol name="content_copy" size={18} />
            <span>Copiar</span>
          </button>

          {/* Editar Ata */}
          {canManage && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-xs sm:text-sm font-bold transition-all shadow-xs cursor-pointer select-none active:scale-95"
            >
              <MaterialSymbol name="edit" size={18} />
              <span>Editar Ata</span>
            </button>
          )}
        </div>
      </div>

      {/* Banner de Transmissão Online (se houver link) */}
      {meeting.meetingFormat === 'online' && meeting.onlineUrl && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-info-container/70 border border-info-border rounded-2xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="videocam" size={20} />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-on-surface block">
                Reunião com Transmissão Online
              </span>
              <a
                href={meeting.onlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline truncate block"
              >
                {meeting.onlineUrl}
              </a>
            </div>
          </div>

          <a
            href={meeting.onlineUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-primary text-on-primary font-bold text-xs sm:text-sm rounded-xl hover:bg-primary-hover transition-colors shrink-0"
          >
            <MaterialSymbol name="open_in_new" size={16} />
            <span>Acessar Sala Virtual</span>
          </a>
        </div>
      )}

      {activeSectionId && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-info-container text-on-info-container border border-info-border text-xs font-semibold">
          <span>Modo de foco ativo em uma etapa da ata.</span>
          <button
            type="button"
            onClick={() => setActiveSectionId(null)}
            className="underline font-bold cursor-pointer min-h-[36px] px-2"
          >
            Mostrar todas
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* SEÇÕES DA ATA INTERATIVA (Oculta qualquer seção vazia)   */}
      {/* ========================================================= */}
      <div className="space-y-4">
        {/* 1. PRESIDÊNCIA E DIREÇÃO */}
        {hasPresidency && (
          <SectionCard
            id="presidency"
            number={stepPresidency!}
            title="Presidência e Direção"
            icon="how_to_reg"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {meeting.presidedBy && (
                <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/30">
                  <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">
                    Presidida por
                  </span>
                  <strong className={cn('text-on-surface block mt-0.5', isPulpitMode ? 'text-lg font-extrabold' : 'text-sm font-bold')}>
                    {meeting.presidedBy}
                  </strong>
                </div>
              )}
              {meeting.conductedBy && (
                <div className="p-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/30">
                  <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">
                    Dirigida por
                  </span>
                  <strong className={cn('text-on-surface block mt-0.5', isPulpitMode ? 'text-lg font-extrabold' : 'text-sm font-bold')}>
                    {meeting.conductedBy}
                  </strong>
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* 2. ORAÇÃO DE ABERTURA */}
        {hasOpening && (
          <SectionCard
            id="opening"
            number={stepOpening!}
            title="Abertura e Oração"
            icon="record_voice_over"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="flex items-center gap-2">
              <span className="text-on-surface-variant text-xs font-semibold">Oração de Abertura:</span>
              <strong className={cn('text-on-surface', isPulpitMode ? 'text-lg font-extrabold' : 'text-sm font-bold')}>
                {meeting.firstPrayer}
              </strong>
            </div>
          </SectionCard>
        )}

        {/* 3. ENSINAMENTO DOUTRINÁRIO */}
        {hasSpiritual && (
          <SectionCard
            id="spiritual"
            number={stepSpiritual!}
            title="Ensinamento Doutrinário"
            icon="menu_book"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-2">
              {meeting.spiritualMessageSpeaker && (
                <div className="flex items-center gap-2">
                  <span className="text-on-surface-variant text-xs font-semibold">
                    Ensinamento por:
                  </span>
                  <strong className={cn('text-on-surface', isPulpitMode ? 'text-lg font-extrabold' : 'text-sm font-bold')}>
                    {meeting.spiritualMessageSpeaker}
                  </strong>
                </div>
              )}

              {meeting.spiritualMessage && (
                <div className="p-3 rounded-xl bg-surface-container-low/50 border border-outline-variant/30 mt-2">
                  <FormattedTextView
                    text={meeting.spiritualMessage}
                    isPulpitMode={isPulpitMode}
                  />
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* 4. DESOBRIGAÇÕES (Vem antes de Apoios) */}
        {hasReleases && (
          <SectionCard
            id="releases"
            number={stepReleases!}
            title="Desobrigações"
            icon="person_remove"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
            onCopy={handleCopyReleases}
            copyTooltip="Copiar somente desobrigações"
          >
            <div className="space-y-4">
              {/* Observação prévia antes do conteúdo */}
              {meeting.releasesNote && (
                <div className="p-3 rounded-xl bg-warning-container/65 border-l-4 border-warning-border text-on-warning-container text-xs sm:text-sm">
                  <FormattedTextView text={meeting.releasesNote} isPulpitMode={isPulpitMode} />
                </div>
              )}

              {/* Lista de Desobrigações */}
              <ul className="space-y-3">
                {meeting.callingsReleased!.map((item, idx) => {
                  const ann = formatAnnouncementUnits(item.targetUnitNames, allUnits);
                  return (
                    <li
                      key={item.id || idx}
                      className="p-3 rounded-xl bg-surface-container-low/40 border border-outline-variant/30 space-y-1"
                    >
                      <div className="flex items-start gap-2">
                        <span className="text-on-warning-container font-bold shrink-0 mt-0.5">•</span>
                        <div className="flex-1 min-w-0">
                          {readingModeSimplified ? (
                            <div className={cn('text-on-surface', isPulpitMode ? 'text-lg font-bold' : 'text-sm font-semibold')}>
                              <strong>{item.personName}</strong> — {item.callingName}
                            </div>
                          ) : (
                            <div className={cn('text-on-surface leading-snug', isPulpitMode ? 'text-lg sm:text-xl' : 'text-sm sm:text-base')}>
                              {item.gender === 'F' ? 'Irmã' : 'Irmão'}{' '}
                              <strong className="font-bold text-on-surface">{item.personName}</strong>{' '}
                              está sendo {item.gender === 'F' ? 'desobrigada' : 'desobrigado'} como{' '}
                              <strong className="font-bold text-on-surface">{item.callingName}</strong>.
                            </div>
                          )}

                          {ann && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-on-warning-container bg-warning-container border border-warning-border px-2.5 py-0.5 rounded-md mt-1.5 shadow-2xs">
                              <MaterialSymbol name="campaign" size={14} className="text-on-warning-container shrink-0" />
                              <span>
                                {ann.prefix}
                                <strong className="font-bold text-on-warning-container">{ann.body}</strong>
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Guia Oficial de Leitura de Púlpito */}
              {!readingModeSimplified && (
                <div
                  className={cn(
                    'p-3.5 rounded-r-xl border-l-4 border-warning-border bg-warning-container/65 text-on-warning-container italic leading-relaxed shadow-xs',
                    isPulpitMode ? 'text-base sm:text-lg font-bold' : 'text-xs sm:text-sm font-medium'
                  )}
                >
                  &ldquo;Os que desejarem manifestar agradecimento por seus serviços prestados podem fazê-lo levantando a mão.&rdquo;
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* 5. APOIOS */}
        {hasSustainings && (
          <SectionCard
            id="sustainings"
            number={stepSustainings!}
            title="Apoios"
            icon="person_add"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
            onCopy={handleCopySustainings}
            copyTooltip="Copiar somente apoios"
          >
            <div className="space-y-4">
              {/* Observação prévia antes do conteúdo */}
              {meeting.sustainingsNote && (
                <div className="p-3 rounded-xl bg-primary/10 border-l-4 border-primary text-on-surface text-xs sm:text-sm">
                  <FormattedTextView text={meeting.sustainingsNote} isPulpitMode={isPulpitMode} />
                </div>
              )}

              {/* Lista de Apoios */}
              <ul className="space-y-3">
                {meeting.callingsSustained!.map((item, idx) => {
                  const ann = formatAnnouncementUnits(item.targetUnitNames, allUnits);
                  return (
                    <li
                      key={item.id || idx}
                      className="p-3 rounded-xl bg-surface-container-low/40 border border-outline-variant/30 space-y-1"
                    >
                      <div className="flex items-start gap-2">
                        <span className="text-primary font-bold shrink-0 mt-0.5">•</span>
                        <div className="flex-1 min-w-0">
                          {readingModeSimplified ? (
                            <div className={cn('text-on-surface', isPulpitMode ? 'text-lg font-bold' : 'text-sm font-semibold')}>
                              <strong>{item.personName}</strong> — {item.callingName}
                            </div>
                          ) : (
                            <div className={cn('text-on-surface leading-snug', isPulpitMode ? 'text-lg sm:text-xl' : 'text-sm sm:text-base')}>
                              {item.gender === 'F' ? 'Irmã' : 'Irmão'}{' '}
                              <strong className="font-bold text-on-surface">{item.personName}</strong>{' '}
                              está sendo {item.gender === 'F' ? 'chamada' : 'chamado'} para servir como{' '}
                              <strong className="font-bold text-on-surface">{item.callingName}</strong>.
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {/* Responsável pela Designação */}
                            {item.responsibleLeaderName && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md">
                                <MaterialSymbol name="how_to_reg" size={13} />
                                <span>Designação a cargo de: <strong>{item.responsibleLeaderName}</strong></span>
                              </span>
                            )}

                            {/* Unidades que devem anunciar */}
                            {ann && (
                              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-on-warning-container bg-warning-container border border-warning-border px-2.5 py-0.5 rounded-md mt-1 shadow-2xs">
                                <MaterialSymbol name="campaign" size={14} className="shrink-0 text-on-warning-container" />
                                <span>
                                  {ann.prefix}
                                  <strong className="font-bold text-on-warning-container">{ann.body}</strong>
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Guia Oficial de Leitura de Púlpito */}
              {!readingModeSimplified && (
                <div
                  className={cn(
                    'p-3.5 rounded-r-xl border-l-4 border-primary bg-primary/10 text-on-surface italic leading-relaxed shadow-xs',
                    isPulpitMode ? 'text-base sm:text-lg font-bold' : 'text-xs sm:text-sm font-medium'
                  )}
                >
                  &ldquo;Os que apoiam o irmão (ou a irmã) no chamado, manifestem-se levantando a mão. Os que se opuserem, se houver, manifestem-se.&rdquo;
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* 6. ANÚNCIOS DA ESTACA (Texto Único Formatado) */}
        {hasAnnouncements && (
          <SectionCard
            id="announcements"
            number={stepAnnouncements!}
            title="Anúncios da Estaca"
            icon="campaign"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-3">
              {meeting.announcements!.length === 1 ? (
                <div className="p-3.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/30">
                  <FormattedTextView
                    text={meeting.announcements![0]}
                    isPulpitMode={isPulpitMode}
                  />
                </div>
              ) : (
                meeting.announcements!.map((text, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/30"
                  >
                    <FormattedTextView text={text} isPulpitMode={isPulpitMode} />
                  </div>
                ))
              )}
            </div>
          </SectionCard>
        )}

        {/* 7. ASSUNTOS DA REUNIÃO */}
        {hasTopics && (
          <SectionCard
            id="topics"
            number={stepTopics!}
            title="Assuntos da Reunião"
            icon="forum"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-3">
              {meeting.minuteTopics!.map((topic, idx) => (
                <div
                  key={topic.id || idx}
                  className="p-3.5 rounded-xl bg-surface-container-low/40 border border-outline-variant/30 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                      #{idx + 1}
                    </span>
                    <h3 className={cn('font-bold text-on-surface', isPulpitMode ? 'text-lg' : 'text-sm sm:text-base')}>
                      {topic.title}
                    </h3>
                  </div>

                  {topic.discussion && (
                    <div className="pt-1">
                      <FormattedTextView text={topic.discussion} isPulpitMode={isPulpitMode} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </SectionCard>
        )}

        {/* 8. FREQUÊNCIA DOS LÍDERES */}
        {hasAttendance && (
          <SectionCard
            id="attendance"
            number={stepAttendance!}
            title="Presença de Líderes"
            icon="fact_check"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
            headerActions={
              canManage && !isEditingAttendance ? (
                <button
                  type="button"
                  id="btn-editar-presenca-lideres"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStartEditAttendance();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold bg-info-container text-on-info-container border border-info-border hover:bg-primary hover:text-on-primary transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  title="Editar presença de líderes sem sair da visualização da ata"
                >
                  <MaterialSymbol name="edit" size={15} />
                  <span>Editar presença</span>
                </button>
              ) : undefined
            }
          >
            {isEditingAttendance ? (
              <div className="space-y-3" id="panel-editar-presenca-lideres">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs text-on-surface-variant font-medium">
                    {draftAttendeeIds.length} de {allOccupiedLeaders.length} líderes selecionados como presentes:
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDraftAttendeeIds(allOccupiedLeaders.map((l) => l.memberId));
                      }}
                      className="text-xs font-bold text-primary hover:underline min-h-[36px] px-2 cursor-pointer"
                    >
                      Marcar todos
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDraftAttendeeIds([]);
                      }}
                      className="text-xs font-semibold text-on-surface-variant hover:text-on-surface min-h-[36px] px-2 cursor-pointer"
                    >
                      Limpar
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {allOccupiedLeaders.map((leader) => {
                    const isSelected = draftAttendeeIds.includes(leader.memberId);
                    return (
                      <button
                        key={leader.memberId}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleDraftAttendee(leader.memberId);
                        }}
                        className={cn(
                          'flex items-center justify-between p-2.5 min-h-[52px] rounded-xl border text-left transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          isSelected
                            ? 'bg-success-container/55 border-success-border'
                            : 'bg-surface border-outline-variant/50 hover:bg-surface-container-low/50'
                        )}
                      >
                        <div className="min-w-0 pr-2">
                          <span className="text-on-surface block truncate font-bold text-xs sm:text-sm">
                            {leader.name}
                          </span>
                          <span className="text-[11px] text-on-surface-variant block truncate">
                            {leader.callingTitle}
                            {leader.unitName ? ` · ${leader.unitName}` : ''}
                          </span>
                        </div>
                        <span
                          className={cn(
                            'font-bold text-xs shrink-0 flex items-center gap-1',
                            isSelected ? 'text-on-success-container' : 'text-on-surface-variant'
                          )}
                        >
                          <MaterialSymbol
                            name={isSelected ? 'check_circle' : 'radio_button_unchecked'}
                            size={18}
                          />
                          <span className="hidden sm:inline">
                            {isSelected ? 'Presente' : 'Ausente'}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/25">
                  <SecondaryButton
                    type="button"
                    className="min-h-[44px]"
                    disabled={isSavingAttendance}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCancelEditAttendance();
                    }}
                  >
                    Cancelar
                  </SecondaryButton>
                  <PrimaryButton
                    type="button"
                    id="btn-salvar-presenca-lideres"
                    className="min-h-[44px]"
                    isLoading={isSavingAttendance}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSaveAttendance();
                    }}
                  >
                    Salvar presença
                  </PrimaryButton>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <span className="text-xs text-on-surface-variant font-medium block">
                  {presentLeaders.length} de {allOccupiedLeaders.length} líderes com chamados ocupados presentes na reunião:
                </span>

                {presentLeaders.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {presentLeaders.map((leader) => (
                      <div
                        key={leader.memberId}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-surface-container-low/50 border border-outline-variant/30"
                      >
                        <div className="min-w-0 pr-2">
                          <span className={cn('text-on-surface block truncate font-bold', isPulpitMode ? 'text-base' : 'text-xs sm:text-sm')}>
                            {leader.name}
                          </span>
                          <span className="text-[11px] text-on-surface-variant block truncate">
                            {leader.callingTitle}
                            {leader.unitName ? ` · ${leader.unitName}` : ''}
                          </span>
                        </div>
                        <span className="text-on-success-container font-bold text-xs shrink-0 flex items-center gap-1">
                          <MaterialSymbol name="check_circle" size={16} />
                          <span className="hidden sm:inline">Presente</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-on-surface-variant">
                    Nenhum líder marcado como presente ainda. Clique em Editar presença para registrar.
                  </p>
                )}
              </div>
            )}
          </SectionCard>
        )}

        {/* 9. ORAÇÃO DE ENCERRAMENTO */}
        {hasClosing && (
          <SectionCard
            id="closing"
            number={stepClosing!}
            title="Encerramento e Oração"
            icon="record_voice_over"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="flex items-center gap-2">
              <span className="text-on-surface-variant text-xs font-semibold">
                Oração de Encerramento:
              </span>
              <strong className={cn('text-on-surface', isPulpitMode ? 'text-lg font-extrabold' : 'text-sm font-bold')}>
                {meeting.closingPrayer}
              </strong>
            </div>
          </SectionCard>
        )}

        {/* 10. NOTAS GERAIS */}
        {hasNotes && (
          <SectionCard
            id="notes"
            number={stepNotes!}
            title="Notas Gerais"
            icon="notes"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <FormattedTextView text={meeting.notes} isPulpitMode={isPulpitMode} />
          </SectionCard>
        )}
      </div>

      {/* Ações de encerramento do ciclo de vida da reunião */}
      {canManage && meeting.status === 'scheduled' && (onCompleteMeeting || onCancelMeeting) && (
        <div className="pt-4 border-t border-outline-variant/30 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
          {onCancelMeeting && (
            <SecondaryButton
              type="button"
              onClick={onCancelMeeting}
              className="min-h-[44px] w-full sm:w-auto justify-center text-error border-error-border hover:bg-error-container/50"
            >
              Cancelar reunião
            </SecondaryButton>
          )}
          {onCompleteMeeting && (
            <PrimaryButton
              type="button"
              iconLeft="task_alt"
              onClick={onCompleteMeeting}
              className="min-h-[44px] w-full sm:w-auto justify-center"
            >
              Finalizar e arquivar ata
            </PrimaryButton>
          )}
        </div>
      )}
    </div>
  );
}
