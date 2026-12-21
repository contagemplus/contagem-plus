import { StakeCouncilMeeting, StakeCouncilMeetingStatus } from '../types';
import { db } from '../storage';
import { requireActiveStake, listStakeOrganizations } from './stake-organizations';
import { listStakeCallings } from './stake-callings';
import { listStakeAssignments } from './stake-assignments';
import { listStakeCouncilMeetings } from './stake-council';
import { formatMeetingDateDisplay } from './stake-summary';
import { getPublishedStakeConferencePreview } from './stake-conferences';

export type StakeSumoHomeStore = Pick<
  typeof db,
  | 'getStake'
  | 'getStakeOrganizations'
  | 'getStakeOrganization'
  | 'getUnit'
  | 'getMember'
  | 'getStakeCallings'
  | 'getStakeCalling'
  | 'getStakeAssignments'
  | 'getStakeAssignment'
  | 'getStakeCouncilMeetings'
  | 'getStakeCouncilMeeting'
>;

export interface StakeSumoNextMeetingInfo {
  id: string;
  date: string;
  displayDate: string;
  status: StakeCouncilMeetingStatus;
  statusLabel: string;
}

export interface StakeSumoHomeMetrics {
  activeCallingsCount: number;
  activeAssignmentsCount: number;
  activeOrganizationsCount: number;
  councilPendingCount?: number;
  nextMeetingInfo?: StakeSumoNextMeetingInfo;
  nextScheduleInfo?: {
    title: string;
    date: string;
    displayDate: string;
  };
}

export interface StakeSumoNavigationCard {
  id: 'lideranca' | 'reunioes' | 'mordomias' | 'guia' | 'escalas' | 'conferencias' | 'conferencias-unidades' | 'recursos';
  title: string;
  description: string;
  icon: string;
  href: string;
  available: boolean;
  statusBadge: 'Acessar' | 'Em breve';
}

export interface StakeSumoSmartNextMeeting {
  id: string;
  date: string;
  displayDate: string;
  relativeDays: string;
  status: StakeCouncilMeetingStatus;
  statusLabel: string;
  agendaTopics: string[];
  notes?: string;
  attendeesCount?: number;
  time?: string;
  format?: 'online' | 'in_person';
  formatLabel?: string;
  location?: string;
  onlineUrl?: string;
  firstPrayer?: string;
  closingPrayer?: string;
  callingsReleased?: Array<{ personName: string; callingName: string }>;
  callingsSustained?: Array<{ personName: string; callingName: string }>;
}

export interface StakeSumoSmartAssignmentItem {
  id: string;
  title: string;
  responsibilityType: string;
  relatedUnitNames: string[];
  notes?: string;
}

export interface StakeSumoSmartUpcomingConference {
  id: string;
  title: string;
  date?: string;
  theme?: string;
  status: string;
}

export interface StakeSumoSmartMyAssignments {
  memberId: string;
  memberName: string;
  assignments: StakeSumoSmartAssignmentItem[];
}

export interface StakeSumoSmartCards {
  nextMeeting: StakeSumoSmartNextMeeting | null;
  myAssignments: StakeSumoSmartMyAssignments | null;
  fourthSundaySchedule: null;
  upcomingConference: StakeSumoSmartUpcomingConference | null;
}

export interface StakeSumoHomeOverview {
  stake: {
    id: string;
    name: string;
  };
  metrics: StakeSumoHomeMetrics;
  navigationCards: StakeSumoNavigationCard[];
  smartCards: StakeSumoSmartCards;
}

export interface GetStakeSumoHomeOptions {
  currentMemberId?: string;
  referenceDateIso?: string; // Para testes determinísticos
}

/**
 * Retorna o rótulo amigável em português para o status da reunião do Sumo Conselho.
 */
export function getCouncilMeetingStatusLabel(status: StakeCouncilMeetingStatus): string {
  switch (status) {
    case 'scheduled':
      return 'Agendada';
    case 'completed':
      return 'Realizada';
    case 'canceled':
      return 'Cancelada';
    default:
      return 'Agendada';
  }
}

function formatLocalDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calcula a distância em dias de forma relativa e amigável.
 */
export function formatRelativeDays(dateStr: string, referenceDateIso?: string): string {
  const parts = dateStr.trim().split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts.map(Number);

  const base = referenceDateIso
    ? new Date(referenceDateIso + 'T00:00:00')
    : new Date();
  
  const target = new Date(year, month - 1, day, 0, 0, 0);
  const baseNormalized = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0);

  const diffTime = target.getTime() - baseNormalized.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Hoje';
  if (diffDays === 1) return 'Amanhã';
  if (diffDays === -1) return 'Ontem';
  if (diffDays > 1 && diffDays <= 30) return `Em ${diffDays} dias`;
  if (diffDays > 30) return `Em ${Math.round(diffDays / 30)} mês(es)`;
  if (diffDays < -1) return `Há ${Math.abs(diffDays)} dias`;
  return dateStr;
}

/**
 * Obtém a visão completa, segura e consolidada para a Home do SUMO (/estaca/sumo).
 */
export function getStakeSumoHomeOverview(
  stakeId: string,
  options: GetStakeSumoHomeOptions = {},
  store: StakeSumoHomeStore = db
): StakeSumoHomeOverview {
  const stake = requireActiveStake(stakeId, store);

  // 1. Métricas da Estaca
  const activeOrganizations = listStakeOrganizations(stakeId, { status: 'active' }, store as any);
  const activeCallings = listStakeCallings(stakeId, { status: 'active' }, store as any);
  const activeAssignments = listStakeAssignments(stakeId, { status: 'active' }, store as any);
  const scheduledMeetings = listStakeCouncilMeetings(stakeId, { status: 'scheduled' }, store as any);

  // 2. Resolução da próxima reunião do Sumo Conselho
  const now = options.referenceDateIso
    ? new Date(options.referenceDateIso.includes('T') ? options.referenceDateIso : `${options.referenceDateIso}T00:00:00`)
    : new Date();
  const todayIso = options.referenceDateIso ? options.referenceDateIso.slice(0, 10) : formatLocalDateIso(now);
  let nextCouncilMeeting: StakeCouncilMeeting | undefined;
  let councilPendingCount = 0;

  if (scheduledMeetings.length > 0) {
    const isUpcoming = (m: StakeCouncilMeeting) => {
      if (m.date > todayIso) return true;
      if (m.date < todayIso) return false;
      if (options.referenceDateIso && options.referenceDateIso.includes('T')) {
        const meetingTime = m.time || '06:30';
        const meetingDateTime = new Date(`${m.date}T${meetingTime}:00`);
        const toleranceMs = 3 * 60 * 60 * 1000;
        return !isNaN(meetingDateTime.getTime()) && meetingDateTime.getTime() + toleranceMs >= now.getTime();
      }
      return true;
    };

    const upcoming = scheduledMeetings
      .filter(isUpcoming)
      .sort((a, b) => {
        const timeA = `${a.date}T${a.time || '06:30'}`;
        const timeB = `${b.date}T${b.time || '06:30'}`;
        return timeA.localeCompare(timeB);
      });

    councilPendingCount = scheduledMeetings.filter((m) => !isUpcoming(m)).length;

    if (upcoming.length > 0) {
      nextCouncilMeeting = upcoming[0];
    } else {
      nextCouncilMeeting = undefined;
    }
  }

  const nextMeetingInfo: StakeSumoNextMeetingInfo | undefined = nextCouncilMeeting
    ? {
        id: nextCouncilMeeting.id,
        date: nextCouncilMeeting.date,
        displayDate: formatMeetingDateDisplay(nextCouncilMeeting.date),
        status: nextCouncilMeeting.status,
        statusLabel: getCouncilMeetingStatusLabel(nextCouncilMeeting.status),
      }
    : undefined;

  // 3. Resolução dos Smart Cards
  let nextMeetingCard: StakeSumoSmartNextMeeting | null = null;
  if (nextCouncilMeeting) {
    const meetingFormat = nextCouncilMeeting.meetingFormat ||
      (nextCouncilMeeting.onlineUrl && !nextCouncilMeeting.location ? 'online' : 'in_person');
    const formatLabel = meetingFormat === 'online' ? 'Online' : 'Presencial';

    const topics: string[] = [];
    if (nextCouncilMeeting.minuteTopics && nextCouncilMeeting.minuteTopics.length > 0) {
      nextCouncilMeeting.minuteTopics.forEach(t => {
        if (t.title?.trim()) topics.push(t.title.trim());
      });
    } else if (nextCouncilMeeting.agendaTopics && nextCouncilMeeting.agendaTopics.length > 0) {
      nextCouncilMeeting.agendaTopics.forEach(t => {
        if (t?.trim()) topics.push(t.trim());
      });
    }

    const callingsReleased = (nextCouncilMeeting.callingsReleased || [])
      .filter(c => c.personName?.trim() && c.callingName?.trim())
      .map(c => ({ personName: c.personName.trim(), callingName: c.callingName.trim() }));

    const callingsSustained = (nextCouncilMeeting.callingsSustained || [])
      .filter(c => c.personName?.trim() && c.callingName?.trim())
      .map(c => ({ personName: c.personName.trim(), callingName: c.callingName.trim() }));

    nextMeetingCard = {
      id: nextCouncilMeeting.id,
      date: nextCouncilMeeting.date,
      displayDate: formatMeetingDateDisplay(nextCouncilMeeting.date),
      relativeDays: formatRelativeDays(nextCouncilMeeting.date, todayIso),
      status: nextCouncilMeeting.status,
      statusLabel: getCouncilMeetingStatusLabel(nextCouncilMeeting.status),
      agendaTopics: topics,
      notes: nextCouncilMeeting.notes,
      attendeesCount: nextCouncilMeeting.attendeeMemberIds
        ? nextCouncilMeeting.attendeeMemberIds.length
        : undefined,
      time: nextCouncilMeeting.time || '06:30',
      format: meetingFormat,
      formatLabel,
      location: nextCouncilMeeting.location,
      onlineUrl: nextCouncilMeeting.onlineUrl,
      firstPrayer: nextCouncilMeeting.firstPrayer?.trim() || undefined,
      closingPrayer: nextCouncilMeeting.closingPrayer?.trim() || undefined,
      callingsReleased: callingsReleased.length > 0 ? callingsReleased : undefined,
      callingsSustained: callingsSustained.length > 0 ? callingsSustained : undefined,
    };
  }

  // Smart Card: Minhas Mordomias (somente se memberId especificado e houver registros)
  let myAssignmentsCard: StakeSumoSmartMyAssignments | null = null;
  if (options.currentMemberId) {
    const memberAssignments = listStakeAssignments(
      stakeId,
      { memberId: options.currentMemberId, status: 'active' },
      store as any
    );

    if (memberAssignments.length > 0) {
      const member = store.getMember(options.currentMemberId);
      const mappedItems: StakeSumoSmartAssignmentItem[] = memberAssignments.map(details => ({
        id: details.assignment.id,
        title: details.assignment.title,
        responsibilityType: details.assignment.responsibilityType,
        relatedUnitNames: details.relatedUnits.map(u => u.name),
        notes: details.assignment.notes,
      }));

      myAssignmentsCard = {
        memberId: options.currentMemberId,
        memberName: member?.fullName || 'Líder da Estaca',
        assignments: mappedItems,
      };
    }
  }

  const publishedConference = getPublishedStakeConferencePreview(stakeId);
  const conf = publishedConference?.conference;
  const firstSession = publishedConference?.sessions?.[0];
  const upcomingConferenceCard: StakeSumoSmartUpcomingConference | null = conf
    ? {
        id: conf.id,
        title: conf.title || 'Conferência da Estaca',
        date: firstSession?.date || undefined,
        theme: conf.theme,
        status: conf.status,
      }
    : null;

  // 4. Cards Principais de Navegação (6 seções oficiais)
  const navigationCards: StakeSumoNavigationCard[] = [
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

  const uniqueNavigationCards = Array.from(new Map(navigationCards.map(c => [c.id, c])).values());

  return {
    stake: {
      id: stake.id,
      name: stake.name,
    },
    metrics: {
      activeCallingsCount: activeCallings.length,
      activeAssignmentsCount: activeAssignments.length,
      activeOrganizationsCount: activeOrganizations.length,
      councilPendingCount,
      nextMeetingInfo,
    },
    navigationCards: uniqueNavigationCards,
    smartCards: {
      nextMeeting: nextMeetingCard,
      myAssignments: myAssignmentsCard,
      fourthSundaySchedule: null,
      upcomingConference: upcomingConferenceCard,
    },
  };
}

/**
 * Constrói a mensagem dinâmica de convocação da Reunião do Sumo Conselho formatada para o WhatsApp.
 */
export function buildCouncilMeetingInviteMessage(
  meeting: StakeSumoSmartNextMeeting,
  currentHourOverride?: number
): string {
  const hour = typeof currentHourOverride === 'number' ? currentHourOverride : new Date().getHours();
  let periodGreeting = 'Bom dia';
  if (hour >= 12 && hour < 18) {
    periodGreeting = 'Boa tarde';
  } else if (hour >= 18 || hour < 5) {
    periodGreeting = 'Boa noite';
  }

  let timingPhrase = 'nossa próxima reunião!';
  if (meeting.relativeDays === 'Amanhã') {
    timingPhrase = 'nossa reunião de amanhã!';
  } else if (meeting.relativeDays === 'Hoje') {
    timingPhrase = 'nossa reunião de hoje!';
  }

  const greeting = `${periodGreeting} amigos, segue abaixo as informações da ${timingPhrase}`;

  // Data formatada como DD/MM/AAAA
  let formattedDate = meeting.date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(meeting.date)) {
    const [y, m, d] = meeting.date.split('-');
    formattedDate = `${d}/${m}/${y}`;
  }

  const time = meeting.time || '06:30';

  const blocks: string[] = [
    greeting,
    `REUNIÃO DO SUMO CONSELHO\n\nDia: ${formattedDate}\nHorário: ${time}`,
  ];

  const isOnline = meeting.format === 'online' || Boolean(meeting.onlineUrl && !meeting.location);

  if (isOnline && meeting.onlineUrl) {
    const isZoom = meeting.onlineUrl.toLowerCase().includes('zoom.us');
    if (isZoom) {
      blocks.push(`Link para o Zoom:\n${meeting.onlineUrl}`);
      blocks.push('Ao entrar no link clique no botão "Ingressar"');
    } else {
      blocks.push(`Link da reunião:\n${meeting.onlineUrl}`);
    }
  } else if (meeting.location) {
    blocks.push(`Local da reunião:\n${meeting.location}`);
  }

  const topics = meeting.agendaTopics && meeting.agendaTopics.length > 0 ? meeting.agendaTopics : [];
  if (topics.length > 0) {
    const topicsFormatted = topics.map((t, idx) => `${idx + 1}. ${t}`).join('\n');
    blocks.push(`Assunto da Reunião:\n\n${topicsFormatted}`);
  }

  blocks.push('Aguardamos a presença de todos!');

  return blocks.join('\n\n\n');
}

