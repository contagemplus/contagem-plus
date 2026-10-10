import { startOfDay, previousSunday, isSunday, subDays, format } from 'date-fns';
import { db } from '../storage';
import type { AttendanceSession, Unit } from '../types';
import { isCompleted, isNoMeeting } from '../analytics/core';
import { parseLocalDate } from '../attendance-utils';

export type UnitAttendanceLaunchStatus = 'lancado' | 'pendente';

export interface StakeUnitFrequencyStatus {
  unitId: string;
  unitName: string;
  status: UnitAttendanceLaunchStatus;
  sessionDate: string;
  hasSacrament: boolean;
}

export interface StakeParticipationSummary {
  targetSundayDate: string;
  targetSundayDisplay: string;
  previousSundayDate: string;
  previousSundayDisplay: string;
  currentTotal: number;
  previousTotal: number;
  difference: number;
  differenceText: string;
  trend: 'up' | 'down' | 'neutral';
}

export interface StakeFutureModulePlaceholder {
  id: string;
  title: string;
  description: string;
  icon: string;
  statusText: string;
  href?: string;
}

export interface StakeHomeSummary {
  stakeId: string;
  stakeName: string;
  targetSundayDate: string;
  targetSundayDisplay: string;
  units: StakeUnitFrequencyStatus[];
  launchedUnitsCount: number;
  totalUnitsCount: number;
  participation: StakeParticipationSummary;
  futureModules: StakeFutureModulePlaceholder[];
}

export type StakeHomeStore = Pick<
  typeof db,
  | 'getStake'
  | 'getUnit'
  | 'getUnitsByStake'
  | 'getUnitProfile'
  | 'getGroup'
  | 'getGroupsForUnit'
  | 'getAllSessionsForUnit'
  | 'getConsolidatedAttendanceForDate'
>;

export interface StakeUnitLeadershipSummary {
  leaderTitle: string;
  leaderName: string;
  counselors: Array<{ title: string; name: string }>;
}

export interface StakeUnitDetailInfo {
  id: string;
  name: string;
  type: 'ala' | 'ramo';
  typeLabel: string;
  address: string;
  sacramentTime: string;
  onlineUrl?: string;
  leadership: StakeUnitLeadershipSummary | null;
}

export interface StakeUnitLatestAttendance {
  date: string;
  dateDisplay: string;
  status: 'lancado' | 'nao_houve_reuniao';
  statusLabel: string;
  consolidatedPresentCount: number;
  visitorsCount: number;
  onlineCount: number;
  totalParticipation: number;
}

export interface StakeUnitHistoryItem {
  date: string;
  dateDisplay: string;
  status: 'lancado' | 'nao_houve_reuniao';
  statusLabel: string;
  participation: number;
  consolidatedPresentCount: number;
  visitorsCount: number;
  onlineCount: number;
}

export interface StakeUnitGroupItem {
  id: string;
  name: string;
  dayOfWeek: string;
  time: string;
  location: string;
  onlineUrl?: string;
  status: 'active' | 'inactive';
}

export interface StakeUnitFutureAction {
  id: string;
  title: string;
  description: string;
  icon: string;
  statusText: string;
}

export interface StakeUnitAttendanceOverview {
  unit: StakeUnitDetailInfo;
  latestAttendance: StakeUnitLatestAttendance | null;
  history: StakeUnitHistoryItem[];
  groups: StakeUnitGroupItem[];
  futureActions: StakeUnitFutureAction[];
}

export const UNIT_FUTURE_ACTIONS_PREPARATION: StakeUnitFutureAction[] = [
  {
    id: 'historico_completo',
    title: 'Histórico completo',
    description: 'Visualização abrangente de todos os domingos e trimestres anteriores da unidade.',
    icon: 'history',
    statusText: 'Em breve',
  },
  {
    id: 'relatorios',
    title: 'Relatórios',
    description: 'Relatórios analíticos consolidados para acompanhamento da liderança da Estaca.',
    icon: 'description',
    statusText: 'Em breve',
  },
  {
    id: 'indicadores',
    title: 'Indicadores',
    description: 'Tendências de participação sacramental, retenção e integração de membros.',
    icon: 'monitoring',
    statusText: 'Em breve',
  },
];

function formatUnitAddress(profile?: import('../types').UnitProfile): string {
  if (!profile?.location) return 'Endereço não informado';
  const loc = profile.location;
  if (loc.street) {
    const parts = [
      `${loc.street}${loc.number ? `, ${loc.number}` : ''}`,
      loc.neighborhood,
      loc.city,
      loc.state,
    ].filter(Boolean);
    return parts.join(' - ');
  }
  if (loc.addressLine1) {
    return [loc.addressLine1, loc.addressLine2].filter(Boolean).join(' - ');
  }
  return 'Endereço não informado';
}

function formatUnitSacramentTime(profile?: import('../types').UnitProfile): string {
  if (!profile?.sacramentMeeting?.time) return 'Horário não informado';
  const day = profile.sacramentMeeting.dayOfWeek || 'Domingo';
  return `${day}s às ${profile.sacramentMeeting.time}`;
}

function formatUnitLeadership(profile?: import('../types').UnitProfile): StakeUnitLeadershipSummary | null {
  if (!profile?.leadership || profile.leadership.length === 0) return null;

  const primaryGroup = profile.leadership.find(g =>
    g.groupName.toLowerCase().includes('bispado') ||
    g.groupName.toLowerCase().includes('presidência') ||
    g.groupName.toLowerCase().includes('presidencia')
  ) || profile.leadership[0];

  if (!primaryGroup || !primaryGroup.positions || primaryGroup.positions.length === 0) {
    return null;
  }

  const leaderPos = primaryGroup.positions.find(p =>
    p.title.toLowerCase().includes('bispo') ||
    p.title.toLowerCase().includes('presidente do ramo') ||
    p.title.toLowerCase() === 'presidente'
  ) || primaryGroup.positions[0];

  const leaderTitle = leaderPos?.title || 'Líder';
  const leaderName = leaderPos?.isOpen ? 'Chamado em Aberto' : (leaderPos?.name || 'Não informado');

  const counselorPositions = primaryGroup.positions.filter(p =>
    p !== leaderPos && (
      p.title.toLowerCase().includes('conselheiro') ||
      p.title.toLowerCase().includes('primeiro') ||
      p.title.toLowerCase().includes('segundo')
    )
  );

  const counselors = counselorPositions.map(p => ({
    title: p.title,
    name: p.isOpen ? 'Chamado em Aberto' : (p.name || 'Não informado'),
  }));

  return {
    leaderTitle,
    leaderName,
    counselors,
  };
}

/**
 * Converte data ISO (AAAA-MM-DD) para exibição institucional (DD/MM/AAAA).
 */
export function formatSundayDateDisplay(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.trim().split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  return dateStr;
}

/**
 * Determina a data do último domingo relativo à data de referência.
 * Se a referência for um domingo, considera o próprio dia.
 * Caso contrário, busca o domingo anterior mais recente.
 */
export function resolveTargetSunday(referenceDate: Date | string = new Date()): {
  targetSunday: Date;
  targetSundayStr: string;
  previousSunday: Date;
  previousSundayStr: string;
} {
  const refDate = typeof referenceDate === 'string'
    ? parseLocalDate(referenceDate)
    : referenceDate;

  const targetSunday = isSunday(refDate)
    ? startOfDay(refDate)
    : previousSunday(startOfDay(refDate));

  const targetSundayStr = format(targetSunday, 'yyyy-MM-dd');

  const prevSunday = subDays(targetSunday, 7);
  const previousSundayStr = format(prevSunday, 'yyyy-MM-dd');

  return {
    targetSunday,
    targetSundayStr,
    previousSunday: prevSunday,
    previousSundayStr,
  };
}

/**
 * Avalia se a frequência da reunião principal de uma unidade foi lançada no domingo informado.
 * Uma sessão é considerada lançada quando foi registrada e concluída, ou quando
 * foi formalmente indicada a ausência de reunião sacramental (ex: Conferência de Estaca).
 */
export function evaluateUnitSessionLaunchStatus(
  sessions: readonly AttendanceSession[],
  unitId: string,
  targetDateStr: string
): { status: UnitAttendanceLaunchStatus; hasSacrament: boolean } {
  const targetSessions = sessions.filter(
    s => s.unitId === unitId && s.sessionDate === targetDateStr
  );

  // Reunião sacramental principal (sem groupId associado)
  const mainSession = targetSessions.find(s => !s.groupId || s.groupId === '');
  const activeSession = mainSession || targetSessions[0];

  if (!activeSession) {
    return { status: 'pendente', hasSacrament: true };
  }

  if (activeSession.status === 'not_recorded') {
    return { status: 'pendente', hasSacrament: !isNoMeeting(activeSession) };
  }

  const isRecorded = isCompleted(activeSession) || isNoMeeting(activeSession) || activeSession.createdAt !== undefined;
  return {
    status: isRecorded ? 'lancado' : 'pendente',
    hasSacrament: !isNoMeeting(activeSession),
  };
}

/**
 * Consolida a participação total de todas as unidades da Estaca para um domingo específico.
 * Utiliza o cálculo consolidado por unidade e deduplica nominalmente qualquer membro
 * através de um Set de IDs únicos, prevenindo estritamente contagens duplicadas.
 */
export function calculateStakeTotalParticipationForDate(
  units: readonly Unit[],
  dateStr: string,
  store: StakeHomeStore = db
): number {
  const uniqueMemberIds = new Set<string>();
  let totalVisitors = 0;
  let totalOnline = 0;

  for (const unit of units) {
    const result = store.getConsolidatedAttendanceForDate(unit.id, dateStr);
    if (!result) continue;

    if (Array.isArray(result.uniquePresentMemberIds)) {
      for (const memberId of result.uniquePresentMemberIds) {
        uniqueMemberIds.add(memberId);
      }
    }

    totalVisitors += result.totalVisitors || 0;
    totalOnline += result.totalOnline || 0;
  }

  return uniqueMemberIds.size + totalVisitors + totalOnline;
}

const FUTURE_MODULES_PREPARATION: StakeFutureModulePlaceholder[] = [
  {
    id: 'unidades',
    title: 'Unidades',
    description: 'Consulte informações das alas e ramos da Estaca.',
    icon: 'apartment',
    statusText: 'Acessar',
    href: '/estaca/unidades',
  },
  {
    id: 'conselho',
    title: 'Conselho',
    description: 'Acesse reuniões, conferências e informações do Conselho da Estaca.',
    icon: 'groups',
    statusText: 'Acessar',
    href: '/estaca/sumo',
  },
  {
    id: 'gestao',
    title: 'Gestão',
    description: 'Gerencie usuários, unidades e configurações administrativas.',
    icon: 'settings',
    statusText: 'Acessar',
    href: '/estaca/gestao',
  },
  {
    id: 'indicadores',
    title: 'Indicadores',
    description: 'Veja informações e análises das unidades da Estaca.',
    icon: 'monitoring',
    statusText: 'Acessar',
    href: '/estaca/dados',
  },
];

export interface GetStakeHomeSummaryOptions {
  referenceDate?: Date | string;
  units?: readonly Unit[];
}

/**
 * Obtém o resumo executivo centralizado da página inicial da Estaca.
 * Retorna as unidades vinculadas, status de lançamento do último domingo,
 * métricas consolidadas de participação e placeholders dos próximos módulos.
 */
export function getStakeHomeSummary(
  stakeId: string,
  options: GetStakeHomeSummaryOptions = {},
  store: StakeHomeStore = db
): StakeHomeSummary {
  const stake = store.getStake(stakeId);
  const stakeName = stake?.name || 'Estaca Contagem';

  const { targetSundayStr, previousSundayStr } = resolveTargetSunday(
    options.referenceDate
  );

  const targetSundayDisplay = formatSundayDateDisplay(targetSundayStr);
  const previousSundayDisplay = formatSundayDateDisplay(previousSundayStr);

  // 1. Unidades vinculadas à Estaca (Grupos NUNCA aparecem como unidades independentes)
  const rawUnits = options.units || store.getUnitsByStake(stakeId) || [];
  const activeUnits = rawUnits
    .filter(u => u.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  // 2. Status de lançamento por unidade
  const unitStatuses: StakeUnitFrequencyStatus[] = activeUnits.map(unit => {
    const sessions = store.getAllSessionsForUnit(unit.id);
    const { status, hasSacrament } = evaluateUnitSessionLaunchStatus(
      sessions,
      unit.id,
      targetSundayStr
    );

    return {
      unitId: unit.id,
      unitName: unit.name,
      status,
      sessionDate: targetSundayStr,
      hasSacrament,
    };
  });

  const launchedUnitsCount = unitStatuses.filter(u => u.status === 'lancado').length;

  // 3. Resumo de participação da Estaca consolidada
  const currentTotal = calculateStakeTotalParticipationForDate(
    activeUnits,
    targetSundayStr,
    store
  );
  const previousTotal = calculateStakeTotalParticipationForDate(
    activeUnits,
    previousSundayStr,
    store
  );

  const difference = currentTotal - previousTotal;
  let differenceText = '0 pessoas';
  let trend: 'up' | 'down' | 'neutral' = 'neutral';

  if (difference > 0) {
    differenceText = `+${difference} pessoas`;
    trend = 'up';
  } else if (difference < 0) {
    differenceText = `${difference} pessoas`;
    trend = 'down';
  }

  const participation: StakeParticipationSummary = {
    targetSundayDate: targetSundayStr,
    targetSundayDisplay,
    previousSundayDate: previousSundayStr,
    previousSundayDisplay,
    currentTotal,
    previousTotal,
    difference,
    differenceText,
    trend,
  };

  return {
    stakeId,
    stakeName,
    targetSundayDate: targetSundayStr,
    targetSundayDisplay,
    units: unitStatuses,
    launchedUnitsCount,
    totalUnitsCount: unitStatuses.length,
    participation,
    futureModules: FUTURE_MODULES_PREPARATION,
  };
}

export interface GetStakeUnitAttendanceOverviewOptions {
  stakeId?: string;
  referenceDate?: Date | string;
  historyLimit?: number;
}

/**
 * Obtém a visão administrativa detalhada de frequência de uma unidade específica.
 *
 * Garante:
 * - Isolamento por Estaca (unidade de outra Estaca não pode ser carregada).
 * - Bloqueio de grupos (grupo vinculado não pode ser acessado como unidade independente).
 * - Consolidação dominical oficial (uma pessoa conta uma única vez no domingo; Ala + grupo não duplica).
 */
export function getStakeUnitAttendanceOverview(
  unitId: string,
  options: GetStakeUnitAttendanceOverviewOptions = {},
  store: StakeHomeStore = db
): StakeUnitAttendanceOverview {
  // 1. Regra de Isolamento: Grupo vinculado NÃO pode ser acessado como unidade
  const group = store.getGroup(unitId);
  if (group) {
    throw new Error('Grupos vinculados são extensões da unidade e não podem ser acessados como unidade independente.');
  }

  // 2. Busca da unidade
  const unit = store.getUnit(unitId);
  if (!unit) {
    throw new Error('Unidade não encontrada.');
  }

  // 3. Regra de Isolamento: Unidade de outra Estaca não pode ser carregada
  if (options.stakeId && unit.stakeId && unit.stakeId !== options.stakeId) {
    throw new Error('Unidade não pertence à Estaca especificada.');
  }

  // 4. Perfil e Metadados Administrativos
  const profile = store.getUnitProfile(unitId);
  let unitType: 'ala' | 'ramo' = 'ala';
  if (profile?.unitType === 'ramo' || (!profile?.unitType && unit.name.toLowerCase().startsWith('ramo'))) {
    unitType = 'ramo';
  } else if (profile?.unitType === 'ala' || (!profile?.unitType && unit.name.toLowerCase().startsWith('ala'))) {
    unitType = 'ala';
  }

  const typeLabel = unitType === 'ramo' ? 'Ramo' : 'Ala';
  const address = formatUnitAddress(profile);
  const sacramentTime = formatUnitSacramentTime(profile);
  const leadership = formatUnitLeadership(profile);

  // 5. Grupos vinculados à unidade (extensões)
  const rawGroups = store.getGroupsForUnit(unitId, true) || [];
  const groups: StakeUnitGroupItem[] = rawGroups
    .filter(g => g.status === 'active')
    .map(g => ({
      id: g.id,
      name: g.name,
      dayOfWeek: g.dayOfWeek || 'Domingo',
      time: g.time || 'Horário não informado',
      location: g.location?.trim() || 'Local não informado',
      onlineUrl: g.onlineUrl,
      status: g.status,
    }));

  // 6. Sessões e Histórico de Frequência da Unidade
  const sessions = store.getAllSessionsForUnit(unitId) || [];

  // Agrupa sessões por data (YYYY-MM-DD), ordenadas da mais recente para a mais antiga
  const distinctDates = Array.from(new Set(sessions.map(s => s.sessionDate)))
    .filter(Boolean)
    .sort()
    .reverse();

  const historyLimit = options.historyLimit ?? 6;
  const history: StakeUnitHistoryItem[] = [];
  let latestAttendance: StakeUnitLatestAttendance | null = null;

  for (const date of distinctDates) {
    const sessionsOnDate = sessions.filter(s => s.sessionDate === date);
    const hasCompleted = sessionsOnDate.some(isCompleted);
    const hasNoMeeting = sessionsOnDate.some(isNoMeeting);

    if (hasCompleted) {
      const consolidated = store.getConsolidatedAttendanceForDate(unitId, date);
      const item: StakeUnitHistoryItem = {
        date,
        dateDisplay: formatSundayDateDisplay(date),
        status: 'lancado',
        statusLabel: 'Lançado',
        participation: consolidated?.totalParticipation ?? 0,
        consolidatedPresentCount: consolidated?.totalNominalPresent ?? 0,
        visitorsCount: consolidated?.totalVisitors ?? 0,
        onlineCount: consolidated?.totalOnline ?? 0,
      };

      if (!latestAttendance) {
        latestAttendance = {
          date: item.date,
          dateDisplay: item.dateDisplay,
          status: 'lancado',
          statusLabel: 'Lançado',
          consolidatedPresentCount: item.consolidatedPresentCount,
          visitorsCount: item.visitorsCount,
          onlineCount: item.onlineCount,
          totalParticipation: item.participation,
        };
      }

      if (history.length < historyLimit) {
        history.push(item);
      }
    } else if (hasNoMeeting) {
      const item: StakeUnitHistoryItem = {
        date,
        dateDisplay: formatSundayDateDisplay(date),
        status: 'nao_houve_reuniao',
        statusLabel: 'Não houve reunião',
        participation: 0,
        consolidatedPresentCount: 0,
        visitorsCount: 0,
        onlineCount: 0,
      };

      if (!latestAttendance) {
        latestAttendance = {
          date: item.date,
          dateDisplay: item.dateDisplay,
          status: 'nao_houve_reuniao',
          statusLabel: 'Não houve reunião',
          consolidatedPresentCount: 0,
          visitorsCount: 0,
          onlineCount: 0,
          totalParticipation: 0,
        };
      }

      if (history.length < historyLimit) {
        history.push(item);
      }
    }
  }

  return {
    unit: {
      id: unit.id,
      name: unit.name,
      type: unitType,
      typeLabel,
      address,
      sacramentTime,
      onlineUrl: profile?.sacramentMeeting?.onlineUrl,
      leadership,
    },
    latestAttendance,
    history,
    groups,
    futureActions: UNIT_FUTURE_ACTIONS_PREPARATION,
  };
}

export interface StakeUnitContactLink {
  type: 'whatsapp' | 'instagram' | 'youtube' | 'zoom' | 'calendar';
  label: string;
  url: string;
  brandName?: 'youtube' | 'zoom' | 'googlemeet' | 'microsoftteams' | 'facebook' | 'instagram' | 'whatsapp';
  iconName?: string;
}

export interface StakeUnitLeadershipOfficer {
  title: string;
  name: string;
  phone?: string;
  isOpen: boolean;
}

export interface StakeUnitProfileOverviewLeadership {
  leader: StakeUnitLeadershipOfficer | null;
  firstCounselor: StakeUnitLeadershipOfficer | null;
  secondCounselor: StakeUnitLeadershipOfficer | null;
  administrativeCallings: StakeUnitLeadershipOfficer[];
}

export interface StakeUnitProfileOverviewProfile {
  address: string;
  mapUrl?: string;
  sacramentMeeting: {
    dayOfWeek: string;
    time: string;
    location?: string;
    onlineUrl?: string;
  };
  contactLinks: StakeUnitContactLink[];
  updatedAt?: string;
  raw?: import('../types').UnitProfile;
}

export interface StakeUnitProfileOverview {
  unit: {
    id: string;
    name: string;
    type: 'ala' | 'ramo';
    typeLabel: string;
    stakeId: string;
  };
  profile: StakeUnitProfileOverviewProfile | null;
  leadership: StakeUnitProfileOverviewLeadership;
  groups: StakeUnitGroupItem[];
}

function extractUnitContactLinks(profile?: import('../types').UnitProfile): StakeUnitContactLink[] {
  if (!profile) return [];
  const links: StakeUnitContactLink[] = [];

  // WhatsApp
  const rawWa = profile.socialLinks?.whatsappGroup || (profile.socialLinks as any)?.whatsapp;
  if (rawWa && typeof rawWa === 'string' && rawWa.trim()) {
    const trimmed = rawWa.trim();
    let url = trimmed;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      const cleanDigits = trimmed.replace(/\D/g, '');
      url = cleanDigits.length >= 10 ? `https://wa.me/55${cleanDigits}` : trimmed;
    }
    links.push({
      type: 'whatsapp',
      label: 'WhatsApp',
      url,
      brandName: 'whatsapp',
    });
  }

  // Instagram
  const rawIg = profile.socialLinks?.instagram;
  if (rawIg && typeof rawIg === 'string' && rawIg.trim()) {
    const trimmed = rawIg.trim();
    const url = trimmed.startsWith('http') ? trimmed : `https://instagram.com/${trimmed.replace(/^@/, '')}`;
    links.push({
      type: 'instagram',
      label: 'Instagram',
      url,
      brandName: 'instagram',
    });
  }

  // YouTube
  const rawYt = (profile.socialLinks as any)?.youtube;
  const onlineUrl = profile.sacramentMeeting?.onlineUrl?.trim();
  const isOnlineYt = onlineUrl && (onlineUrl.includes('youtube.com') || onlineUrl.includes('youtu.be'));

  if (rawYt && typeof rawYt === 'string' && rawYt.trim()) {
    links.push({
      type: 'youtube',
      label: 'YouTube',
      url: rawYt.trim(),
      brandName: 'youtube',
    });
  } else if (isOnlineYt) {
    links.push({
      type: 'youtube',
      label: 'YouTube (Transmissão)',
      url: onlineUrl,
      brandName: 'youtube',
    });
  }

  // Zoom
  const rawZoom = (profile.socialLinks as any)?.zoom;
  const isOnlineZoom = onlineUrl && onlineUrl.includes('zoom.us');

  if (rawZoom && typeof rawZoom === 'string' && rawZoom.trim()) {
    links.push({
      type: 'zoom',
      label: 'Zoom',
      url: rawZoom.trim(),
      brandName: 'zoom',
    });
  } else if (isOnlineZoom && !isOnlineYt) {
    links.push({
      type: 'zoom',
      label: 'Zoom (Reunião Online)',
      url: onlineUrl,
      brandName: 'zoom',
    });
  }

  // Calendário
  const rawCal = profile.socialLinks?.calendar;
  if (rawCal && typeof rawCal === 'string' && rawCal.trim()) {
    links.push({
      type: 'calendar',
      label: 'Calendário',
      url: rawCal.trim(),
      iconName: 'calendar_month',
    });
  }

  return links;
}

function extractUnitLeadershipOverview(profile?: import('../types').UnitProfile): StakeUnitProfileOverviewLeadership {
  if (!profile?.leadership || profile.leadership.length === 0) {
    return {
      leader: null,
      firstCounselor: null,
      secondCounselor: null,
      administrativeCallings: [],
    };
  }

  const primaryGroup = profile.leadership.find(g =>
    g.groupName.toLowerCase().includes('bispado') ||
    g.groupName.toLowerCase().includes('presidência') ||
    g.groupName.toLowerCase().includes('presidencia')
  ) || profile.leadership[0];

  const positions = primaryGroup?.positions || [];

  const leaderPos = positions.find(p =>
    p.title.toLowerCase().includes('bispo') ||
    p.title.toLowerCase().includes('presidente do ramo') ||
    p.title.toLowerCase() === 'presidente'
  ) || positions[0];

  const leader: StakeUnitLeadershipOfficer | null = leaderPos ? {
    title: leaderPos.title,
    name: leaderPos.isOpen ? 'Chamado em Aberto' : (leaderPos.name || 'Não informado'),
    phone: leaderPos.phone,
    isOpen: Boolean(leaderPos.isOpen),
  } : null;

  const firstCounselorPos = positions.find(p =>
    p !== leaderPos && (
      p.title.toLowerCase().includes('primeiro') ||
      p.title.toLowerCase().includes('1º') ||
      p.title.toLowerCase().includes('1o')
    )
  );

  const firstCounselor: StakeUnitLeadershipOfficer | null = firstCounselorPos ? {
    title: firstCounselorPos.title,
    name: firstCounselorPos.isOpen ? 'Chamado em Aberto' : (firstCounselorPos.name || 'Não informado'),
    phone: firstCounselorPos.phone,
    isOpen: Boolean(firstCounselorPos.isOpen),
  } : null;

  const secondCounselorPos = positions.find(p =>
    p !== leaderPos && p !== firstCounselorPos && (
      p.title.toLowerCase().includes('segundo') ||
      p.title.toLowerCase().includes('2º') ||
      p.title.toLowerCase().includes('2o')
    )
  );

  const secondCounselor: StakeUnitLeadershipOfficer | null = secondCounselorPos ? {
    title: secondCounselorPos.title,
    name: secondCounselorPos.isOpen ? 'Chamado em Aberto' : (secondCounselorPos.name || 'Não informado'),
    phone: secondCounselorPos.phone,
    isOpen: Boolean(secondCounselorPos.isOpen),
  } : null;

  const administrativeCallings: StakeUnitLeadershipOfficer[] = [];
  for (const group of profile.leadership) {
    if (group === primaryGroup) continue;
    const isSecretariaGroup = group.groupName.toLowerCase().includes('secretar');
    for (const pos of group.positions || []) {
      const isSecretario = pos.title.toLowerCase().includes('secretár') || pos.title.toLowerCase().includes('secretar');
      if (isSecretariaGroup || isSecretario) {
        administrativeCallings.push({
          title: pos.title,
          name: pos.isOpen ? 'Chamado em Aberto' : (pos.name || 'Não informado'),
          phone: pos.phone,
          isOpen: Boolean(pos.isOpen),
        });
      }
    }
  }

  return {
    leader,
    firstCounselor,
    secondCounselor,
    administrativeCallings,
  };
}

/**
 * Obtém a visão administrativa do perfil da unidade para a liderança da Estaca.
 *
 * Exibe informações institucionais relevantes (endereço, mapa, horário sacramental,
 * contatos/links cadastrados, liderança principal e grupos vinculados).
 */
export function getStakeUnitProfileOverview(
  unitId: string,
  options: { stakeId?: string } = {},
  store: StakeHomeStore = db
): StakeUnitProfileOverview {
  // 1. Regra de Isolamento: Grupo vinculado NÃO pode ser acessado como unidade
  const group = store.getGroup(unitId);
  if (group) {
    throw new Error('Grupos vinculados são extensões da unidade e não podem ser acessados como unidade independente.');
  }

  // 2. Busca da unidade
  const unit = store.getUnit(unitId);
  if (!unit) {
    throw new Error('Unidade não encontrada.');
  }

  // 3. Regra de Isolamento: Unidade de outra Estaca não pode ser carregada
  if (options.stakeId && unit.stakeId && unit.stakeId !== options.stakeId) {
    throw new Error('Unidade não pertence à Estaca especificada.');
  }

  // 4. Perfil e Metadados
  const profile = store.getUnitProfile(unitId);
  let unitType: 'ala' | 'ramo' = 'ala';
  if (profile?.unitType === 'ramo' || (!profile?.unitType && unit.name.toLowerCase().startsWith('ramo'))) {
    unitType = 'ramo';
  } else if (profile?.unitType === 'ala' || (!profile?.unitType && unit.name.toLowerCase().startsWith('ala'))) {
    unitType = 'ala';
  }

  const typeLabel = unitType === 'ramo' ? 'Ramo' : 'Ala';
  const address = formatUnitAddress(profile);

  // Link para mapas
  let mapUrl = profile?.location?.mapUrl?.trim();
  if (!mapUrl && address && address !== 'Endereço não informado') {
    mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  }

  const contactLinks = extractUnitContactLinks(profile);
  const leadership = extractUnitLeadershipOverview(profile);

  // 5. Grupos vinculados
  const rawGroups = store.getGroupsForUnit(unitId, true) || [];
  const groups: StakeUnitGroupItem[] = rawGroups
    .filter(g => g.status === 'active')
    .map(g => ({
      id: g.id,
      name: g.name,
      dayOfWeek: g.dayOfWeek || 'Domingo',
      time: g.time || 'Horário não informado',
      location: g.location?.trim() || 'Local não informado',
      onlineUrl: g.onlineUrl,
      status: g.status,
    }));

  const formattedProfile: StakeUnitProfileOverviewProfile | null = profile ? {
    address,
    mapUrl: mapUrl || undefined,
    sacramentMeeting: {
      dayOfWeek: profile.sacramentMeeting?.dayOfWeek || 'Domingo',
      time: profile.sacramentMeeting?.time || 'Horário não informado',
      location: profile.sacramentMeeting?.location,
      onlineUrl: profile.sacramentMeeting?.onlineUrl,
    },
    contactLinks,
    updatedAt: profile.updatedAt,
    raw: profile,
  } : (address !== 'Endereço não informado' ? {
    address,
    mapUrl: mapUrl || undefined,
    sacramentMeeting: {
      dayOfWeek: 'Domingo',
      time: 'Horário não informado',
    },
    contactLinks: [],
  } : null);

  return {
    unit: {
      id: unit.id,
      name: unit.name,
      type: unitType,
      typeLabel,
      stakeId: unit.stakeId || '',
    },
    profile: formattedProfile,
    leadership,
    groups,
  };
}
