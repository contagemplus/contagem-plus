'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  Card,
  toast,
} from '@/components/design-system';
import { FormattedTextView } from './formatted-text-view';
import type { StakeCouncilMeeting, Unit } from '@/lib/types';
import {
  getCouncilPotentialAttendees,
  formatAnnouncementUnits,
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
  onClose?: () => void;
  onCompleteMeeting?: () => void;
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
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('button') || target.closest('a') || target.closest('input')) {
          return;
        }
        onToggleFocus(id);
      }}
      className={cn(
        'group bg-surface rounded-2xl border transition-all duration-300 p-4 sm:p-6 cursor-pointer select-text',
        isFocused
          ? 'border-primary ring-4 ring-primary/15 shadow-md opacity-100'
          : isFaded
          ? 'border-outline-variant/30 opacity-35 hover:opacity-75 shadow-none grayscale-[20%]'
          : 'border-outline-variant/50 shadow-xs hover:border-outline-variant hover:shadow-sm opacity-100'
      )}
    >
      <div className="flex items-center justify-between gap-3 pb-3 mb-3.5 border-b border-outline-variant/20">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              'w-7 h-7 sm:w-8 sm:h-8 rounded-xl font-extrabold flex items-center justify-center shrink-0 transition-colors',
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
                className={isFocused ? 'text-primary' : 'text-on-surface-variant'}
              />
            )}
            <h2
              className={cn(
                'font-bold tracking-tight text-on-surface truncate',
                isPulpitMode ? 'text-xl sm:text-2xl font-extrabold' : 'text-base sm:text-lg'
              )}
            >
              {title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onCopy && (
            <button
              type="button"
              onClick={handleCopyClick}
              title={copyTooltip || `Copiar ${title}`}
              aria-label={copyTooltip || `Copiar ${title}`}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer select-none active:scale-95',
                copied
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 shadow-xs font-bold'
                  : 'bg-surface-container-high/60 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface border-outline-variant/40 hover:border-outline-variant shadow-2xs'
              )}
            >
              <MaterialSymbol
                name={copied ? 'check' : 'content_copy'}
                size={14}
                className={copied ? 'text-emerald-600 dark:text-emerald-400' : 'text-primary'}
              />
              <span>{copied ? 'Copiado!' : 'Copiar'}</span>
            </button>
          )}

          {isFocused ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full">
              <MaterialSymbol name="visibility" size={13} />
              <span>Etapa focada</span>
            </span>
          ) : (
            <span className="text-[11px] font-medium text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity hidden sm:flex items-center gap-1">
              <MaterialSymbol name="ads_click" size={13} />
              <span>Focar etapa</span>
            </span>
          )}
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
  onClose,
  onCompleteMeeting,
  canManage = true,
}: CouncilMeetingInteractiveMinuteProps) {
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [isPulpitMode, setIsPulpitMode] = useState(false);
  const [readingModeSimplified, setReadingModeSimplified] = useState(
    Boolean(meeting.simplifiedAffairs)
  );

  useEffect(() => {
    setReadingModeSimplified(Boolean(meeting.simplifiedAffairs));
  }, [meeting.simplifiedAffairs]);

  // Lista consolidada de unidades ativas da estaca para cálculo de anúncios inteligentes
  const allUnits = useMemo(() => {
    if (units && units.length > 0) return units.filter((u) => u.active !== false);
    try {
      const fromDb = db.getUnitsByStake(stakeId);
      if (fromDb && fromDb.length > 0) return fromDb.filter((u) => u.active !== false);
    } catch {}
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

  // Lista de líderes e presentes
  const allOccupiedLeaders = useMemo(() => {
    return getCouncilPotentialAttendees(stakeId);
  }, [stakeId]);

  const presentLeaders = useMemo(() => {
    if (!meeting.attendeeMemberIds || meeting.attendeeMemberIds.length === 0) return [];
    return allOccupiedLeaders.filter((l) => meeting.attendeeMemberIds?.includes(l.memberId));
  }, [allOccupiedLeaders, meeting.attendeeMemberIds]);

  const handleToggleFocus = (sectionId: string) => {
    setActiveSectionId((prev) => (prev === sectionId ? null : sectionId));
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

  // Copiar anúncios da estaca
  const handleCopyAnnouncements = async () => {
    if (!meeting.announcements || meeting.announcements.length === 0) return;
    const lines: string[] = [];
    lines.push(`📢 *ANÚNCIOS DA ESTACA*`);
    lines.push(`📅 Data: ${formattedDate}`);
    lines.push('');
    meeting.announcements.forEach((a, i) => lines.push(`${i + 1}. ${a}`));
    try {
      const success = await copyToClipboard(lines.join('\n'));
      if (success) toast.success('Anúncios copiados com sucesso!');
    } catch {
      toast.error('Erro ao copiar anúncios.');
    }
  };

  // Copiar assuntos tratados
  const handleCopyTopics = async () => {
    if (!meeting.minuteTopics || meeting.minuteTopics.length === 0) return;
    const lines: string[] = [];
    lines.push(`📝 *ASSUNTOS TRATADOS*`);
    lines.push(`📅 Data: ${formattedDate}`);
    lines.push('');
    meeting.minuteTopics.forEach((t, i) => {
      lines.push(`*${i + 1}. ${t.title}*`);
      if (t.discussion) lines.push(t.discussion);
      lines.push('');
    });
    try {
      const success = await copyToClipboard(lines.join('\n').trim());
      if (success) toast.success('Assuntos tratados copiados com sucesso!');
    } catch {
      toast.error('Erro ao copiar assuntos.');
    }
  };

  // Copiar presidência e direção
  const handleCopyPresiding = async () => {
    const lines: string[] = [];
    lines.push(`👔 *PRESIDÊNCIA & DIREÇÃO*`);
    lines.push(`📅 Data: ${formattedDate} às ${meeting.time || '06:30'}`);
    lines.push(`📍 Formato: ${meeting.meetingFormat === 'in_person' ? 'Presencial' : 'Online'}`);
    if (meeting.onlineUrl) lines.push(`🔗 Link: ${meeting.onlineUrl}`);
    if (meeting.presidedBy) lines.push(`*Presidida por:* ${meeting.presidedBy}`);
    if (meeting.conductedBy) lines.push(`*Dirigida por:* ${meeting.conductedBy}`);
    try {
      const success = await copyToClipboard(lines.join('\n'));
      if (success) toast.success('Informações de presidência copiadas!');
    } catch {
      toast.error('Erro ao copiar presidência.');
    }
  };

  // Copiar oração de abertura
  const handleCopyOpeningPrayer = async () => {
    if (!meeting.firstPrayer) return;
    try {
      const success = await copyToClipboard(`🙏 *Oração de Abertura:* ${meeting.firstPrayer}`);
      if (success) toast.success('Oração de abertura copiada!');
    } catch {
      toast.error('Erro ao copiar oração.');
    }
  };

  // Copiar mensagem espiritual
  const handleCopySpiritualMessage = async () => {
    const lines: string[] = [];
    lines.push(`📖 *ENSINAMENTO DOUTRINÁRIO*`);
    if (meeting.spiritualMessageSpeaker) {
      lines.push(`*Ensinamento por:* ${meeting.spiritualMessageSpeaker}`);
    }
    if (meeting.spiritualMessage) {
      lines.push('');
      lines.push(meeting.spiritualMessage);
    }
    try {
      const success = await copyToClipboard(lines.join('\n'));
      if (success) toast.success('Ensinamento doutrinário copiado!');
    } catch {
      toast.error('Erro ao copiar ensinamento.');
    }
  };

  // Copiar frequência
  const handleCopyAttendance = async () => {
    if (presentLeaders.length === 0) return;
    const lines: string[] = [];
    lines.push(`👥 *PRESENÇA DE LÍDERES (${presentLeaders.length} presentes)*`);
    lines.push(`📅 Data: ${formattedDate}`);
    lines.push('');
    presentLeaders.forEach((l) => lines.push(`• ${l.name} (${l.callingTitle})`));
    try {
      const success = await copyToClipboard(lines.join('\n'));
      if (success) toast.success('Frequência de líderes copiada!');
    } catch {
      toast.error('Erro ao copiar frequência.');
    }
  };

  // Copiar oração de encerramento
  const handleCopyClosingPrayer = async () => {
    if (!meeting.closingPrayer) return;
    try {
      const success = await copyToClipboard(`🙏 *Oração de Encerramento:* ${meeting.closingPrayer}`);
      if (success) toast.success('Oração de encerramento copiada!');
    } catch {
      toast.error('Erro ao copiar oração.');
    }
  };

  // Copiar notas gerais
  const handleCopyNotes = async () => {
    if (!meeting.notes) return;
    try {
      const success = await copyToClipboard(`📝 *NOTAS GERAIS:*\n${meeting.notes}`);
      if (success) toast.success('Notas copiadas com sucesso!');
    } catch {
      toast.error('Erro ao copiar notas.');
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

  const hasAttendance = presentLeaders.length > 0;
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
              <button
                type="button"
                onClick={onClose}
                className="p-2 -ml-1 -mt-0.5 rounded-xl text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors shrink-0 cursor-pointer"
                title="Voltar"
                aria-label="Voltar"
              >
                <MaterialSymbol name="arrow_back" size={22} />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-on-surface tracking-tight">
                  Ata do Sumo Conselho
                </h1>
                {meeting.status !== 'scheduled' && (
                  <span
                    className={cn(
                      'text-xs font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider',
                      meeting.status === 'completed'
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                        : 'bg-error/10 text-error border border-error/20'
                    )}
                  >
                    {meeting.status === 'completed' ? 'Concluída' : 'Cancelada'}
                  </span>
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
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-outline-variant/20">
          {/* Alternar Modo de Leitura: Completo vs Simplificado */}
          <button
            type="button"
            onClick={() => setReadingModeSimplified((prev) => !prev)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer select-none active:scale-95',
              readingModeSimplified
                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 shadow-2xs'
                : 'bg-surface-container-low text-on-surface border-outline-variant/60 hover:bg-surface-container-high'
            )}
            title="Alterna entre Guia Completo e Leitura Simplificada"
          >
            <MaterialSymbol name={readingModeSimplified ? 'short_text' : 'menu_book'} size={18} />
            <span>{readingModeSimplified ? 'Modo Simplificado' : 'Guia Completo'}</span>
          </button>

          {/* Alternar Modo Púlpito */}
          <button
            type="button"
            onClick={() => setIsPulpitMode((prev) => !prev)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer select-none active:scale-95',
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
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low text-on-surface hover:bg-surface-container-high text-xs sm:text-sm font-semibold transition-all cursor-pointer select-none active:scale-95"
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
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-hover text-xs sm:text-sm font-bold transition-all shadow-xs cursor-pointer select-none active:scale-95"
            >
              <MaterialSymbol name="edit" size={18} />
              <span>Editar Ata</span>
            </button>
          )}

          {/* Concluir Reunião */}
          {canManage && meeting.status === 'scheduled' && onCompleteMeeting && (
            <button
              type="button"
              onClick={onCompleteMeeting}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs sm:text-sm font-bold transition-all shadow-xs cursor-pointer select-none active:scale-95 ml-auto sm:ml-0"
            >
              <MaterialSymbol name="check_circle" size={18} />
              <span>Concluir</span>
            </button>
          )}
        </div>
      </div>

      {/* Banner de Transmissão Online (se houver link) */}
      {meeting.meetingFormat === 'online' && meeting.onlineUrl && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-primary/10 border border-primary/20 rounded-2xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary/20 text-primary flex items-center justify-center shrink-0">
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
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-primary text-on-primary font-bold text-xs rounded-xl hover:bg-primary-hover transition-colors shrink-0"
          >
            <MaterialSymbol name="open_in_new" size={16} />
            <span>Acessar Sala Virtual</span>
          </a>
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
            onCopy={handleCopyPresiding}
            copyTooltip="Copiar dados da presidência e direção"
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
            onCopy={handleCopyOpeningPrayer}
            copyTooltip="Copiar oração de abertura"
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
            onCopy={handleCopySpiritualMessage}
            copyTooltip="Copiar ensinamento doutrinário"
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
                <div className="p-3 rounded-xl bg-amber-500/10 border-l-4 border-amber-500 text-on-surface text-xs sm:text-sm">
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
                        <span className="text-amber-600 font-bold shrink-0 mt-0.5">•</span>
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
                            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded-md mt-1">
                              <MaterialSymbol name="campaign" size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                              <span>
                                {ann.prefix}
                                <strong>{ann.body}</strong>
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
                    'p-3.5 rounded-r-xl border-l-4 border-amber-500 bg-amber-500/10 text-on-surface italic leading-relaxed shadow-xs',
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
                              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md">
                                <MaterialSymbol name="campaign" size={14} className="shrink-0" />
                                <span>
                                  {ann.prefix}
                                  <strong>{ann.body}</strong>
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
            onCopy={handleCopyAnnouncements}
            copyTooltip="Copiar anúncios da estaca"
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
            onCopy={handleCopyTopics}
            copyTooltip="Copiar assuntos tratados"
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
            onCopy={handleCopyAttendance}
            copyTooltip="Copiar frequência de líderes"
          >
            <div className="space-y-3">
              <span className="text-xs text-on-surface-variant font-medium block">
                {presentLeaders.length} de {allOccupiedLeaders.length} líderes com chamados ocupados presentes na reunião:
              </span>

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
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold text-xs shrink-0 flex items-center gap-1">
                      <MaterialSymbol name="check_circle" size={16} />
                      <span className="hidden sm:inline">Presente</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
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
            onCopy={handleCopyClosingPrayer}
            copyTooltip="Copiar oração de encerramento"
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
            onCopy={handleCopyNotes}
            copyTooltip="Copiar notas gerais"
          >
            <FormattedTextView text={meeting.notes} isPulpitMode={isPulpitMode} />
          </SectionCard>
        )}
      </div>
    </div>
  );
}
