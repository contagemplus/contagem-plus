import {
  MissionaryCoordination,
  MissionaryCoordinationMeeting,
  MissionaryCoordinationStatus,
  MissionaryCoordinationWeekStatus,
  StakeMissionCoordination,
  User,
} from '../types';

export type { MissionaryCoordinationWeekStatus };
import { db } from '../storage';
import { Policies } from '../auth/permissions';
import { requireActiveStake } from './stake-organizations';
import { canManageCouncilMeetings } from './stake-council';
import { generateId } from '../utils/id';

export const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export function getMonthName(monthNumber: number): string {
  return MONTH_NAMES[monthNumber - 1] || '';
}

export interface WeekDateRange {
  weekNumber: 1 | 2 | 3 | 4;
  startDay: number;
  endDay: number;
  label: string;
}

export function getWeekDateRanges(year: number, month: number): WeekDateRange[] {
  const lastDayOfMonth = new Date(year, month, 0).getDate();
  return [
    { weekNumber: 1, startDay: 1, endDay: 7, label: `1ª semana (1 até 7)` },
    { weekNumber: 2, startDay: 8, endDay: 14, label: `2ª semana (8 até 14)` },
    { weekNumber: 3, startDay: 15, endDay: 21, label: `3ª semana (15 até 21)` },
    { weekNumber: 4, startDay: 22, endDay: lastDayOfMonth, label: `4ª semana (22 até ${lastDayOfMonth})` },
  ];
}

/**
 * Converte data ISO AAAA-MM-DD em string legível: "DiaDaSemana DD/MM"
 * Ex: "2026-09-13" -> "Domingo 13/09"
 */
export function formatWeekdayDate(dateString: string): string {
  if (!dateString) return '';
  const [y, m, d] = dateString.split('-').map(Number);
  if (!y || !m || !d) return dateString;
  const date = new Date(y, m - 1, d, 12, 0, 0);
  const weekdays = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const dayName = weekdays[date.getDay()] || 'Domingo';
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return `${dayName} ${dd}/${mm}`;
}

/**
 * Retorna a data ISO do domingo de uma determinada semana do mês.
 */
export function getSundayForWeek(year: number, month: number, weekNumber: 1 | 2 | 3 | 4): string {
  const ranges = getWeekDateRanges(year, month);
  const range = ranges.find(r => r.weekNumber === weekNumber) || ranges[0];
  for (let day = range.startDay; day <= range.endDay; day++) {
    const d = new Date(year, month - 1, day, 12, 0, 0);
    if (d.getDay() === 0) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(range.startDay).padStart(2, '0')}`;
}

export interface MissionaryHomeUnitRow {
  unitId: string;
  unitName: string;
  displayDate: string;
  status: MissionaryCoordinationWeekStatus;
  time?: string;
  meetingId?: string;
}

/**
 * Retorna o resumo executivo das unidades para o card principal do Conselho:
 * Tabela compacta: UNIDADE | DATA | STATUS
 */
export function getMissionaryHomeSummary(
  stakeId: string,
  targetYear?: number,
  targetMonth?: number
): {
  year: number;
  month: number;
  monthName: string;
  rows: MissionaryHomeUnitRow[];
} {
  requireActiveStake(stakeId);
  const now = new Date();
  const year = targetYear || now.getFullYear();
  const month = targetMonth || (now.getMonth() + 1);

  const units = db.getUnitsByStake(stakeId).filter(u => u.active !== false);
  const meetings = db.getMissionaryCoordinationMeetings(stakeId).filter(
    m => m.month === month && (m.date.startsWith(`${year}-`) || (m as any).year === year)
  );

  const rows: MissionaryHomeUnitRow[] = [];

  for (const unit of units) {
    const unitMeetings = meetings.filter(m => m.unitId === unit.id);
    const statusRecord = db.getMissionaryCoordinationStatus(stakeId, unit.id, year, month);

    let displayDate = '';
    let status: MissionaryCoordinationWeekStatus = 'not_informed';
    let time: string | undefined = undefined;
    let meetingId: string | undefined = undefined;

    if (unitMeetings.length > 0) {
      unitMeetings.sort((a, b) => b.date.localeCompare(a.date));
      const latest = unitMeetings[0];
      displayDate = formatWeekdayDate(latest.date);
      status = 'completed';
      time = latest.time;
      meetingId = latest.id;
    } else if (statusRecord) {
      const weeks: Array<{ num: 1 | 2 | 3 | 4; val: MissionaryCoordinationWeekStatus }> = [
        { num: 4, val: statusRecord.week4 },
        { num: 3, val: statusRecord.week3 },
        { num: 2, val: statusRecord.week2 },
        { num: 1, val: statusRecord.week1 },
      ];
      const answered = weeks.find(w => w.val !== 'not_informed');
      if (answered) {
        const sundayIso = getSundayForWeek(year, month, answered.num);
        displayDate = formatWeekdayDate(sundayIso);
        status = answered.val;
      } else {
        const sundayIso = getSundayForWeek(year, month, 1);
        displayDate = formatWeekdayDate(sundayIso);
        status = 'not_informed';
      }
    } else {
      const sundayIso = getSundayForWeek(year, month, 1);
      displayDate = formatWeekdayDate(sundayIso);
      status = 'not_informed';
    }

    rows.push({
      unitId: unit.id,
      unitName: unit.name,
      displayDate,
      status,
      time,
      meetingId,
    });
  }

  rows.sort((a, b) => a.unitName.localeCompare(b.unitName));

  return {
    year,
    month,
    monthName: getMonthName(month),
    rows,
  };
}


export interface UnitMissionaryLeaderInfo {
  name: string;
  phone?: string;
  cleanPhone?: string;
  title: string;
}

/**
 * Busca o Líder da Obra Missionária da unidade a partir do Perfil da Unidade.
 */
export function getUnitMissionaryLeader(unitId: string): UnitMissionaryLeaderInfo | null {
  const profile = db.getUnitProfile(unitId);
  const members = db.getMembers(unitId);

  // 1. Verificar em profile.leadership
  if (profile && profile.leadership) {
    for (const group of profile.leadership) {
      for (const pos of group.positions || []) {
        const titleLower = (pos.title || '').toLowerCase();
        if (
          titleLower.includes('missionár') ||
          titleLower.includes('missionar') ||
          titleLower.includes('obra missionária') ||
          titleLower.includes('obra missionaria')
        ) {
          const leaderName = pos.name || pos.nameSnapshot;
          if (leaderName) {
            let rawPhone = pos.phone || pos.phoneSnapshot || '';
            if (!rawPhone) {
              const matchedMember = members.find(
                m => m.fullName.trim().toLowerCase() === leaderName.trim().toLowerCase()
              );
              if (matchedMember?.phone) {
                rawPhone = matchedMember.phone;
              }
            }
            const digits = rawPhone.replace(/\D/g, '');
            const cleanPhone =
              digits.length >= 10
                ? digits.startsWith('55') && (digits.length === 12 || digits.length === 13)
                  ? digits.slice(2)
                  : digits
                : undefined;
            return {
              name: leaderName,
              phone: rawPhone || undefined,
              cleanPhone,
              title: pos.title || 'Líder da Obra Missionária',
            };
          }
        }
      }
    }
  }

  // 2. Verificar em db.getUnitCallings
  const callings = db.getUnitCallings(unitId);
  for (const calling of callings) {
    const titleLower = (calling.title || '').toLowerCase();
    const orgLower = (calling.organization || '').toLowerCase();
    if (
      titleLower.includes('missionár') ||
      titleLower.includes('missionar') ||
      titleLower.includes('obra missionária') ||
      titleLower.includes('obra missionaria') ||
      orgLower.includes('missionár') ||
      orgLower.includes('missionar')
    ) {
      const leaderName = calling.memberName;
      if (leaderName || calling.memberId) {
        let rawPhone = '';
        if (calling.memberId) {
          const m = db.getMember(calling.memberId);
          if (m?.phone) rawPhone = m.phone;
        }
        if (!rawPhone && leaderName) {
          const m = members.find(
            mem => mem.fullName.trim().toLowerCase() === leaderName.trim().toLowerCase()
          );
          if (m?.phone) rawPhone = m.phone;
        }
        const digits = rawPhone.replace(/\D/g, '');
        const cleanPhone =
          digits.length >= 10
            ? digits.startsWith('55') && (digits.length === 12 || digits.length === 13)
              ? digits.slice(2)
              : digits
            : undefined;
        return {
          name: leaderName || 'Líder da Obra Missionária',
          phone: rawPhone || undefined,
          cleanPhone,
          title: calling.title || 'Líder da Obra Missionária',
        };
      }
    }
  }

  return null;
}

/**
 * Busca as informações regulares de coordenação missionária no perfil da unidade.
 */
export function getUnitMissionarySchedule(unitId: string): MissionaryCoordination | null {
  const profile = db.getUnitProfile(unitId);
  return profile?.missionaryCoordination || null;
}

/**
 * Controle de Permissões:
 * - Presidência da Estaca: pode editar todas as unidades.
 * - Membro do Sumo Conselho: pode editar somente as unidades sob sua responsabilidade (mordomias).
 * - Usuário de Unidade: pode editar somente sua unidade.
 */
export function getUserMissionaryPermissions(user: User | null, stakeId: string) {
  const allUnits = db.getUnitsByStake(stakeId).filter(u => u.active !== false).map(u => u.id);

  if (!user) {
    // Ambiente local/dev sem login: permite gerenciamento para testes
    return { canViewAll: true, canEditAll: true, editableUnitIds: allUnits };
  }

  if (user.role === 'unidade' && user.unitId) {
    return { canViewAll: true, canEditAll: false, editableUnitIds: [user.unitId] };
  }

  // Verifica se é Presidência da Estaca ou administrador geral
  const isPresidency = canManageCouncilMeetings(user, stakeId) || user.username === 'estaca';

  if (isPresidency) {
    return { canViewAll: true, canEditAll: true, editableUnitIds: allUnits };
  }

  // Membro do Sumo Conselho: obtém unidades vinculadas às suas designações ativas
  const assignments = db.getStakeAssignments(stakeId).filter(a => a.status === 'active');
  const userAssignments = assignments.filter(a => {
    if (a.memberId === user.id) return true;
    const member = db.getMember(a.memberId);
    if (member && user.username && member.fullName.toLowerCase().includes(user.username.toLowerCase())) {
      return true;
    }
    return false;
  });

  const assignedUnitIds = Array.from(
    new Set(userAssignments.flatMap(a => a.relatedUnitIds || []))
  );

  // Se possui designações atribuídas explicitamente, edita apenas essas unidades
  if (assignedUnitIds.length > 0) {
    return {
      canViewAll: true,
      canEditAll: false,
      editableUnitIds: assignedUnitIds,
    };
  }

  // Se é liderança da estaca sem mordomias restritas, pode gerenciar todas as unidades
  if (Policies.canViewStakeReports(user)) {
    return { canViewAll: true, canEditAll: true, editableUnitIds: allUnits };
  }

  return {
    canViewAll: true,
    canEditAll: false,
    editableUnitIds: [],
  };
}

export function canUserEditUnitMissionaryCoordination(
  user: User | null,
  stakeId: string,
  unitId: string
): boolean {
  const perms = getUserMissionaryPermissions(user, stakeId);
  return perms.canEditAll || perms.editableUnitIds.includes(unitId);
}

export interface UnitMissionaryMonthRow {
  unitId: string;
  unitName: string;
  week1: MissionaryCoordinationWeekStatus;
  week2: MissionaryCoordinationWeekStatus;
  week3: MissionaryCoordinationWeekStatus;
  week4: MissionaryCoordinationWeekStatus;
  schedule?: MissionaryCoordination | null;
  leader?: UnitMissionaryLeaderInfo | null;
  meetings: MissionaryCoordinationMeeting[];
  canEdit: boolean;
}

export interface MissionaryMonthDashboard {
  year: number;
  month: number;
  monthName: string;
  weeks: WeekDateRange[];
  units: UnitMissionaryMonthRow[];
  totalCompleted: number;
  totalNotCompleted: number;
  totalNotInformed: number;
  allMeetings: MissionaryCoordinationMeeting[];
}

/**
 * Painel completo do mês da Coordenação Missionária da Estaca.
 * Garante estado inicial como 'not_informed' (❔ Não informado).
 */
export function getMissionaryCoordinationMonthlyDashboard(
  stakeId: string,
  year: number,
  month: number,
  user?: User | null
): MissionaryMonthDashboard {
  requireActiveStake(stakeId);

  const units = db.getUnitsByStake(stakeId).filter(u => u.active !== false);
  const meetings = db.getMissionaryCoordinationMeetings(stakeId).filter(
    m => m.month === month && (m.date.startsWith(`${year}-`) || (m as any).year === year)
  );

  const rows: UnitMissionaryMonthRow[] = [];
  let totalCompleted = 0;
  let totalNotCompleted = 0;
  let totalNotInformed = 0;

  for (const unit of units) {
    const statusRecord = db.getMissionaryCoordinationStatus(stakeId, unit.id, year, month);
    const unitMeetings = meetings.filter(m => m.unitId === unit.id);

    // Estado inicial padrão: 'not_informed'
    const week1 = statusRecord?.week1 ?? 'not_informed';
    const week2 = statusRecord?.week2 ?? 'not_informed';
    const week3 = statusRecord?.week3 ?? 'not_informed';
    const week4 = statusRecord?.week4 ?? 'not_informed';

    const weekList = [week1, week2, week3, week4];
    for (const w of weekList) {
      if (w === 'completed') totalCompleted++;
      else if (w === 'not_completed') totalNotCompleted++;
      else totalNotInformed++;
    }

    const schedule = getUnitMissionarySchedule(unit.id);
    const leader = getUnitMissionaryLeader(unit.id);
    const canEdit = user ? canUserEditUnitMissionaryCoordination(user, stakeId, unit.id) : true;

    rows.push({
      unitId: unit.id,
      unitName: unit.name,
      week1,
      week2,
      week3,
      week4,
      schedule,
      leader,
      meetings: unitMeetings,
      canEdit,
    });
  }

  // Ordena unidades por nome
  rows.sort((a, b) => a.unitName.localeCompare(b.unitName));

  return {
    year,
    month,
    monthName: getMonthName(month),
    weeks: getWeekDateRanges(year, month),
    units: rows,
    totalCompleted,
    totalNotCompleted,
    totalNotInformed,
    allMeetings: meetings,
  };
}

/**
 * Salva o status de uma semana específica de uma unidade.
 */
export function saveUnitMissionaryWeekStatus(
  stakeId: string,
  unitId: string,
  year: number,
  month: number,
  week: 1 | 2 | 3 | 4,
  status: MissionaryCoordinationWeekStatus,
  user?: User | null
): MissionaryCoordinationStatus {
  requireActiveStake(stakeId);
  if (user && !canUserEditUnitMissionaryCoordination(user, stakeId, unitId)) {
    throw new Error('Você não tem permissão para alterar os dados desta unidade.');
  }

  const existing = db.getMissionaryCoordinationStatus(stakeId, unitId, year, month);
  const updated: MissionaryCoordinationStatus = {
    id: existing?.id || generateId(),
    stakeId,
    unitId,
    year,
    month,
    week1: week === 1 ? status : (existing?.week1 || 'not_informed'),
    week2: week === 2 ? status : (existing?.week2 || 'not_informed'),
    week3: week === 3 ? status : (existing?.week3 || 'not_informed'),
    week4: week === 4 ? status : (existing?.week4 || 'not_informed'),
    updatedBy: user?.username || 'sistema',
    updatedAt: new Date().toISOString(),
  };

  db.saveMissionaryCoordinationStatus(updated);
  return updated;
}

/**
 * Salva lote de status mensais das unidades no modo de edição do card de controle.
 */
export function saveBatchMissionaryMonthStatuses(
  stakeId: string,
  year: number,
  month: number,
  updates: Record<
    string,
    {
      week1: MissionaryCoordinationWeekStatus;
      week2: MissionaryCoordinationWeekStatus;
      week3: MissionaryCoordinationWeekStatus;
      week4: MissionaryCoordinationWeekStatus;
    }
  >,
  user?: User | null
) {
  requireActiveStake(stakeId);
  for (const [unitId, weeks] of Object.entries(updates)) {
    if (user && !canUserEditUnitMissionaryCoordination(user, stakeId, unitId)) {
      continue; // Ignora unidades que o usuário não tem permissão de editar
    }
    const existing = db.getMissionaryCoordinationStatus(stakeId, unitId, year, month);
    const item: MissionaryCoordinationStatus = {
      id: existing?.id || generateId(),
      stakeId,
      unitId,
      year,
      month,
      week1: weeks.week1,
      week2: weeks.week2,
      week3: weeks.week3,
      week4: weeks.week4,
      updatedBy: user?.username || 'sistema',
      updatedAt: new Date().toISOString(),
    };
    db.saveMissionaryCoordinationStatus(item);
  }
}

export interface CreateMissionaryMeetingInput {
  stakeId: string;
  unitId: string;
  date: string; // AAAA-MM-DD
  time?: string;
  format: 'presencial' | 'online';
  location?: string;
  onlineLink?: string;
  notes?: string;
  authorId?: string;
  authorName?: string;
}

/**
 * Lança nova reunião de coordenação missionária e marca a respectiva semana como realizada.
 */
export function createMissionaryCoordinationMeeting(
  input: CreateMissionaryMeetingInput,
  user?: User | null
): MissionaryCoordinationMeeting {
  requireActiveStake(input.stakeId);
  if (user && !canUserEditUnitMissionaryCoordination(user, input.stakeId, input.unitId)) {
    throw new Error('Você não tem permissão para lançar reunião nesta unidade.');
  }

  const parts = input.date.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);

  let weekNumber: 1 | 2 | 3 | 4 = 1;
  if (day <= 7) weekNumber = 1;
  else if (day <= 14) weekNumber = 2;
  else if (day <= 21) weekNumber = 3;
  else weekNumber = 4;

  const leader = getUnitMissionaryLeader(input.unitId);

  const meeting: MissionaryCoordinationMeeting = {
    id: generateId(),
    stakeId: input.stakeId,
    unitId: input.unitId,
    date: input.date,
    time: input.time,
    month,
    weekNumber,
    format: input.format,
    location: input.location,
    onlineLink: input.onlineLink,
    leaderId: undefined,
    leaderName: leader?.name,
    notes: input.notes,
    createdBy: input.authorName || user?.username || 'sistema',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  db.saveMissionaryCoordinationMeeting(meeting);

  // Marca automaticamente a semana como realizada
  saveUnitMissionaryWeekStatus(input.stakeId, input.unitId, year, month, weekNumber, 'completed', user);

  return meeting;
}

/**
 * Remove reunião de coordenação missionária.
 */
export function deleteMissionaryCoordinationMeeting(
  stakeId: string,
  meetingId: string,
  user?: User | null
): void {
  requireActiveStake(stakeId);
  const meeting = db.getMissionaryCoordinationMeeting(meetingId);
  if (!meeting) return;

  if (user && !canUserEditUnitMissionaryCoordination(user, stakeId, meeting.unitId)) {
    throw new Error('Você não tem permissão para excluir reuniões desta unidade.');
  }

  db.deleteMissionaryCoordinationMeeting(meetingId);
}

/**
 * Lista reuniões registradas com filtragem por permissão do usuário.
 */
export function listMissionaryCoordinationMeetings(
  stakeId: string,
  user?: User | null
): MissionaryCoordinationMeeting[] {
  requireActiveStake(stakeId);
  const meetings = db.getMissionaryCoordinationMeetings(stakeId);
  const perms = getUserMissionaryPermissions(user || null, stakeId);

  if (perms.canEditAll) {
    return [...meetings].sort((a, b) => b.date.localeCompare(a.date));
  }

  // Filtra apenas reuniões das unidades atribuídas
  return meetings
    .filter(m => perms.editableUnitIds.includes(m.unitId))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Gera texto formatado para copiar o resumo da semana para WhatsApp/clipboard.
 */
export function generateWeekSummaryCopyText(
  stakeId: string,
  year: number,
  month: number,
  weekNumber: 1 | 2 | 3 | 4
): string {
  const monthNameUpper = getMonthName(month).toUpperCase();
  const ranges = getWeekDateRanges(year, month);
  const range = ranges.find(r => r.weekNumber === weekNumber) || ranges[0];
  const dashboard = getMissionaryCoordinationMonthlyDashboard(stakeId, year, month);

  const lines: string[] = [
    `REUNIÃO DE CORRELAÇÃO DE ${monthNameUpper}`,
    `${weekNumber}ª semana (${range.startDay} até ${range.endDay})`,
    '',
  ];

  for (const unit of dashboard.units) {
    const statusKey = `week${weekNumber}` as 'week1' | 'week2' | 'week3' | 'week4';
    const status = unit[statusKey];
    const icon = status === 'completed' ? '✅' : status === 'not_completed' ? '❌' : '❔';
    lines.push(`${unit.unitName} > ${icon}`);
  }

  return lines.join('\n');
}

/**
 * Gera texto formatado para copiar o acompanhamento mensal de todas as 4 semanas para WhatsApp/clipboard.
 */
export function generateMonthSummaryCopyText(
  stakeId: string,
  year: number,
  month: number
): string {
  const monthNameUpper = getMonthName(month).toUpperCase();
  const dashboard = getMissionaryCoordinationMonthlyDashboard(stakeId, year, month);

  const lines: string[] = [
    `COORDENAÇÃO MISSIONÁRIA — ${monthNameUpper} DE ${year}`,
    'Reuniões realizadas no mês',
    '',
  ];

  const iconFor = (status: MissionaryCoordinationWeekStatus) => {
    if (status === 'completed') return '✅';
    if (status === 'not_completed') return '❌';
    return '❔';
  };

  for (const unit of dashboard.units) {
    const w1 = iconFor(unit.week1);
    const w2 = iconFor(unit.week2);
    const w3 = iconFor(unit.week3);
    const w4 = iconFor(unit.week4);
    lines.push(unit.unitName);
    lines.push(`1: ${w1}   2: ${w2}   3: ${w3}   4: ${w4}`);
    lines.push('');
  }

  lines.push('Legenda:');
  lines.push('✅ Realizada   ❌ Não realizada   ❔ Não informado');

  return lines.join('\n');
}

// Compatibilidade com código legado
export function getStakeMissionCoordinationOverview(stakeId: string) {
  const now = new Date();
  const dashboard = getMissionaryCoordinationMonthlyDashboard(stakeId, now.getFullYear(), now.getMonth() + 1);
  return {
    meetings: dashboard.allMeetings,
    units: dashboard.units.map(u => ({
      id: u.unitId,
      name: u.unitName,
      missionaryCoordination: u.schedule,
    })),
    nextMeeting: null,
  };
}

export function listStakeMissionCoordinations(stakeId: string): StakeMissionCoordination[] {
  requireActiveStake(stakeId);
  return db.getStakeMissionCoordinations(stakeId).sort((a, b) => b.date.localeCompare(a.date));
}

export function getMissionCoordinationCalendar(
  stakeId: string,
  year: number,
  month?: number,
  unitId?: string
) {
  const currentMonth = month || new Date().getMonth() + 1;
  const dashboard = getMissionaryCoordinationMonthlyDashboard(stakeId, year, currentMonth);

  const units = dashboard.units
    .filter(u => !unitId || u.unitId === unitId)
    .map(u => ({
      id: u.unitId,
      name: u.unitName,
      weeks: [
        { date: `${year}-${String(currentMonth).padStart(2, '0')}-05`, done: u.week1 === 'completed' },
        { date: `${year}-${String(currentMonth).padStart(2, '0')}-12`, done: u.week2 === 'completed' },
        { date: `${year}-${String(currentMonth).padStart(2, '0')}-19`, done: u.week3 === 'completed' },
        { date: `${year}-${String(currentMonth).padStart(2, '0')}-26`, done: u.week4 === 'completed' },
      ],
    }));

  return { units, records: dashboard.allMeetings };
}

export function getMissionCoordinationEditors(stakeId: string, unitId: string) {
  requireActiveStake(stakeId);
  const assignments = db.getStakeAssignments(stakeId).filter(
    item => item.status === 'active' && item.relatedUnitIds?.includes(unitId)
  );

  return assignments
    .map(assignment => {
      const member = db.getMember(assignment.memberId);
      return {
        id: assignment.memberId,
        memberId: assignment.memberId,
        name: member?.fullName ?? 'Líder sem cadastro',
        memberName: member?.fullName ?? 'Líder sem cadastro',
        assignmentTitle: assignment.title,
        responsibilityType: assignment.responsibilityType,
      };
    })
    .filter(item => item.id);
}

export function canEditMissionCoordinationUnit(stakeId: string, unitId: string, userId: string): boolean {
  return getMissionCoordinationEditors(stakeId, unitId).some(e => e.id === userId);
}
