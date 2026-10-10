'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  toast,
  AppDialog,
  SecondaryButton,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import {
  getStakeSumoHomeOverview,
  buildCouncilMeetingInviteMessage,
  type StakeSumoHomeOverview,
  type StakeSumoNavigationCard,
} from '@/lib/services/stake-sumo-home';
import { MissionaryCoordinationHomeCard } from '@/components/stake/management/missionary-coordination-home-card';
import { canManageCouncilMeetings } from '@/lib/services/stake-council';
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
    id: 'mordomias',
    title: 'Mordomias e Acompanhamento',
    description: 'Unidades e responsabilidades dos conselheiros.',
    icon: 'task_alt',
    href: '/estaca/sumo/mordomias',
    available: true,
    statusBadge: 'Acessar',
  },
  {
    id: 'escalas',
    title: 'Escalas',
    description: 'Escala de discursos de 4º Domingo.',
    icon: 'record_voice_over',
    href: '/estaca/sumo/escalas',
    available: false,
    statusBadge: 'Em breve',
  },
  {
    id: 'conferencias',
    title: 'Conferências',
    description: 'Planejamento e histórico das conferências.',
    icon: 'diversity_3',
    href: '/estaca/sumo/conferencias',
    available: false,
    statusBadge: 'Em breve',
  },
  {
    id: 'guia',
    title: 'Guia de Atuação',
    description: 'Orientações personalizadas conforme as mordomias do membro.',
    icon: 'menu_book',
    href: '/estaca/sumo/guia-atuacao',
    available: true,
    statusBadge: 'Acessar',
  },
  {
    id: 'recursos',
    title: 'Recursos',
    description: 'Guias e referências administrativas.',
    icon: 'menu_book',
    href: '/estaca/sumo/recursos',
    available: false,
    statusBadge: 'Em breve',
  },
];

export default function SumoPage() {
  const { stake } = useStakeScope();
  const { user } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [selectedMeetingDetailsOpen, setSelectedMeetingDetailsOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMeeting, setCopiedMeeting] = useState(false);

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

  const handleFutureCardClick = (card: StakeSumoNavigationCard) => {
    toast.info(`A área de ${card.title} estará disponível na próxima etapa do CONSELHO.`);
  };

  const { navigationCards, smartCards } = overview;
  const nextMeeting = smartCards.nextMeeting;
  const myAssignments = smartCards.myAssignments;
  const upcomingConference = smartCards.upcomingConference;

  const canManage = mounted && user && stake?.id ? canManageCouncilMeetings(user, stake.id) : false;

  return (
    <div className="space-y-6 sm:space-y-8" id="stake-conselho-container">
      {/* 1. Cabeçalho Institucional */}
      <header className="space-y-1.5" id="stake-conselho-header">
        <p className="text-sm font-medium text-primary">{stake?.name || 'Estaca Contagem'}</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-management tracking-tight">
          Conselho da Estaca
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant max-w-2xl leading-relaxed">
          Reuniões, responsabilidades e informações do Conselho da Estaca
        </p>
      </header>

      {/* 2. Reunião do Sumo Conselho (SEMPRE EXIBIDO) e Mordomias */}
      <section aria-label="Eventos e Acompanhamento" className="space-y-4" id="stake-sumo-smart-cards">
        <div className={`grid grid-cols-1 ${myAssignments ? 'lg:grid-cols-2' : ''} gap-4`}>
          {/* Card: Reunião do Sumo Conselho (área toda clicável quando agendada, ou estado vazio com ação clara) */}
          {nextMeeting ? (
            <Card
              id="smart-card-next-meeting"
              isClickable
              onClick={() => setSelectedMeetingDetailsOpen(true)}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedMeetingDetailsOpen(true);
                }
              }}
              className="p-5 sm:p-6 border border-management/20 hover:border-management bg-surface-container-lowest flex flex-col justify-between gap-4 cursor-pointer transition group"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-management/10 text-management flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-management/15 transition-colors">
                      <MaterialSymbol name="calendar_month" size={22} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="font-bold text-on-surface text-base sm:text-lg tracking-tight group-hover:text-management transition-colors">
                        Reunião do Sumo Conselho
                      </h3>
                      <p className="text-xs font-semibold uppercase tracking-wider text-management">
                        Próxima reunião
                      </p>

                      {/* Informações: Data, Horário e Formato */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs sm:text-sm text-on-surface-variant">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                          <MaterialSymbol name="calendar_today" size={16} className="text-management" />
                          <span>{nextMeeting.displayDate}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                          <MaterialSymbol name="schedule" size={16} className="text-management" />
                          <span>{nextMeeting.time || '06:30'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                          <MaterialSymbol
                            name={nextMeeting.format === 'online' ? 'videocam' : 'location_on'}
                            size={16}
                            className="text-management"
                          />
                          <span>{nextMeeting.formatLabel || (nextMeeting.format === 'online' ? 'Online' : 'Presencial')}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Botão Copiar compacto alinhado no canto superior direito */}
                  <div className="shrink-0 self-start">
                    <button
                      type="button"
                      onClick={handleCopyCouncilMeeting}
                      title="Copiar mensagem da reunião para WhatsApp"
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border transition shadow-2xs active:scale-95 cursor-pointer ${
                        copiedMeeting
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-surface-container-low hover:bg-surface-container text-management border-outline-variant/30 hover:border-management/40'
                      }`}
                    >
                      <MaterialSymbol
                        name={copiedMeeting ? 'check' : 'content_copy'}
                        size={15}
                        className={copiedMeeting ? 'text-emerald-600' : 'text-management'}
                      />
                      <span>{copiedMeeting ? 'Mensagem copiada' : 'Copiar'}</span>
                    </button>
                  </div>
                </div>

                {/* Assuntos da reunião */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
                    Assuntos da reunião
                  </span>
                  {nextMeeting.agendaTopics && nextMeeting.agendaTopics.length > 0 ? (
                    <ul className="space-y-1">
                      {nextMeeting.agendaTopics.slice(0, 3).map((topic, idx) => (
                        <li
                          key={idx}
                          className="text-xs sm:text-sm text-on-surface flex items-start gap-2 bg-surface-container-low/60 p-2 rounded-lg"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-management mt-1.5 shrink-0" />
                          <span className="line-clamp-2">{topic}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-on-surface-variant italic bg-surface-container-low/40 p-2 rounded-lg">
                      Pauta em elaboração pela Presidência da Estaca.
                    </p>
                  )}
                </div>
              </div>

              {/* Rodapé com indicação clara à direita */}
              <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-end text-xs">
                <span className="font-semibold text-management flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                  Visualizar detalhes →
                </span>
              </div>
            </Card>
          ) : (
            <Card
              id="smart-card-next-meeting-empty"
              className="p-5 sm:p-6 border border-management/20 bg-surface-container-lowest flex flex-col justify-between gap-4"
            >
              <div className="space-y-3.5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-management/10 text-management flex items-center justify-center shrink-0 mt-0.5">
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
                      Nenhuma reunião programada
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between gap-3">
                <span className="text-xs text-on-surface-variant">
                  Conselho da Estaca
                </span>
                <Link href="/estaca/sumo/reunioes?create=true" className="no-underline">
                  <PrimaryButton iconLeft="add" className="text-xs">
                    Programar reunião
                  </PrimaryButton>
                </Link>
              </div>
            </Card>
          )}

          {/* Smart Card: Minhas Mordomias (Condicional para líderes com atribuição) */}
          {myAssignments && (
            <Card
              id="smart-card-my-assignments"
              className="p-5 sm:p-6 border border-outline-variant/30 bg-surface-container-lowest flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary-container/50 text-primary flex items-center justify-center shrink-0">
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
        </div>
      </section>

      {/* Card: Coordenação Missionária (Painel de acompanhamento mensal) */}
      <section aria-label="Coordenação Missionária" className="space-y-3">
        <MissionaryCoordinationHomeCard stakeId={stake.id} />
      </section>

      {/* 4. Cards Principais de Navegação (6 Cards Oficiais) */}
      <section aria-label="Navegação administrativa do CONSELHO" className="space-y-3" id="stake-sumo-navigation">
        <div>
          <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-on-surface-variant">
            Navegação do CONSELHO
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Estrutura administrativa da liderança e deliberações da Estaca
          </p>
        </div>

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
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        card.available
                          ? 'bg-management/10 text-management group-hover:bg-management/20'
                          : 'bg-surface-container-high text-on-surface-variant group-hover:bg-surface-container-highest'
                      }`}
                    >
                      <MaterialSymbol name={card.icon} size={22} />
                    </div>

                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${
                        card.available
                          ? 'text-management bg-management/10 border-management/20'
                          : 'text-on-surface-variant/80 bg-surface-container-low border-outline-variant/30'
                      }`}
                    >
                      {card.statusBadge}
                    </span>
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

                <div className="pt-3 mt-2 border-t border-outline-variant/15 flex items-center justify-between text-xs">
                  <span
                    className={
                      card.available
                        ? 'font-medium text-management'
                        : 'text-on-surface-variant/70'
                    }
                  >
                    {card.available ? 'Abrir painel' : 'Módulo planejado'}
                  </span>
                  <MaterialSymbol
                    name="arrow_forward"
                    size={16}
                    className={`transition-transform ${
                      card.available
                        ? 'text-management group-hover:translate-x-1'
                        : 'text-on-surface-variant/50'
                    }`}
                  />
                </div>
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


      {/* Smart Card: Próxima Conferência da Estaca */}
      {upcomingConference && (
        <section aria-label="Próxima Conferência da Estaca" className="space-y-3">
          <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-on-surface-variant">
            Próxima Conferência da Estaca
          </h2>
          <Link href={`/estaca/sumo/conferencias/${upcomingConference.id}`} className="block no-underline">
            <Card className="p-5 border border-management/20 bg-surface-container-lowest flex gap-4 items-start">
              <div className="w-10 h-10 rounded-xl bg-management/10 text-management flex items-center justify-center shrink-0">
                <MaterialSymbol name="diversity_3" size={22} />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-on-surface">{upcomingConference.title}</h3>
                {upcomingConference.date && (
                  <p className="text-sm text-on-surface-variant">{upcomingConference.date}</p>
                )}
                {upcomingConference.theme && (
                  <p className="text-sm text-on-surface-variant">Tema: {upcomingConference.theme}</p>
                )}
              </div>
            </Card>
          </Link>
        </section>
      )}

      {/* Diálogo de Detalhes da Próxima Reunião */}
      {nextMeeting && selectedMeetingDetailsOpen && (
        <AppDialog
          isOpen={selectedMeetingDetailsOpen}
          onClose={() => setSelectedMeetingDetailsOpen(false)}
          title="Detalhes da Reunião do Sumo Conselho"
          className="max-w-lg"
        >
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/30">
              <div className="space-y-0.5">
                <span className="text-xs text-on-surface-variant font-medium">Data e Horário</span>
                <p className="text-base font-bold text-on-surface">
                  {nextMeeting.displayDate} · {nextMeeting.time || '06:30'}
                </p>
                {getSundayOrdinalInMonth(nextMeeting.date) && (
                  <p className="text-xs font-semibold text-management">
                    {getSundayOrdinalInMonth(nextMeeting.date)}
                  </p>
                )}
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-management/10 text-management border border-management/20 flex items-center gap-1">
                <MaterialSymbol name={nextMeeting.format === 'online' ? 'videocam' : 'location_on'} size={14} />
                {nextMeeting.formatLabel || (nextMeeting.format === 'online' ? 'Online' : 'Presencial')}
              </span>
            </div>

            {(nextMeeting.location || nextMeeting.onlineUrl) && (
              <div className="text-xs sm:text-sm bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/20 flex items-start gap-2.5">
                <MaterialSymbol
                  name={nextMeeting.format === 'online' ? 'videocam' : 'location_on'}
                  size={19}
                  className="text-management shrink-0 mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-on-surface">
                      {nextMeeting.format === 'online' ? 'Transmissão Online:' : 'Local da reunião:'}
                    </span>
                    {nextMeeting.format === 'online' && nextMeeting.onlineUrl && (
                      <button
                        type="button"
                        onClick={async () => {
                          const url = nextMeeting.onlineUrl || '';
                          const success = await copyToClipboard(url);
                          if (success) {
                            setCopiedLink(true);
                            toast.success('Link copiado');
                            setTimeout(() => setCopiedLink(false), 2000);
                          } else {
                            toast.error('Não foi possível copiar o link.');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-management/10 text-xs font-semibold text-management hover:bg-management/20 transition-colors cursor-pointer border border-management/20"
                        title="Copiar link da reunião"
                      >
                        <MaterialSymbol name={copiedLink ? 'check' : 'content_copy'} size={15} />
                        <span>{copiedLink ? 'Link copiado' : 'Copiar link'}</span>
                      </button>
                    )}
                  </div>
                  <p className="text-on-surface-variant break-all mt-1">
                    {nextMeeting.onlineUrl || nextMeeting.location}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Assunto da reunião
              </h4>
              {nextMeeting.agendaTopics && nextMeeting.agendaTopics.length > 0 ? (
                <div className="space-y-1.5">
                  {nextMeeting.agendaTopics.map((topic, i) => (
                    <div
                      key={i}
                      className="text-xs sm:text-sm text-on-surface flex items-start gap-2 bg-surface-container-lowest p-2.5 rounded-lg border border-outline-variant/20"
                    >
                      <span className="font-bold text-management text-xs mt-0.5">{i + 1}.</span>
                      <span>{topic}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant italic p-3 bg-surface-container-lowest rounded-lg border border-outline-variant/20">
                  Nenhum assunto programado formalmente até o momento.
                </p>
              )}
            </div>

            {nextMeeting.notes && (
              <div className="space-y-1">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Orientações e Anotações
                </h4>
                <p className="text-xs sm:text-sm text-on-surface-variant bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/20 whitespace-pre-line">
                  {nextMeeting.notes}
                </p>
              </div>
            )}

            {/* Ações do Modal: botões padronizados, alinhamento central e largura uniforme */}
            <div className="pt-3 border-t border-outline-variant/20 flex flex-col gap-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full">
                {canManage ? (
                  <>
                    <Link href="/estaca/sumo/reunioes" className="w-full no-underline">
                      <SecondaryButton iconLeft="calendar_month" className="w-full justify-center">
                        Ver todas as reuniões
                      </SecondaryButton>
                    </Link>
                    <Link href={`/estaca/sumo/reunioes?minuteMeetingId=${nextMeeting.id}`} className="w-full no-underline">
                      <SecondaryButton iconLeft="edit" className="w-full justify-center">
                        Editar reunião
                      </SecondaryButton>
                    </Link>
                    {nextMeeting.format === 'online' && nextMeeting.onlineUrl ? (
                      <a
                        href={nextMeeting.onlineUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full no-underline"
                      >
                        <PrimaryButton iconLeft="videocam" className="w-full justify-center">
                          Abrir reunião
                        </PrimaryButton>
                      </a>
                    ) : (
                      <Link href={`/estaca/sumo/reunioes?minuteMeetingId=${nextMeeting.id}`} className="w-full no-underline">
                        <PrimaryButton iconLeft="launch" className="w-full justify-center">
                          Abrir reunião
                        </PrimaryButton>
                      </Link>
                    )}
                  </>
                ) : (
                  <>
                    <Link href="/estaca/sumo/reunioes" className="w-full no-underline">
                      <SecondaryButton iconLeft="history" className="w-full justify-center">
                        Ver histórico
                      </SecondaryButton>
                    </Link>
                    <Link href="/estaca/sumo/reunioes" className="w-full no-underline">
                      <SecondaryButton iconLeft="calendar_month" className="w-full justify-center">
                        Ver todas as reuniões
                      </SecondaryButton>
                    </Link>
                    <Link href={`/estaca/sumo/reunioes?minuteMeetingId=${nextMeeting.id}`} className="w-full no-underline">
                      <PrimaryButton iconLeft="visibility" className="w-full justify-center">
                        Abrir detalhes
                      </PrimaryButton>
                    </Link>
                  </>
                )}
              </div>

              <div className="flex justify-center">
                <SecondaryButton
                  id="btn-close-meeting-details"
                  onClick={() => setSelectedMeetingDetailsOpen(false)}
                  className="w-full sm:w-1/3 justify-center"
                >
                  Fechar
                </SecondaryButton>
              </div>
            </div>
          </div>
        </AppDialog>
      )}
    </div>
  );
}
