'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  EmptyState,
  FilterChip,
  IconBadge,
  MaterialSymbol,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  StatusChip,
  toast,
} from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  canManageStakeConference,
  formatConferenceSessionShareText,
  getStakeConferenceDetail,
} from '@/lib/services/stake-conferences';
import { db } from '@/lib/storage';
import { cn, copyToClipboard } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { StakeConferenceSpeakerItem } from '@/lib/types';

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

function HymnDisplay({
  number,
  title,
  performer,
  isPulpit = false,
}: {
  number?: string | number | null;
  title?: string | null;
  performer?: string | null;
  isPulpit?: boolean;
}) {
  if (!number && !title) {
    return <span className="text-on-surface-variant italic font-normal text-sm">—</span>;
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {number && (
        <span
          className={cn(
            'inline-flex items-center font-bold rounded-lg bg-info-container text-on-info-container border border-info-border shrink-0',
            isPulpit ? 'px-3 py-1 text-sm sm:text-base font-extrabold' : 'px-2.5 py-0.5 text-xs sm:text-sm'
          )}
        >
          <MaterialSymbol name="music_note" size={isPulpit ? 18 : 16} className="mr-1" />
          Hino nº {number}
        </span>
      )}
      {title && (
        <span
          className={cn(
            'font-bold text-on-surface leading-snug',
            isPulpit ? 'text-lg sm:text-xl font-extrabold' : 'text-base sm:text-lg'
          )}
        >
          {title}
        </span>
      )}
      {performer && <StatusChip size="sm" variant="friend" label={performer} />}
    </div>
  );
}

function SectionCard({
  id,
  number,
  title,
  activeSectionId,
  onToggleFocus,
  isPulpitMode,
  children,
}: {
  id: string;
  number: string | number;
  title: string;
  activeSectionId: string | null;
  onToggleFocus: (id: string) => void;
  isPulpitMode: boolean;
  children: React.ReactNode;
}) {
  const isFocused = isPulpitMode && activeSectionId === id;
  const isFaded = isPulpitMode && activeSectionId !== null && !isFocused;

  return (
    <section
      id={`section-${id}`}
      className={cn(
        'bg-surface rounded-2xl border transition-all duration-300 p-4 sm:p-6 select-text',
        isFocused
          ? 'border-management ring-4 ring-management/15 shadow-md opacity-100'
          : isFaded
          ? 'border-outline-variant/30 opacity-45 shadow-none'
          : 'border-outline-variant/40 shadow-xs opacity-100'
      )}
    >
      <div className="flex items-center justify-between gap-3 pb-3 mb-3.5 border-b border-outline-variant/25">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              'w-8 h-8 rounded-full font-extrabold flex items-center justify-center shrink-0 transition-colors',
              isFocused
                ? 'bg-management text-on-management'
                : 'bg-management-container text-on-management-container',
              isPulpitMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
            )}
          >
            {number}
          </span>
          <h2
            className={cn(
              'font-bold tracking-tight text-on-surface',
              isPulpitMode ? 'text-xl sm:text-2xl font-extrabold' : 'text-lg sm:text-xl'
            )}
          >
            {title}
          </h2>
        </div>

        {isPulpitMode && (
          <button
            type="button"
            onClick={() => onToggleFocus(id)}
            aria-pressed={isFocused}
            className={cn(
              'min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 border transition-colors cursor-pointer print:hidden',
              isFocused
                ? 'bg-management text-on-management border-management'
                : 'bg-surface text-on-surface-variant border-outline-variant hover:bg-surface-container-low'
            )}
          >
            <MaterialSymbol name={isFocused ? 'visibility' : 'center_focus_strong'} size={16} />
            <span>{isFocused ? 'Em foco' : 'Focar'}</span>
          </button>
        )}
      </div>

      <div>{children}</div>
    </section>
  );
}

export default function SessionDetailAndMinutePage({
  params,
}: {
  params: Promise<{ id: string; sessionId: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;
  const sessionId = resolvedParams.sessionId;

  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);

  // Modo Púlpito + Foco explícito + Wake Lock
  const [isPulpitMode, setIsPulpitMode] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [wakeLockSupported, setWakeLockSupported] = useState(false);
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    setMounted(true);
    setWakeLockSupported(typeof navigator !== 'undefined' && 'wakeLock' in navigator);
  }, []);

  const detail = useMemo(() => {
    void dbTick;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, dbTick]);

  const conference = detail?.conference;

  const canManage = useMemo(() => {
    void dbTick;
    return Boolean(user && canManageStakeConference(user, conference?.stakeId || user.stakeId));
  }, [user, conference?.stakeId, dbTick]);

  const session = useMemo(() => {
    void dbTick;
    if (!mounted || !sessionId) return null;
    return db.getStakeConferenceSession(sessionId);
  }, [mounted, sessionId, dbTick]);

  const sessionAttendance = useMemo(() => {
    void dbTick;
    if (!mounted || !conferenceId || !sessionId) return [];
    return db
      .getConferenceAttendances(conferenceId)
      .filter((a) => a.sessionId === sessionId);
  }, [mounted, conferenceId, sessionId, dbTick]);

  const totalAttendance = useMemo(() => {
    return sessionAttendance.reduce((acc, curr) => acc + (curr.quantity || 0), 0);
  }, [sessionAttendance]);

  // Lista de oradores (canônica ou migração de legado)
  const speakersList: StakeConferenceSpeakerItem[] = useMemo(() => {
    if (!session) return [];
    if (session.speakersList && session.speakersList.length > 0) {
      return session.speakersList;
    }
    const rawSpeakers = db.getStakeConferenceSessionSpeakers(session.id);
    return rawSpeakers.map((s, idx) => ({
      id: s.id,
      name: s.name,
      role: s.role,
      topic: s.topic,
      expectedTime: '10 min',
      block: idx === 0 ? 'first' : 'second',
    }));
  }, [session]);

  // Wake Lock API para manter tela acesa no púlpito
  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        await wakeLockRef.current.release();
      }
    } catch {
      // Ignore release errors
    } finally {
      wakeLockRef.current = null;
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;
    try {
      const navWithWakeLock = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!navWithWakeLock.wakeLock) return false;
      wakeLockRef.current = await navWithWakeLock.wakeLock.request('screen');
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!wakeLockEnabled) {
      void releaseWakeLock();
      return;
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && wakeLockEnabled) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseWakeLock();
    };
  }, [wakeLockEnabled, acquireWakeLock, releaseWakeLock]);

  const handleTogglePulpitMode = async () => {
    const next = !isPulpitMode;
    setIsPulpitMode(next);
    if (!next) {
      setActiveSectionId(null);
      if (wakeLockEnabled) {
        setWakeLockEnabled(false);
        await releaseWakeLock();
      }
    } else if (wakeLockSupported && !wakeLockEnabled) {
      const ok = await acquireWakeLock();
      if (ok) setWakeLockEnabled(true);
    }
  };

  const handleToggleWakeLock = async () => {
    if (wakeLockEnabled) {
      setWakeLockEnabled(false);
      await releaseWakeLock();
      toast.info('Bloqueio automático da tela restaurado.');
      return;
    }
    const ok = await acquireWakeLock();
    if (ok) {
      setWakeLockEnabled(true);
      toast.success('Tela mantida acesa para uso no púlpito.');
    } else {
      toast.info('Este navegador não permitiu manter a tela ativa.');
    }
  };

  const handleToggleFocus = (sectionId: string) => {
    setActiveSectionId((prev) => {
      const next = prev === sectionId ? null : sectionId;
      if (next && typeof document !== 'undefined') {
        document.getElementById(`section-${next}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
      return next;
    });
  };

  const handleShareWhatsApp = async () => {
    if (!conference || !session) return;
    const text = formatConferenceSessionShareText({
      conferenceTitle: conference.title,
      session,
      totalAttendance,
    });
    const ok = await copyToClipboard(text);
    if (ok) {
      toast.success('Programação da sessão copiada para colar no WhatsApp!');
    } else {
      toast.error('Não foi possível copiar o resumo neste dispositivo.');
    }
  };

  if (!mounted) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
        </div>
        <RouteLoadingView title="Carregando ata da sessão..." variant="detail" />
      </div>
    );
  }

  if (!conference || !session) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
        </div>
        <EmptyState
          icon="event_busy"
          title="Sessão não encontrada"
          description="Não foi possível localizar esta sessão ou conferência neste dispositivo."
          action={
            <PrimaryButton
              type="button"
              onClick={() => router.push(`/estaca/sumo/conferencias/${conferenceId}`)}
              iconLeft="arrow_back"
            >
              Voltar para Conferência
            </PrimaryButton>
          }
        />
      </div>
    );
  }

  const isOpeningEvent = session.type === 'opening_event';
  const showStakeAffairs =
    !isOpeningEvent &&
    (session.hasStakeAffairs ??
      (session.type === 'general_session' || session.type === 'leadership_session'));
  const generalSustained = session.generalOfficersSustained !== false;
  const stakeSustained = session.stakeOfficersSustained !== false;

  const firstBlockSpeakers = speakersList.filter((s) => s.block === 'first' || !s.block);
  const secondBlockSpeakers = speakersList.filter((s) => s.block === 'second');

  const hasOpeningMusicOrPrayer = Boolean(
    session.chorister ||
      session.organist ||
      session.signLanguageInterpreter ||
      session.preludeMusic ||
      session.welcomeAndAnnouncements ||
      session.openingHymnTitle ||
      session.openingPrayer
  );

  const hasClosingMusicOrPrayer = Boolean(
    session.closingHymnTitle || session.closingPrayer || session.postludeMusic
  );

  // Etapas visíveis para navegação no Modo Púlpito
  const pulpitSteps: Array<{ id: string; label: string }> = [
    { id: 'info', label: '1. Oficiais' },
    ...(isOpeningEvent ? [{ id: 'activity', label: '2. Atividade' }] : []),
    ...(!isOpeningEvent || hasOpeningMusicOrPrayer
      ? [{ id: 'opening', label: isOpeningEvent ? '3. Abertura' : '2. Abertura' }]
      : []),
    ...(showStakeAffairs ? [{ id: 'affairs', label: '3. Assuntos' }] : []),
    ...(!isOpeningEvent || speakersList.length > 0 || session.intermediateHymnTitle
      ? [
          {
            id: 'messages',
            label: showStakeAffairs ? '4. Mensagens' : '3. Mensagens',
          },
        ]
      : []),
    ...(!isOpeningEvent || hasClosingMusicOrPrayer
      ? [
          {
            id: 'closing',
            label: showStakeAffairs ? '5. Encerramento' : '4. Encerramento',
          },
        ]
      : []),
    ...(session.minuteNotes ? [{ id: 'notes', label: 'Notas' }] : []),
  ];

  const activeStepIndex = activeSectionId
    ? pulpitSteps.findIndex((s) => s.id === activeSectionId)
    : -1;

  const stepNumberFor = (id: string) => {
    const idx = pulpitSteps.findIndex((s) => s.id === id);
    return idx >= 0 ? idx + 1 : 1;
  };

  let formattedDate = session.date;
  try {
    const parsed = parseISO(session.date);
    formattedDate = format(parsed, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR });
    formattedDate = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
  } catch {
    // Fallback
  }

  const intermediatePerformerLabel =
    session.intermediateHymnType === 'choir'
      ? session.intermediatePerformer?.trim() || 'Coral da Estaca'
      : session.intermediateHymnType === 'special'
      ? session.intermediatePerformer?.trim() || 'Música Especial'
      : 'Congregação';

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto min-w-0">
      {/* Botão Voltar */}
      <div className="pt-1 print:hidden">
        <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
      </div>

      {/* Topo da Sessão com Barra de Ações */}
      <header className="flex flex-col gap-3 pb-3 border-b border-outline-variant/30 print:border-none">
        <div className="min-w-0">
          <span className="typography-caption font-bold uppercase tracking-wider text-management block truncate">
            {conference.title}
          </span>
          <h1 className="typography-headline text-on-surface mt-0.5">{session.title}</h1>
          <p className="typography-body-sm text-on-surface-variant mt-0.5">
            {formattedDate} {session.startTime ? `· ${session.startTime}` : ''} ·{' '}
            {session.location || 'Sede da Estaca'}
          </p>
        </div>

        {/* Barra de ações mobile-first (todos >= 44px) */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 print:hidden">
          {canManage && (
            <Link
              href={`/estaca/sumo/conferencias/${conferenceId}/sessao/${sessionId}/editar`}
              className="col-span-2 sm:col-span-1 no-underline"
            >
              <PrimaryButton
                type="button"
                iconLeft="edit_note"
                className="w-full sm:w-auto text-xs sm:text-sm font-bold"
              >
                Editar ata
              </PrimaryButton>
            </Link>
          )}

          <SecondaryButton
            type="button"
            onClick={handleTogglePulpitMode}
            iconLeft={isPulpitMode ? 'view_agenda' : 'podium'}
            aria-pressed={isPulpitMode}
            className={cn(
              'w-full sm:w-auto px-3.5 text-xs sm:text-sm font-semibold',
              isPulpitMode &&
                'bg-management-container text-on-management-container border border-management/40 font-bold hover:bg-management-container'
            )}
          >
            {isPulpitMode ? 'Modo Normal' : 'Modo Púlpito'}
          </SecondaryButton>

          <SecondaryButton
            type="button"
            onClick={handleShareWhatsApp}
            iconLeft="content_copy"
            className="w-full sm:w-auto px-3.5 text-xs sm:text-sm font-semibold"
          >
            Copiar resumo
          </SecondaryButton>

          <SecondaryButton
            type="button"
            onClick={() => window.print()}
            iconLeft="print"
            className="hidden sm:inline-flex px-3.5 text-xs sm:text-sm font-semibold"
          >
            Imprimir
          </SecondaryButton>
        </div>
      </header>

      {/* Navegador rápido do Modo Púlpito */}
      {isPulpitMode && (
        <Card className="p-3.5 bg-management-soft border border-management/30 space-y-2.5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-on-management-container">
              <MaterialSymbol name="podium" size={18} />
              <span>Modo Púlpito ativo · Fonte ampliada</span>
            </div>

            <div className="flex items-center gap-2">
              {wakeLockSupported && (
                <button
                  type="button"
                  onClick={handleToggleWakeLock}
                  aria-pressed={wakeLockEnabled}
                  className={cn(
                    'min-h-[36px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 border cursor-pointer',
                    wakeLockEnabled
                      ? 'bg-info-container text-on-info-container border-info-border'
                      : 'bg-surface text-on-surface-variant border-outline-variant'
                  )}
                >
                  <MaterialSymbol
                    name={wakeLockEnabled ? 'visibility' : 'bedtime_off'}
                    size={15}
                  />
                  <span>{wakeLockEnabled ? 'Tela ativa' : 'Manter tela'}</span>
                </button>
              )}

              {activeSectionId && (
                <button
                  type="button"
                  onClick={() => setActiveSectionId(null)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-surface text-on-surface border border-outline-variant text-xs font-bold cursor-pointer"
                >
                  Ver todas
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {pulpitSteps.map((step) => (
              <FilterChip
                key={step.id}
                label={step.label}
                isSelected={activeSectionId === step.id}
                onClick={() => handleToggleFocus(step.id)}
                className="min-h-[44px]"
              />
            ))}
          </div>

          {pulpitSteps.length > 1 && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <SecondaryButton
                type="button"
                disabled={activeStepIndex <= 0}
                onClick={() => {
                  const prevIdx = activeStepIndex <= 0 ? 0 : activeStepIndex - 1;
                  handleToggleFocus(pulpitSteps[prevIdx].id);
                }}
                iconLeft="arrow_back"
                className="flex-1 sm:flex-initial px-3 text-xs"
              >
                Etapa anterior
              </SecondaryButton>
              <PrimaryButton
                type="button"
                onClick={() => {
                  const nextIdx =
                    activeStepIndex < 0
                      ? 0
                      : Math.min(pulpitSteps.length - 1, activeStepIndex + 1);
                  handleToggleFocus(pulpitSteps[nextIdx].id);
                }}
                iconRight="arrow_forward"
                className="flex-1 sm:flex-initial px-3 text-xs"
              >
                {activeStepIndex < 0 ? 'Focar etapa 1' : 'Próxima etapa'}
              </PrimaryButton>
            </div>
          )}
        </Card>
      )}

      {/* 1. DESTAQUE: FREQUÊNCIA REGISTRADA DA SESSÃO (oculto para Atividade de Abertura) */}
      {!isOpeningEvent && (
        <section aria-label="Frequência da Sessão" className="print:hidden">
          <Card className="p-4 sm:p-5 bg-surface border border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant">
                  Frequência Registrada
                </span>
                {totalAttendance > 0 ? (
                  <StatusChip
                    size="sm"
                    variant="success"
                    icon="check_circle"
                    label="Lançada"
                  />
                ) : (
                  <StatusChip size="sm" variant="neutral" label="Pendente" />
                )}
              </div>

              <div className="flex items-baseline gap-2">
                <p className="text-2xl sm:text-3xl font-extrabold text-management tabular-nums">
                  {totalAttendance}
                </p>
                <span className="text-sm font-semibold text-on-surface-variant">
                  pessoas registradas nesta sessão
                </span>
              </div>
            </div>

            <Link
              href={`/estaca/sumo/conferencias/${conferenceId}/frequencia?sessionId=${session.id}`}
              className="no-underline w-full sm:w-auto shrink-0"
            >
              <PrimaryButton
                type="button"
                iconLeft="fact_check"
                className="w-full sm:w-auto text-xs sm:text-sm font-bold"
              >
                {totalAttendance > 0 ? 'Ver / Ajustar contagem' : 'Lançar frequência'}
              </PrimaryButton>
            </Link>
          </Card>
        </section>
      )}

      {/* 2. ATA OFICIAL E ORDEM DO DIA */}
      <div className="space-y-4 pt-1" id="stake-conference-minute-content">
        {/* ETAPA 1: INFORMAÇÕES E OFICIAIS */}
        <SectionCard
          id="info"
          number={stepNumberFor('info')}
          title="Informações e Oficiais da Sessão"
          activeSectionId={activeSectionId}
          onToggleFocus={handleToggleFocus}
          isPulpitMode={isPulpitMode}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                Autoridade Presidente
              </span>
              <p
                className={cn(
                  'font-bold text-on-surface',
                  isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'
                )}
              >
                {session.presidingAuthority || 'Presidente da Estaca'}
              </p>
              {session.presidingAuthorityRole && (
                <p className="text-xs font-semibold text-management">
                  {session.presidingAuthorityRole}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                Líder Dirigente
              </span>
              <p
                className={cn(
                  'font-bold text-on-surface',
                  isPulpitMode ? 'text-lg sm:text-xl' : 'text-base'
                )}
              >
                {session.conductingLeader || 'Presidência da Estaca'}
              </p>
              {session.conductingLeaderRole && (
                <p className="text-xs text-on-surface-variant">
                  {session.conductingLeaderRole}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                Local e Horário
              </span>
              <p className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
                <MaterialSymbol name="location_on" size={18} className="text-management shrink-0" />
                <span>
                  {session.location || 'Capela da Sede da Estaca'}
                  {session.startTime ? ` · ${session.startTime}` : ''}
                </span>
              </p>
            </div>

            {session.onlineUrl && (
              <div className="space-y-1">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                  Transmissão Online
                </span>
                <a
                  href={session.onlineUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-management hover:underline break-all"
                >
                  <MaterialSymbol name="cast" size={18} className="shrink-0" />
                  <span>Abrir link da transmissão</span>
                </a>
              </div>
            )}

            {(session.theme || session.scripture) && (
              <div className="space-y-1 sm:col-span-2 pt-2 border-t border-outline-variant/20">
                {session.theme && (
                  <p className="text-sm sm:text-base font-bold text-on-surface">
                    Tema: &ldquo;{session.theme}&rdquo;
                  </p>
                )}
                {session.scripture && (
                  <p className="text-xs font-semibold text-management flex items-center gap-1.5">
                    <MaterialSymbol name="menu_book" size={16} />
                    <span>{session.scripture}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </SectionCard>

        {/* BLOCO ESPECÍFICO: ATIVIDADE DE ABERTURA */}
        {isOpeningEvent && (
          <SectionCard
            id="activity"
            number={stepNumberFor('activity')}
            title="Detalhes da Atividade de Abertura"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-3.5">
              {session.activityTheme && (
                <div className="space-y-1">
                  <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                    Tema da Atividade
                  </span>
                  <p className="text-base font-bold text-on-surface">{session.activityTheme}</p>
                </div>
              )}

              {session.responsibleOrganizations &&
                session.responsibleOrganizations.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                      Organizações Responsáveis
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {session.responsibleOrganizations.map((org) => (
                        <StatusChip key={org} variant="friend" label={org} />
                      ))}
                    </div>
                  </div>
                )}

              {session.description && (
                <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-sm text-on-surface leading-relaxed">
                  {session.description}
                </div>
              )}

              {!session.activityTheme &&
                (!session.responsibleOrganizations ||
                  session.responsibleOrganizations.length === 0) &&
                !session.description && (
                  <p className="text-xs text-on-surface-variant italic">
                    Nenhum detalhe específico da atividade informado ainda.
                  </p>
                )}
            </div>
          </SectionCard>
        )}

        {/* ETAPA 2: PRELÚDIO, MÚSICOS E ABERTURA */}
        {(!isOpeningEvent || hasOpeningMusicOrPrayer) && (
          <SectionCard
            id="opening"
            number={stepNumberFor('opening')}
            title="Prelúdio, Músicos e Abertura"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/25">
                <div className="space-y-0.5">
                  <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                    Regente de Música
                  </span>
                  <p className="text-sm font-bold text-on-surface">
                    {session.chorister || (
                      <span className="text-on-surface-variant font-normal italic">—</span>
                    )}
                  </p>
                </div>

                <div className="space-y-0.5">
                  <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                    Pianista / Organista
                  </span>
                  <p className="text-sm font-bold text-on-surface">
                    {session.organist || (
                      <span className="text-on-surface-variant font-normal italic">—</span>
                    )}
                  </p>
                </div>

                <div className="space-y-0.5">
                  <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                    Intérprete (LIBRAS)
                  </span>
                  <p className="text-sm font-bold text-on-surface">
                    {session.signLanguageInterpreter || (
                      <span className="text-on-surface-variant font-normal italic">—</span>
                    )}
                  </p>
                </div>
              </div>

              {session.preludeMusic && (
                <div className="text-xs sm:text-sm text-on-surface-variant flex items-center gap-1.5">
                  <MaterialSymbol name="headphones" size={18} className="text-management shrink-0" />
                  <span>
                    Prelúdio: <strong className="text-on-surface">{session.preludeMusic}</strong>
                  </span>
                </div>
              )}

              {session.welcomeAndAnnouncements && (
                <div className="p-3.5 rounded-xl bg-surface-container-low/60 border border-outline-variant/25 text-xs sm:text-sm text-on-surface leading-relaxed">
                  <strong className="block text-management mb-1 uppercase font-bold text-xs">
                    Boas-vindas e Avisos do Púlpito
                  </strong>
                  <span className="whitespace-pre-wrap">{session.welcomeAndAnnouncements}</span>
                </div>
              )}

              <div className="pt-2 border-t border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant">
                  Hino de Abertura
                </span>
                <HymnDisplay
                  number={session.openingHymnNumber}
                  title={session.openingHymnTitle}
                  isPulpit={isPulpitMode}
                />
              </div>

              <div className="pt-2 border-t border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant">
                  Primeira Oração
                </span>
                <p
                  className={cn(
                    'font-bold text-on-surface',
                    isPulpitMode ? 'text-lg sm:text-xl font-extrabold' : 'text-base'
                  )}
                >
                  {session.openingPrayer || (
                    <span className="text-on-surface-variant font-normal italic">—</span>
                  )}
                </p>
              </div>
            </div>
          </SectionCard>
        )}

        {/* ETAPA 3: ASSUNTOS DA ESTACA E MELQUISEDEQUE */}
        {showStakeAffairs && (
          <SectionCard
            id="affairs"
            number={stepNumberFor('affairs')}
            title="Assuntos da Estaca e Apoios"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-4">
              {(generalSustained || stakeSustained) && (
                <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/25 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-management">
                    Votos Canônicos de Apoio da Conferência
                  </p>
                  <div className="space-y-1.5 text-xs sm:text-sm text-on-surface leading-relaxed">
                    {generalSustained && (
                      <p className="flex items-start gap-2">
                        <MaterialSymbol
                          name="check"
                          size={18}
                          className="text-on-success-container shrink-0 mt-0.5"
                        />
                        <span>
                          Apoio às Autoridades Gerais, Setentas de Área e Oficiais Gerais da Igreja.
                        </span>
                      </p>
                    )}
                    {stakeSustained && (
                      <p className="flex items-start gap-2">
                        <MaterialSymbol
                          name="check"
                          size={18}
                          className="text-on-success-container shrink-0 mt-0.5"
                        />
                        <span>
                          Apoio à Presidência da Estaca, Sumo Conselho, Patriarca e Presidências das Organizações Auxiliares.
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* APOIO PARA ORDENAÇÃO AO SACERDÓCIO DE MELQUISEDEQUE */}
              <div className="space-y-2 pt-1 border-t border-outline-variant/20">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm sm:text-base text-on-surface flex items-center gap-2">
                    <IconBadge icon="military_tech" variant="primary" size="sm" />
                    <span>Apoios para o Sacerdócio de Melquisedeque</span>
                  </h3>
                  <span className="text-xs font-semibold text-on-surface-variant">
                    {session.melchizedekOrdinations?.length || 0} candidato(s)
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-info-container/60 border border-info-border text-xs text-on-info-container leading-relaxed italic">
                  &ldquo;Propõe-se que apoiemos os seguintes irmãos para receberem o Sacerdócio de Melquisedeque e serem ordenados ao respectivo ofício. Os que forem a favor queiram manifestar-se pelo voto de apoio.&rdquo;
                </div>

                {!session.melchizedekOrdinations ||
                session.melchizedekOrdinations.length === 0 ? (
                  <p className="text-xs text-on-surface-variant italic py-1">
                    Nenhum irmão indicado para ordenação nesta sessão.
                  </p>
                ) : (
                  <div className="grid gap-2 pt-1">
                    {session.melchizedekOrdinations.map((cand, idx) => (
                      <div
                        key={cand.id || idx}
                        className="p-3 rounded-xl bg-surface border border-outline-variant/35 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container font-bold text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-sm sm:text-base text-on-surface truncate">
                              {cand.name}
                            </p>
                            <p className="text-xs text-on-surface-variant">
                              Para o ofício de <strong>{cand.office}</strong>
                              {cand.unitName ? ` · ${cand.unitName}` : ''}
                            </p>
                          </div>
                        </div>
                        <StatusChip size="sm" variant="success" label="Apoiado" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Desobrigações e Novos Chamados */}
              {((session.stakeReleases && session.stakeReleases.length > 0) ||
                (session.stakeSustainings && session.stakeSustainings.length > 0)) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-outline-variant/20">
                  {session.stakeReleases && session.stakeReleases.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-on-error-container block">
                        Desobrigações e Agradecimentos
                      </span>
                      <div className="space-y-1.5">
                        {session.stakeReleases.map((r, idx) => (
                          <div
                            key={r.id || idx}
                            className="text-xs p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/25"
                          >
                            <strong className="text-on-surface block text-sm">{r.name}</strong>
                            <span className="text-on-surface-variant">{r.calling}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {session.stakeSustainings && session.stakeSustainings.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-management block">
                        Novos Oficiais Apoiados
                      </span>
                      <div className="space-y-1.5">
                        {session.stakeSustainings.map((s, idx) => (
                          <div
                            key={s.id || idx}
                            className="text-xs p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/25"
                          >
                            <strong className="text-on-surface block text-sm">{s.name}</strong>
                            <span className="text-on-surface-variant">{s.calling}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* ETAPA 4: MENSAGENS DO EVANGELHO E MÚSICA */}
        {(!isOpeningEvent || speakersList.length > 0 || session.intermediateHymnTitle) && (
          <SectionCard
            id="messages"
            number={stepNumberFor('messages')}
            title="Mensagens do Evangelho e Hino Intermediário"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-4">
              {/* 1º Bloco de Mensagens */}
              <div className="space-y-2">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                  Primeiro Bloco de Mensagens
                </span>

                {firstBlockSpeakers.length === 0 ? (
                  <p className="text-xs text-on-surface-variant italic py-1">
                    Nenhum orador programado para o primeiro bloco.
                  </p>
                ) : (
                  <div className="grid gap-2">
                    {firstBlockSpeakers.map((spk, idx) => (
                      <div
                        key={spk.id || idx}
                        className="p-3.5 rounded-xl bg-surface border border-outline-variant/35 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container font-bold text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'font-bold text-on-surface',
                                isPulpitMode
                                  ? 'text-lg sm:text-xl font-extrabold'
                                  : 'text-sm sm:text-base'
                              )}
                            >
                              {spk.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant pt-0.5">
                              {spk.role && (
                                <span className="font-semibold text-management">{spk.role}</span>
                              )}
                              {spk.topic && <span>Tema: &ldquo;{spk.topic}&rdquo;</span>}
                            </div>
                          </div>
                        </div>

                        {spk.expectedTime && (
                          <StatusChip size="sm" variant="neutral" label={spk.expectedTime} />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* HINO INTERMEDIÁRIO (CONGREGAÇÃO / CORAL / ESPECIAL) */}
              <div className="p-4 rounded-xl bg-friend-container/60 border border-friend/25 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-friend-container">
                    Hino Intermediário / Apresentação Musical
                  </span>
                  <StatusChip size="sm" variant="friend" label={intermediatePerformerLabel} />
                </div>

                <HymnDisplay
                  number={session.intermediateHymnNumber}
                  title={session.intermediateHymnTitle}
                  performer={session.intermediatePerformer}
                  isPulpit={isPulpitMode}
                />
              </div>

              {/* 2º Bloco de Mensagens */}
              <div className="space-y-2 pt-2 border-t border-outline-variant/20">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block">
                  Segundo Bloco de Mensagens &amp; Autoridade Presidente
                </span>

                {secondBlockSpeakers.length === 0 ? (
                  <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25 text-xs text-on-surface-variant">
                    <p>
                      Composto pelos Conselheiros da Estaca, Presidente da Estaca e discurso de encerramento pela{' '}
                      <strong className="text-on-surface">Autoridade Presidente</strong> (
                      {session.presidingAuthority || 'Presidente da Estaca'}).
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-2">
                    {secondBlockSpeakers.map((spk, idx) => (
                      <div
                        key={spk.id || idx}
                        className="p-3.5 rounded-xl bg-surface border border-outline-variant/35 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 h-7 rounded-full bg-management-container text-on-management-container font-bold text-xs flex items-center justify-center shrink-0">
                            {firstBlockSpeakers.length + idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'font-bold text-on-surface',
                                isPulpitMode
                                  ? 'text-lg sm:text-xl font-extrabold'
                                  : 'text-sm sm:text-base'
                              )}
                            >
                              {spk.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant pt-0.5">
                              {spk.role && (
                                <span className="font-semibold text-management">{spk.role}</span>
                              )}
                              {spk.topic && <span>Tema: &ldquo;{spk.topic}&rdquo;</span>}
                            </div>
                          </div>
                        </div>

                        {spk.expectedTime && (
                          <StatusChip size="sm" variant="neutral" label={spk.expectedTime} />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </SectionCard>
        )}

        {/* ETAPA 5: ENCERRAMENTO */}
        {(!isOpeningEvent || hasClosingMusicOrPrayer) && (
          <SectionCard
            id="closing"
            number={stepNumberFor('closing')}
            title="Encerramento"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant">
                  Último Hino / Hino de Encerramento
                </span>
                <HymnDisplay
                  number={session.closingHymnNumber}
                  title={session.closingHymnTitle}
                  isPulpit={isPulpitMode}
                />
              </div>

              <div className="pt-2 border-t border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant">
                  Última Oração / Oração de Encerramento
                </span>
                <p
                  className={cn(
                    'font-bold text-on-surface',
                    isPulpitMode ? 'text-lg sm:text-xl font-extrabold' : 'text-base'
                  )}
                >
                  {session.closingPrayer || (
                    <span className="text-on-surface-variant font-normal italic">—</span>
                  )}
                </p>
              </div>

              {session.postludeMusic && (
                <div className="pt-2 border-t border-outline-variant/20 text-xs sm:text-sm text-on-surface-variant flex items-center gap-1.5">
                  <MaterialSymbol name="headphones" size={18} className="text-management shrink-0" />
                  <span>
                    Pós-lúdio: <strong className="text-on-surface">{session.postludeMusic}</strong>
                  </span>
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {/* ETAPA 6: ANOTAÇÕES E ATAS LIVRES */}
        {session.minuteNotes && (
          <SectionCard
            id="notes"
            number={stepNumberFor('notes')}
            title="Anotações e Ata Oficial da Reunião"
            activeSectionId={activeSectionId}
            onToggleFocus={handleToggleFocus}
            isPulpitMode={isPulpitMode}
          >
            <div className="p-3.5 rounded-xl bg-surface-container-low/60 border border-outline-variant/25 text-xs sm:text-sm text-on-surface whitespace-pre-wrap leading-relaxed">
              {session.minuteNotes}
            </div>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
