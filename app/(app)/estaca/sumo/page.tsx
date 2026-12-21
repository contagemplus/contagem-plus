'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  canAccessStakeModuleCard,
  canEditStakeModuleCard,
} from '@/lib/services/account-permissions';
import {
  getStakeSumoHomeOverview,
  buildCouncilMeetingInviteMessage,
  type StakeSumoHomeOverview,
  type StakeSumoNavigationCard,
} from '@/lib/services/stake-sumo-home';
import { MissionaryCoordinationHomeCard } from '@/components/stake/management/missionary-coordination-home-card';
import {
  canManageCouncilMeetings,
  getDayOfWeekName,
} from '@/lib/services/stake-council';
import { copyToClipboard } from '@/lib/utils';

function getSundayOrdinalInMonth(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = dateStr.trim().split('-');
  if (parts.length !== 3) return '';
  const [year, month, day] = parts.map(Number);
  if (!year || !month || !day) return '';
  const date = new Date(year, month - 1, day);
  if (date.getDay() !== 0) return '';
  const ordinal = Math.ceil(day / 7);
  return `${ordinal}º Domingo`;
}

const DEFAULT_NAVIGATION_CARDS: StakeSumoNavigationCard[] = [
  {
    id: 'lideranca',
    title: 'Liderança da Estaca',
    description: 'Presidência, Sumo Conselho e organizações auxiliares.',
    icon: 'supervisor_account',
    href: '/estaca/sumo/lideranca',
    available: true,
    statusBadge: 'Acessar',
  },
  {
    id: 'guia',
    title: 'Guia de Atuação',
    description: 'Unidades e responsabilidades dos conselheiros.',
    icon: 'task_alt',
    href: '/estaca/sumo/guia-atuacao',
    available: true,
    statusBadge: 'Acessar',
  },
  {
    id: 'mordomias',
    title: 'Mordomia e Designações',
    description: 'Orientações personalizadas conforme as mordomias do membro.',
    icon: 'menu_book',
    href: '/estaca/sumo/mordomias',
    available: true,
    statusBadge: 'Acessar',
  },
  {
    id: 'escalas',
    title: 'Oradores de 4° domingo',
    description: 'Escala e temas de discursos de 4º Domingo nas unidades.',
    icon: 'record_voice_over',
    href: '/estaca/sumo/escalas',
    available: true,
    statusBadge: 'Acessar',
  },
  {
    id: 'conferencias',
    title: 'Conferências da Estaca',
    description: 'Planejamento e histórico das conferências da Estaca.',
    icon: 'diversity_3',
    href: '/estaca/sumo/conferencias',
    available: true,
    statusBadge: 'Acessar',
  },
  {
    id: 'conferencias-unidades',
    title: 'Conferências das Unidades',
    description: 'Datas, horários e liderança das conferências das alas e ramos.',
    icon: 'event',
    href: '/estaca/sumo/conferencias-unidades',
    available: true,
    statusBadge: 'Acessar',
  },
];

export default function SumoPage() {
  const { stake } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);
  const [copiedMeeting, setCopiedMeeting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  let overview: StakeSumoHomeOverview = {
    stake: {
      id: stake?.id || '',
      name: stake?.name || 'Estaca Contagem',
    },
    metrics: {
      activeCallingsCount: 0,
      activeAssignmentsCount: 0,
      activeOrganizationsCount: 0,
      councilPendingCount: 0,
      nextMeetingInfo: undefined,
    },
    navigationCards: DEFAULT_NAVIGATION_CARDS,
    smartCards: {
      nextMeeting: null,
      myAssignments: null,
      fourthSundaySchedule: null,
      upcomingConference: null,
    },
  };

  if (mounted && stake?.id) {
    try {
      overview = getStakeSumoHomeOverview(stake.id, {
        currentMemberId: user?.id,
      });
    } catch (err) {
      console.error('Erro ao obter visão geral do SUMO:', err);
    }
  }

  const handleCopyCouncilMeeting = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!nextMeeting) return;

    const message = buildCouncilMeetingInviteMessage(nextMeeting);
    const success = await copyToClipboard(message);

    if (success) {
      setCopiedMeeting(true);
      toast.success('Mensagem copiada');
      setTimeout(() => setCopiedMeeting(false), 2500);
    } else {
      toast.error('Não foi possível copiar a mensagem.');
    }
  };

  const handleFutureCardClick = (card: StakeSumoNavigationCard) => {
    toast.info(`A área de ${card.title} estará disponível na próxima etapa do CONSELHO.`);
  };

  void dbTick;
  const resolveConselhoCardId = (id: string) =>
    id === 'conferencias-unidades' ? 'conferencias_unidades' : id;

  const navigationCards = Array.from(
    new Map(overview.navigationCards.map((c) => [c.id, c])).values()
  ).filter(
    (card) =>
      !user ||
      !stake?.id ||
      canAccessStakeModuleCard(user, 'conselho', resolveConselhoCardId(card.id), stake.id)
  );
  const { smartCards } = overview;
  const nextMeeting = smartCards.nextMeeting;
  const myAssignments = smartCards.myAssignments;
  const pendingMinutesCount = overview.metrics.councilPendingCount ?? 0;

  const canManage =
    mounted && stake?.id
      ? user
        ? canEditStakeModuleCard(user, 'conselho', 'reuniao_sumo', stake.id)
        : canManageCouncilMeetings(null, stake.id)
      : false;

  const nextMeetingDayLabel = nextMeeting
    ? [getDayOfWeekName(nextMeeting.date), getSundayOrdinalInMonth(nextMeeting.date)]
        .filter(Boolean)
        .join(' · ')
    : '';

  const visibleTopics = nextMeeting ? nextMeeting.agendaTopics.slice(0, 3) : [];
  const hiddenTopicsCount = nextMeeting
    ? Math.max(0, nextMeeting.agendaTopics.length - visibleTopics.length)
    : 0;
  const releasedCount = nextMeeting?.callingsReleased?.length ?? 0;
  const sustainedCount = nextMeeting?.callingsSustained?.length ?? 0;
  const hasPrayers = Boolean(nextMeeting?.firstPrayer || nextMeeting?.closingPrayer);

  return (
    <div className="space-y-6 sm:space-y-8" id="stake-conselho-container">
      {/* 1. Cabeçalho Institucional */}
      <header className="space-y-1.5" id="stake-conselho-header">
        <span className="sr-only">{stake?.name || 'Estaca Contagem'}</span>
        <h1 className="text-2xl sm:text-3xl font-bold text-management tracking-tight">
          Conselho da Estaca
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant max-w-2xl leading-relaxed">
          Reuniões, responsabilidades e informações do Conselho da Estaca
        </p>
      </header>

      {/* 2. Cards Principais: Reunião do Sumo Conselho e Coordenação Missionária */}
      <section aria-label="Acompanhamento e Reuniões" className="space-y-4" id="stake-sumo-main-cards">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {/* Card 1: Reunião do Sumo Conselho (Resumo compacto + ações diretas) */}
          {nextMeeting ? (
            <Card
              id="smart-card-next-meeting"
              className="p-4 sm:p-5 border border-management/30 bg-surface-container-lowest rounded-2xl h-full flex flex-col justify-between gap-4"
            >
              <div className="space-y-3.5">
                {/* Cabeçalho: ícone circular + título + botão Copiar */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-full bg-management/10 text-management flex items-center justify-center shrink-0 mt-0.5">
                      <MaterialSymbol name="calendar_month" size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-on-surface text-base sm:text-lg tracking-tight">
                        Reunião do Sumo Conselho
                      </h3>
                      <p className="text-xs font-semibold uppercase tracking-wider text-management">
                        Próxima reunião
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        <StatusChip
                          label={nextMeeting.relativeDays}
                          variant={nextMeeting.relativeDays === 'Hoje' ? 'warning' : 'info'}
                        />
                        <StatusChip
                          label={
                            nextMeeting.formatLabel ||
                            (nextMeeting.format === 'online' ? 'Online' : 'Presencial')
                          }
                          variant={nextMeeting.format === 'online' ? 'info' : 'neutral'}
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyCouncilMeeting}
                    title="Copiar mensagem da reunião para WhatsApp"
                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl border transition shadow-2xs active:scale-95 cursor-pointer shrink-0 ${
                      copiedMeeting
                        ? 'bg-success-container text-on-success-container border-success-border'
                        : 'bg-surface-container-low hover:bg-surface-container text-management border-outline-variant/30 hover:border-management/40'
                    }`}
                  >
                    <MaterialSymbol
                      name={copiedMeeting ? 'check' : 'content_copy'}
                      size={15}
                      className={copiedMeeting ? 'text-on-success-container' : 'text-management'}
                    />
                    <span>{copiedMeeting ? 'Copiada' : 'Copiar'}</span>
                  </button>
                </div>

                {/* Bloco de Destaque: Data, Horário e Local / Modalidade */}
                <div className="rounded-xl bg-surface-container-low p-3.5 space-y-2 border border-outline-variant/25">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base sm:text-lg font-extrabold text-on-surface tracking-tight">
                        {nextMeeting.displayDate}
                      </p>
                      {nextMeetingDayLabel && (
                        <p className="text-xs font-medium text-on-surface-variant">
                          {nextMeetingDayLabel}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface border border-outline-variant/40 text-sm font-bold text-management shrink-0">
                      <MaterialSymbol name="schedule" size={16} />
                      <span>{nextMeeting.time || '06:30'}</span>
                    </span>
                  </div>

                  <div className="pt-2 border-t border-outline-variant/20 flex items-center gap-2 text-xs text-on-surface-variant">
                    <MaterialSymbol
                      name={nextMeeting.format === 'online' ? 'videocam' : 'location_on'}
                      size={16}
                      className="text-management shrink-0"
                    />
                    <span className="truncate font-medium text-on-surface">
                      {nextMeeting.format === 'online'
                        ? nextMeeting.onlineUrl
                          ? 'Transmissão online configurada'
                          : 'Reunião online (link pendente)'
                        : nextMeeting.location || 'Sede da Estaca'}
                    </span>
                  </div>
                </div>

                {/* Pílulas de resumo de votações e orações (apenas contadores compactos) */}
                {(releasedCount > 0 || sustainedCount > 0 || hasPrayers) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {releasedCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-warning-container text-on-warning-container border border-warning-border">
                        <MaterialSymbol name="person_remove" size={13} />
                        <span>
                          {releasedCount} {releasedCount === 1 ? 'desobrigação' : 'desobrigações'}
                        </span>
                      </span>
                    )}
                    {sustainedCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-info-container text-on-info-container border border-info-border">
                        <MaterialSymbol name="how_to_reg" size={13} />
                        <span>
                          {sustainedCount} {sustainedCount === 1 ? 'apoio' : 'apoios'}
                        </span>
                      </span>
                    )}
                    {hasPrayers && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-neutral-container text-on-neutral-container border border-outline-variant/40">
                        <MaterialSymbol name="record_voice_over" size={13} />
                        <span>Orações definidas</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Prévia enxuta dos assuntos (máx. 3) */}
                {visibleTopics.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">
                      Assuntos da pauta ({nextMeeting.agendaTopics.length})
                    </span>
                    <ul className="space-y-1">
                      {visibleTopics.map((topic, idx) => (
                        <li
                          key={idx}
                          className="text-xs sm:text-sm text-on-surface flex items-start gap-2 bg-surface-container-low/60 px-2.5 py-1.5 rounded-lg"
                        >
                          <span className="font-bold text-management shrink-0">{idx + 1}.</span>
                          <span className="line-clamp-1">{topic}</span>
                        </li>
                      ))}
                    </ul>
                    {hiddenTopicsCount > 0 && (
                      <p className="text-[11px] font-semibold text-management pl-1">
                        +{hiddenTopicsCount}{' '}
                        {hiddenTopicsCount === 1 ? 'assunto adicional na ata' : 'assuntos adicionais na ata'}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Rodapé padronizado com ações diretas (sem button dentro de Link) */}
              <div className="pt-3 border-t border-outline-variant/20 flex flex-wrap items-center gap-2">
                {nextMeeting.format === 'online' && nextMeeting.onlineUrl ? (
                  <>
                    <a
                      href={nextMeeting.onlineUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="no-underline flex-1 min-w-[120px]"
                    >
                      <PrimaryButton iconLeft="videocam" className="w-full min-h-[44px] justify-center text-xs sm:text-sm">
                        Entrar
                      </PrimaryButton>
                    </a>
                    <Link
                      href={`/estaca/sumo/reunioes/${nextMeeting.id}`}
                      className="no-underline flex-1 min-w-[120px]"
                    >
                      <SecondaryButton iconLeft="menu_book" className="w-full min-h-[44px] justify-center text-xs sm:text-sm">
                        Abrir ata
                      </SecondaryButton>
                    </Link>
                  </>
                ) : (
                  <Link
                    href={`/estaca/sumo/reunioes/${nextMeeting.id}`}
                    className="no-underline flex-1 min-w-[130px]"
                  >
                    <PrimaryButton iconLeft="menu_book" className="w-full min-h-[44px] justify-center text-xs sm:text-sm">
                      Abrir ata
                    </PrimaryButton>
                  </Link>
                )}

                <Link
                  href="/estaca/sumo/reunioes"
                  className="no-underline w-full sm:w-auto"
                >
                  <SecondaryButton iconLeft="calendar_month" className="w-full sm:w-auto min-h-[44px] justify-center text-xs sm:text-sm">
                    Ver reuniões
                  </SecondaryButton>
                </Link>
              </div>
            </Card>
          ) : (
            <Card
              id="smart-card-next-meeting-empty"
              className="p-4 sm:p-5 border border-management/30 bg-surface-container-lowest rounded-2xl h-full flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-management/10 text-management flex items-center justify-center shrink-0 mt-0.5">
                    <MaterialSymbol name="calendar_month" size={22} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="font-bold text-on-surface text-base sm:text-lg tracking-tight">
                      Reunião do Sumo Conselho
                    </h3>
                    <p className="text-xs font-semibold uppercase tracking-wider text-management">
                      Próxima reunião
                    </p>
                    <p className="text-sm text-on-surface-variant pt-0.5">
                      Nenhuma reunião programada no momento.
                    </p>
                  </div>
                </div>

                {pendingMinutesCount > 0 && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-warning-container text-on-warning-container border border-warning-border text-xs font-semibold">
                    <MaterialSymbol name="pending_actions" size={16} className="shrink-0" />
                    <span>
                      {pendingMinutesCount}{' '}
                      {pendingMinutesCount === 1
                        ? 'ata pendente de conclusão no histórico'
                        : 'atas pendentes de conclusão no histórico'}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-outline-variant/20 flex flex-wrap items-center gap-2">
                {canManage ? (
                  <>
                    <Link href="/estaca/sumo/reunioes/nova" className="no-underline flex-1 min-w-[140px]">
                      <PrimaryButton iconLeft="add" className="w-full min-h-[44px] justify-center text-xs sm:text-sm">
                        Agendar reunião
                      </PrimaryButton>
                    </Link>
                    <Link href="/estaca/sumo/reunioes" className="no-underline flex-1 min-w-[140px]">
                      <SecondaryButton iconLeft="history" className="w-full min-h-[44px] justify-center text-xs sm:text-sm">
                        Ver reuniões
                      </SecondaryButton>
                    </Link>
                  </>
                ) : (
                  <Link href="/estaca/sumo/reunioes" className="no-underline w-full">
                    <SecondaryButton iconLeft="history" className="w-full min-h-[44px] justify-center text-xs sm:text-sm">
                      Ver programação e histórico
                    </SecondaryButton>
                  </Link>
                )}
              </div>
            </Card>
          )}

          {/* Card 2: Coordenação Missionária (Fixo ao lado da Reunião do Sumo) */}
          <MissionaryCoordinationHomeCard stakeId={stake.id} />
        </div>

        {/* Minhas Mordomias (Se houver para o usuário conectado, exibido de forma complementar) */}
        {myAssignments && (
          <Card
            id="smart-card-my-assignments"
            className="p-4 sm:p-5 border border-outline-variant/30 bg-surface-container-lowest rounded-2xl flex flex-col justify-between gap-3"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-primary-container/50 text-primary flex items-center justify-center shrink-0">
                  <MaterialSymbol name="task_alt" size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-on-surface text-base">
                    Minhas Mordomias
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Responsabilidades de {myAssignments.memberName}
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                {myAssignments.assignments.map(a => (
                  <div
                    key={a.id}
                    className="bg-surface-container-low/60 p-2.5 rounded-lg space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs sm:text-sm font-semibold text-on-surface">
                        {a.title}
                      </span>
                      <span className="text-[10px] font-medium text-on-surface-variant px-2 py-0.5 bg-surface-container rounded-full">
                        {a.responsibilityType}
                      </span>
                    </div>
                    {a.relatedUnitNames.length > 0 && (
                      <p className="text-xs text-on-surface-variant">
                        Unidades: {a.relatedUnitNames.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-outline-variant/20">
              <span className="text-xs text-on-surface-variant">
                {myAssignments.assignments.length} designação(ões) ativa(s)
              </span>
            </div>
          </Card>
        )}
      </section>

      {/* 3. Cards de Navegação da Estaca */}
      <section aria-label="Navegação da Estaca" id="stake-sumo-navigation">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {navigationCards.map(card => {
            const cardContent = (
              <Card
                id={`sumo-nav-${card.id}`}
                isClickable
                className={`p-4 sm:p-5 border transition-all group h-full flex flex-col justify-between ${
                  card.available
                    ? 'border-management/30 hover:border-management hover:bg-surface-container-lowest cursor-pointer'
                    : 'border-outline-variant/30 hover:border-outline-variant hover:bg-surface-container-low/30 cursor-pointer'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        card.available
                          ? 'bg-management/10 text-management group-hover:bg-management/20'
                          : 'bg-surface-container-high text-on-surface-variant group-hover:bg-surface-container-highest'
                      }`}
                    >
                      <MaterialSymbol name={card.icon} size={22} />
                    </div>

                    {!card.available && (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap text-on-surface-variant/80 bg-surface-container-low border-outline-variant/30">
                        {card.statusBadge}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h3
                      className={`font-semibold text-base transition-colors ${
                        card.available
                          ? 'text-on-surface group-hover:text-management'
                          : 'text-on-surface'
                      }`}
                    >
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </div>

                {!card.available && (
                  <div className="pt-3 mt-2 border-t border-outline-variant/15 flex items-center text-xs">
                    <span className="text-on-surface-variant/70">
                      Módulo planejado
                    </span>
                  </div>
                )}
              </Card>
            );

            if (card.available) {
              return (
                <Link key={card.id} href={card.href} className="block no-underline">
                  {cardContent}
                </Link>
              );
            }

            return (
              <div
                key={card.id}
                onClick={() => handleFutureCardClick(card)}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleFutureCardClick(card);
                  }
                }}
                className="block outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
                aria-label={`${card.title} (Em breve)`}
              >
                {cardContent}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
