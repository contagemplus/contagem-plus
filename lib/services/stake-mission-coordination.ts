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
import { requireActiveStake } from './stake-organizations';
import {
  canAccessAllStakeUnits,
  canAccessAllUnitsMissionaryCoordination,
  canAccessStakeModuleCard,
  canEditStakeModuleCard,
  getUserResponsibleUnitIds,
} from './account-permissions';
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
  weekNumber: number; // 1, 2, 3, 4, 5, 6
  startDate: string; // ISO AAAA-MM-DD
  endDate: string; // ISO AAAA-MM-DD
  startDay: number;
  startMonth: number;
  endDay: number;
  endMonth: number;
  label: string; // Ex: "Semana 1 — 27/09 a 03/10"
  compactLabel: string; // Ex: "27/09 a 03/10"
  shortLabel: string; // Ex: "Semana 1"
}

/**
 * Converte nome do dia da semana (ex: 'Sexta-feira', 'Domingo') em número 0-6 (0=Domingo, 6=Sábado).
 */
export function parseWeekdayNumber(dayName?: string): number | null {
  if (!dayName) return null;
  const clean = dayName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (clean.startsWith('dom')) return 0;
  if (clean.startsWith('seg')) return 1;
  if (clean.startsWith('ter')) return 2;
  if (clean.startsWith('qua')) return 3;
  if (clean.startsWith('qui')) return 4;
  if (clean.startsWith('sex')) return 5;
  if (clean.startsWith('sab')) return 6;
  return null;
}

/**
 * Retorna a data ISO (AAAA-MM-DD) correspondente a um dia da semana (0-6) dentro do intervalo, ou null.
 */
export function getDateForWeekdayInRange(
  startDateIso: string,
  endDateIso: string,
  targetWeekday: number
): string | null {
  const [sy, sm, sd] = startDateIso.split('-').map(Number);
  const [ey, em, ed] = endDateIso.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd, 12, 0, 0);
  const end = new Date(ey, em - 1, ed, 12, 0, 0);

  const cur = new Date(start);
  while (cur <= end) {
    if (cur.getDay() === targetWeekday) {
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, '0');
      const d = String(cur.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return null;
}

/**
 * Verifica se um intervalo de datas (inclusive) contém um determinado dia da semana (0-6).
 */
export function doesRangeContainWeekday(
  startDateIso: string,
  endDateIso: string,
  targetWeekday: number
): boolean {
  return getDateForWeekdayInRange(startDateIso, endDateIso, targetWeekday) !== null;
}

/**
 * Divide o mês em períodos internos, sem incluir datas de outros meses:
 * - Semana 1: Dia 01 ao 07
 * - Semana 2: Dia 08 ao 14
 * - Semana 3: Dia 15 ao 21
 * - Semana 4: Dia 22 ao 28
 * - Semana 5: Dia 29 até o último dia do mês (meses de 29, 30 ou 31 dias)
 * Meses de 28 dias possuem exatamente 4 períodos.
 */
export function getWeekDateRanges(year: number, month: number): WeekDateRange[] {
  // Último dia do mês (ex: 28, 29, 30 ou 31)
  const lastDayOfMonth = new Date(year, month, 0, 12, 0, 0).getDate();

  const formatIso = (day: number) => {
    const y = year;
    const m = String(month).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const formatDDMM = (day: number) => {
    const d = String(day).padStart(2, '0');
    const m = String(month).padStart(2, '0');
    return `${d}/${m}`;
  };

  const rangesDef: Array<{ weekNum: number; startDay: number; endDay: number }> = [
    { weekNum: 1, startDay: 1, endDay: 7 },
    { weekNum: 2, startDay: 8, endDay: 14 },
    { weekNum: 3, startDay: 15, endDay: 21 },
    { weekNum: 4, startDay: 22, endDay: 28 },
  ];

  if (lastDayOfMonth > 28) {
    rangesDef.push({ weekNum: 5, startDay: 29, endDay: lastDayOfMonth });
  }

  return rangesDef.map(def => {
    const startDate = formatIso(def.startDay);
    const endDate = formatIso(def.endDay);
    const startStr = formatDDMM(def.startDay);
    const endStr = formatDDMM(def.endDay);

    return {
      weekNumber: def.weekNum,
      startDate,
      endDate,
      startDay: def.startDay,
      startMonth: month,
      endDay: def.endDay,
      endMonth: month,
      label: `Semana ${def.weekNum} — ${startStr} a ${endStr}`,
      compactLabel: `${startStr} a ${endStr}`,
      shortLabel: `Semana ${def.weekNum}`,
    };
  });
}

/**
 * Retorna o número do período da semana correspondente para uma data ISO específica dentro do mês:
 * 1 a 7 -> 1, 8 a 14 -> 2, 15 a 21 -> 3, 22 a 28 -> 4, 29+ -> 5.
 */
export function getWeekNumberForDate(dateString: string, year?: number, month?: number): number {
  if (!dateString) return 1;
  const parts = dateString.split('-').map(Number);
  const day = parts[2];
  if (!day) return 1;
  if (day <= 7) return 1;
  if (day <= 14) return 2;
  if (day <= 21) return 3;
  if (day <= 28) return 4;
  return 5;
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
 * Retorna a data ISO exata (AAAA-MM-DD) do dia habitual da unidade dentro da semana do mês.
 * Caso o dia habitual não esteja configurado ou não ocorra no período, retorna o domingo da semana ou o início do período.
 */
export function getUnitDateForWeek(
  year: number,
  month: number,
  weekNumber: number,
  dayOfWeek?: string
): string {
  const ranges = getWeekDateRanges(year, month);
  const range = ranges.find(r => r.weekNumber === weekNumber) || ranges[0];
  if (!range) {
    return `${year}-${String(month).padStart(2, '0')}-01`;
  }

  const weekdayNum = parseWeekdayNumber(dayOfWeek);
  if (weekdayNum !== null) {
    const matched = getDateForWeekdayInRange(range.startDate, range.endDate, weekdayNum);
    if (matched) return matched;
  }

  return getDateForWeekdayInRange(range.startDate, range.endDate, 0) || range.startDate;
}

/**
 * Retorna a data ISO do domingo correspondente a uma determinada semana do mês (ou início do período se não houver domingo).
 */
export function getSundayForWeek(year: number, month: number, weekNumber: number): string {
  return getUnitDateForWeek(year, month, weekNumber, 'Domingo');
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
    m => !m.isDraft && m.month === month && (m.date.startsWith(`${year}-`) || (m as any).year === year)
  );

  const rows: MissionaryHomeUnitRow[] = [];

  for (const unit of units) {
    const unitMeetings = meetings.filter(m => m.unitId === unit.id);
    const statusRecord = db.getMissionaryCoordinationStatus(stakeId, unit.id, year, month);
    const schedule = getUnitMissionarySchedule(unit.id);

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
      const weeks: Array<{ num: 1 | 2 | 3 | 4 | 5; val: MissionaryCoordinationWeekStatus }> = [
        ...(statusRecord.week5 ? [{ num: 5 as const, val: statusRecord.week5 }] : []),
        { num: 4, val: statusRecord.week4 },
        { num: 3, val: statusRecord.week3 },
        { num: 2, val: statusRecord.week2 },
        { num: 1, val: statusRecord.week1 },
      ];
      const answered = weeks.find(w => w.val !== 'not_informed');
      if (answered) {
        const unitDateIso = getUnitDateForWeek(year, month, answered.num, schedule?.dayOfWeek);
        displayDate = formatWeekdayDate(unitDateIso);
        status = answered.val;
      } else {
        const unitDateIso = getUnitDateForWeek(year, month, 1, schedule?.dayOfWeek);
        displayDate = formatWeekdayDate(unitDateIso);
        status = 'not_informed';
      }
    } else {
      const unitDateIso = getUnitDateForWeek(year, month, 1, schedule?.dayOfWeek);
      displayDate = formatWeekdayDate(unitDateIso);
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

  // 3. Fallback: Conselheiro (Bispado ou Quórum de Élderes) designado para Obra Missionária
  if (profile && profile.leadership) {
    for (const group of profile.leadership) {
      for (const pos of group.positions || []) {
        const desigLower = (pos.designation || '').trim().toLowerCase();
        if (!pos.isOpen && pos.name?.trim() && desigLower.includes('obra mission')) {
          let rawPhone = pos.phone || pos.phoneSnapshot || '';
          if (!rawPhone && pos.memberId) {
            const m = db.getMember(pos.memberId);
            if (m?.phone) rawPhone = m.phone;
          }
          if (!rawPhone) {
            const matchedMember = members.find(
              m => m.fullName.trim().toLowerCase() === pos.name!.trim().toLowerCase()
            );
            if (matchedMember?.phone) rawPhone = matchedMember.phone;
          }
          const digits = rawPhone.replace(/\D/g, '');
          const cleanPhone =
            digits.length >= 10
              ? digits.startsWith('55') && (digits.length === 12 || digits.length === 13)
                ? digits.slice(2)
                : digits
              : undefined;
          return {
            name: pos.name.trim(),
            phone: rawPhone || undefined,
            cleanPhone,
            title: `${pos.title} (${pos.designation})`,
          };
        }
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
 * - Acesso Geral (Presidência / Secretariado): pode editar todas as unidades.
 * - Membro do Sumo Conselho (acesso restrito): pode editar somente as unidades sob sua responsabilidade.
 * - Usuário de Unidade: pode editar somente sua unidade.
 */
export function getUserMissionaryPermissions(user: User | null, stakeId: string) {
  const allUnits = db.getUnitsByStake(stakeId).filter(u => u.active !== false).map(u => u.id);

  if (!user) {
    if (process.env.NODE_ENV === 'production') {
      return { canViewAll: false, canEditAll: false, editableUnitIds: [] };
    }
    // Ambiente local/dev sem login: permite gerenciamento para testes
    return { canViewAll: true, canEditAll: true, editableUnitIds: allUnits };
  }

  if (user.role === 'unidade' && user.unitId) {
    return { canViewAll: true, canEditAll: false, editableUnitIds: [user.unitId] };
  }

  if (user.role !== 'estaca') {
    return { canViewAll: false, canEditAll: false, editableUnitIds: [] };
  }

  const canViewCard = canAccessStakeModuleCard(
    user,
    'conselho',
    'coordenacao_missionaria',
    stakeId
  );
  const canEditCard = canEditStakeModuleCard(
    user,
    'conselho',
    'coordenacao_missionaria',
    stakeId
  );

  if (!canEditCard) {
    return {
      canViewAll: canViewCard,
      canEditAll: false,
      editableUnitIds: [],
    };
  }

  // Acesso Geral (Presidência / Secretariado) ou Sumo Conselheiro liberado para todas as unidades / Coordenação Missionária
  if (
    canAccessAllStakeUnits(user, stakeId) ||
    canAccessAllUnitsMissionaryCoordination(user, stakeId)
  ) {
    return { canViewAll: true, canEditAll: true, editableUnitIds: allUnits };
  }

  // Acesso Restrito (Membro do Sumo Conselho): edita e lança reuniões somente para suas unidades responsáveis
  const responsibleUnitIds = getUserResponsibleUnitIds(user, stakeId).filter((uId) =>
    allUnits.includes(uId)
  );

  return {
    canViewAll: true,
    canEditAll: false,
    editableUnitIds: responsibleUnitIds,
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

/**
 * Regra de privacidade de rascunhos: reuniões finalizadas são visíveis a quem tem permissão,
 * mas rascunhos em aberto só são visíveis para a conta que os iniciou.
 */
export function isMissionaryDraftVisibleToUser(
  meeting: Pick<MissionaryCoordinationMeeting, 'isDraft' | 'createdBy' | 'createdByUserId'>,
  user?: User | null
): boolean {
  if (!meeting.isDraft) return true;
  if (!user) {
    return !meeting.createdByUserId && (!meeting.createdBy || meeting.createdBy === 'sistema');
  }
  if (meeting.createdByUserId) {
    return meeting.createdByUserId === user.id;
  }
  return Boolean(
    meeting.createdBy && meeting.createdBy.trim().toLowerCase() === user.username.trim().toLowerCase()
  );
}

/**
 * Resolve o stakeId de uma unidade a partir do cadastro da unidade, do usuário ou da estaca ativa.
 */
export function resolveStakeIdForUnit(unitId?: string, user?: User | null): string | null {
  if (unitId) {
    const unitStakeId = db.getUnit(unitId)?.stakeId;
    if (unitStakeId) return unitStakeId;
  }
  if (user?.stakeId) return user.stakeId;
  const activeStake = db.getStakes().find(s => s.status === 'active');
  return activeStake?.id || null;
}

export interface MissionaryWeekConflict {
  unitId: string;
  unitName: string;
  weekNumber: number;
  weekLabel: string;
  meetingDate: string;
  meetingId: string;
}

export interface UnitMissionaryMonthRow {
  unitId: string;
  unitName: string;
  week1: MissionaryCoordinationWeekStatus;
  week2: MissionaryCoordinationWeekStatus;
  week3: MissionaryCoordinationWeekStatus;
  week4: MissionaryCoordinationWeekStatus;
  week5?: MissionaryCoordinationWeekStatus;
  week6?: MissionaryCoordinationWeekStatus;
  weekStatuses: Record<number, MissionaryCoordinationWeekStatus>;
  weekApplicable?: Record<number, boolean>;
  weekDates?: Record<number, string | null>;
  schedule?: MissionaryCoordination | null;
  leader?: UnitMissionaryLeaderInfo | null;
  meetings: MissionaryCoordinationMeeting[];
  canEdit: boolean;
  conflicts?: MissionaryWeekConflict[];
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
  totalNotApplicable?: number;
  allMeetings: MissionaryCoordinationMeeting[];
  conflicts: MissionaryWeekConflict[];
}

/**
 * Painel completo do mês da Coordenação Missionária da Estaca.
 * Adapta dinamicamente as colunas visíveis (4 ou 5 semanas) conforme o dia habitual cadastrado
 * nas unidades da Estaca: a 5ª semana só é exibida se ao menos uma unidade tiver reunião prevista
 * ou registrada nos dias finais do mês (29+).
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
    m => !m.isDraft && m.month === month && (m.date.startsWith(`${year}-`) || (m as any).year === year)
  );
  const allRanges = getWeekDateRanges(year, month);

  const rows: UnitMissionaryMonthRow[] = [];
  const allConflicts: MissionaryWeekConflict[] = [];

  for (const unit of units) {
    const statusRecord = db.getMissionaryCoordinationStatus(stakeId, unit.id, year, month);
    const unitMeetings = meetings.filter(m => m.unitId === unit.id);
    const schedule = getUnitMissionarySchedule(unit.id);
    const habitualWeekday = parseWeekdayNumber(schedule?.dayOfWeek);
    const leader = getUnitMissionaryLeader(unit.id);
    const canEdit = user ? canUserEditUnitMissionaryCoordination(user, stakeId, unit.id) : true;

    const weekStatuses: Record<number, MissionaryCoordinationWeekStatus> = {};
    const weekApplicable: Record<number, boolean> = {};
    const weekDates: Record<number, string | null> = {};

    for (const r of allRanges) {
      const fieldKey = `week${r.weekNumber}` as keyof MissionaryCoordinationStatus;
      const explicitVal = statusRecord
        ? (statusRecord[fieldKey] as MissionaryCoordinationWeekStatus | undefined)
        : undefined;
      const matchMeeting = unitMeetings.find(m => m.date >= r.startDate && m.date <= r.endDate);

      const weekdayDate =
        habitualWeekday !== null
          ? getDateForWeekdayInRange(r.startDate, r.endDate, habitualWeekday)
          : null;
      const isApplicable = r.weekNumber <= 4 ? true : weekdayDate !== null;

      weekApplicable[r.weekNumber] = isApplicable;
      weekDates[r.weekNumber] = matchMeeting?.date || weekdayDate;

      let val: MissionaryCoordinationWeekStatus = 'not_informed';

      if (explicitVal === 'completed') {
        val = 'completed';
      } else if (explicitVal === 'not_completed') {
        // Se a unidade possui dia habitual definido e esse dia não ocorre no período, não considerar como não realizada
        if (habitualWeekday !== null && weekdayDate === null) {
          val = 'not_applicable';
        } else {
          val = 'not_completed';
        }
      } else if (explicitVal === 'not_applicable') {
        val = 'not_applicable';
      } else if (matchMeeting) {
        val = 'completed';
      } else {
        // Sem valor explícito ou 'not_informed'
        if (habitualWeekday !== null) {
          val = weekdayDate === null ? 'not_applicable' : 'not_informed';
        } else {
          // Quando o dia habitual da reunião ainda não estiver cadastrado, não presumir que houve reunião no 5º período
          val = r.weekNumber === 5 ? 'not_applicable' : 'not_informed';
        }
      }

      weekStatuses[r.weekNumber] = val;
    }

    // Auditoria de conflitos: semana marcada como 'not_completed' mas que possui reunião no histórico
    const unitConflicts: MissionaryWeekConflict[] = [];
    for (const r of allRanges) {
      if (weekStatuses[r.weekNumber] === 'not_completed') {
        const matchMeeting = unitMeetings.find(m => m.date >= r.startDate && m.date <= r.endDate);
        if (matchMeeting) {
          const conflict: MissionaryWeekConflict = {
            unitId: unit.id,
            unitName: unit.name,
            weekNumber: r.weekNumber,
            weekLabel: r.label,
            meetingDate: matchMeeting.date,
            meetingId: matchMeeting.id,
          };
          unitConflicts.push(conflict);
          allConflicts.push(conflict);
        }
      }
    }

    rows.push({
      unitId: unit.id,
      unitName: unit.name,
      week1: weekStatuses[1] || 'not_informed',
      week2: weekStatuses[2] || 'not_informed',
      week3: weekStatuses[3] || 'not_informed',
      week4: weekStatuses[4] || 'not_informed',
      week5: weekStatuses[5],
      week6: weekStatuses[6],
      weekStatuses,
      weekApplicable,
      weekDates,
      schedule,
      leader,
      meetings: unitMeetings,
      canEdit,
      conflicts: unitConflicts,
    });
  }

  // Ordena unidades por nome
  rows.sort((a, b) => a.unitName.localeCompare(b.unitName));

  // Colunas visíveis: semanas 1..4 sempre; semana 5 apenas se ao menos 1 unidade tiver dia habitual ou registro no período 5
  const visibleRanges = allRanges.filter((r) => {
    if (r.weekNumber <= 4) return true;
    return rows.some(
      (row) =>
        row.weekApplicable?.[r.weekNumber] === true ||
        row.weekStatuses[r.weekNumber] === 'completed' ||
        row.weekStatuses[r.weekNumber] === 'not_completed'
    );
  });

  let totalCompleted = 0;
  let totalNotCompleted = 0;
  let totalNotInformed = 0;
  let totalNotApplicable = 0;

  for (const row of rows) {
    for (const r of visibleRanges) {
      const val = row.weekStatuses[r.weekNumber] || 'not_informed';
      if (val === 'completed') totalCompleted++;
      else if (val === 'not_completed') totalNotCompleted++;
      else if (val === 'not_applicable') totalNotApplicable++;
      else totalNotInformed++;
    }
  }

  return {
    year,
    month,
    monthName: getMonthName(month),
    weeks: visibleRanges,
    units: rows,
    totalCompleted,
    totalNotCompleted,
    totalNotInformed,
    totalNotApplicable,
    allMeetings: meetings,
    conflicts: allConflicts,
  };
}

/**
 * Salva o status de uma semana específica de uma unidade (suportando semanas 1 a 6).
 */
export function saveUnitMissionaryWeekStatus(
  stakeId: string,
  unitId: string,
  year: number,
  month: number,
  week: number,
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
    week5: week === 5 ? status : existing?.week5,
    week6: week === 6 ? status : existing?.week6,
    updatedBy: user?.username || 'sistema',
    updatedAt: new Date().toISOString(),
  };

  db.saveMissionaryCoordinationStatus(updated);
  return updated;
}

/**
 * Salva lote de status mensais das unidades no modo de edição do card de controle.
 * Suporta dinamicamente 4, 5 ou 6 semanas e retorna eventuais conflitos detectados.
 */
export function saveBatchMissionaryMonthStatuses(
  stakeId: string,
  year: number,
  month: number,
  updates: Record<string, Record<string, MissionaryCoordinationWeekStatus>>,
  user?: User | null
): { savedCount: number; conflicts: MissionaryWeekConflict[] } {
  requireActiveStake(stakeId);
  const allMeetings = db.getMissionaryCoordinationMeetings(stakeId).filter(
    m => !m.isDraft && m.month === month && (m.date.startsWith(`${year}-`) || (m as any).year === year)
  );
  const units = db.getUnitsByStake(stakeId);
  const ranges = getWeekDateRanges(year, month);
  const detectedConflicts: MissionaryWeekConflict[] = [];

  for (const [unitId, weekMap] of Object.entries(updates)) {
    if (user && !canUserEditUnitMissionaryCoordination(user, stakeId, unitId)) {
      continue; // Ignora unidades que o usuário não tem permissão de editar
    }
    const unit = units.find(u => u.id === unitId);
    const existing = db.getMissionaryCoordinationStatus(stakeId, unitId, year, month);

    const getWeekVal = (num: number): MissionaryCoordinationWeekStatus => {
      const explicit = weekMap[`week${num}`] || weekMap[String(num)];
      if (explicit) return explicit;
      const existVal = (existing as any)?.[`week${num}`];
      return existVal || 'not_informed';
    };

    const item: MissionaryCoordinationStatus = {
      id: existing?.id || generateId(),
      stakeId,
      unitId,
      year,
      month,
      week1: getWeekVal(1),
      week2: getWeekVal(2),
      week3: getWeekVal(3),
      week4: getWeekVal(4),
      week5: ranges.length >= 5 ? getWeekVal(5) : existing?.week5,
      week6: ranges.length >= 6 ? getWeekVal(6) : existing?.week6,
      updatedBy: user?.username || 'sistema',
      updatedAt: new Date().toISOString(),
    };
    db.saveMissionaryCoordinationStatus(item);

    // Auditoria de conflitos com reuniões salvas
    const unitMeetings = allMeetings.filter(m => m.unitId === unitId);
    for (const r of ranges) {
      const statusKey = `week${r.weekNumber}` as keyof MissionaryCoordinationStatus;
      const statusVal = item[statusKey];
      if (statusVal === 'not_completed') {
        const matchMeeting = unitMeetings.find(m => m.date >= r.startDate && m.date <= r.endDate);
        if (matchMeeting) {
          detectedConflicts.push({
            unitId,
            unitName: unit?.name || unitId,
            weekNumber: r.weekNumber,
            weekLabel: r.label,
            meetingDate: matchMeeting.date,
            meetingId: matchMeeting.id,
          });
        }
      }
    }
  }

  return { savedCount: Object.keys(updates).length, conflicts: detectedConflicts };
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
 * Identifica dinamicamente a semana de calendário da data.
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

  const weekNumber = getWeekNumberForDate(input.date, year, month);
  const leader = getUnitMissionaryLeader(input.unitId);

  const meeting: MissionaryCoordinationMeeting = {
    id: generateId(),
    stakeId: input.stakeId,
    unitId: input.unitId,
    date: input.date,
    time: input.time,
    month,
    weekNumber: weekNumber as any,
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

  // Marca automaticamente a respectiva semana como realizada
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
  if (!meeting || meeting.stakeId !== stakeId) return;

  if (user && !canUserEditUnitMissionaryCoordination(user, stakeId, meeting.unitId)) {
    throw new Error('Você não tem permissão para excluir reuniões desta unidade.');
  }

  if (meeting.isDraft) {
    const draftActions = db.getMissionaryActions(stakeId, meeting.unitId).filter(a => a.meetingId === meetingId);
    for (const action of draftActions) {
      db.deleteMissionaryAction(action.id);
    }
  }

  db.deleteMissionaryCoordinationMeeting(meetingId);
}

/**
 * Lista reuniões registradas com filtragem por permissão do usuário e privacidade de rascunhos.
 */
export function listMissionaryCoordinationMeetings(
  stakeId: string,
  user?: User | null
): MissionaryCoordinationMeeting[] {
  requireActiveStake(stakeId);
  const meetings = db.getMissionaryCoordinationMeetings(stakeId);
  const perms = getUserMissionaryPermissions(user || null, stakeId);
  const visibleByDraftRule = meetings.filter(m => isMissionaryDraftVisibleToUser(m, user));

  if (perms.canEditAll) {
    return visibleByDraftRule.sort((a, b) => b.date.localeCompare(a.date));
  }

  // Filtra apenas reuniões das unidades atribuídas
  return visibleByDraftRule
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
  weekNumber: number
): string {
  const monthNameUpper = getMonthName(month).toUpperCase();
  const ranges = getWeekDateRanges(year, month);
  const range = ranges.find(r => r.weekNumber === weekNumber) || ranges[0];
  const dashboard = getMissionaryCoordinationMonthlyDashboard(stakeId, year, month);

  const lines: string[] = [
    `REUNIÃO DE COORDENAÇÃO MISSIONÁRIA — ${monthNameUpper} DE ${year}`,
    range ? range.label : `Semana ${weekNumber}`,
    '',
  ];

  for (const unit of dashboard.units) {
    const status = unit.weekStatuses?.[weekNumber] || (unit as any)[`week${weekNumber}`] || 'not_informed';
    const icon =
      status === 'completed'
        ? '✅'
        : status === 'not_completed'
        ? '❌'
        : status === 'not_applicable'
        ? '⚪'
        : '❔';
    lines.push(`${unit.unitName} > ${icon}`);
  }

  return lines.join('\n');
}

/**
 * Gera texto formatado para copiar o acompanhamento mensal para WhatsApp/clipboard,
 * suportando dinamicamente todas as semanas do mês e exibindo a legenda de períodos.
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
    if (status === 'not_applicable') return '⚪';
    return '❔';
  };

  for (const unit of dashboard.units) {
    const weekParts = dashboard.weeks.map(w => {
      const status = unit.weekStatuses?.[w.weekNumber] || (unit as any)[`week${w.weekNumber}`] || 'not_informed';
      return `${w.weekNumber}: ${iconFor(status)}`;
    });
    lines.push(unit.unitName);
    lines.push(weekParts.join('   '));
    lines.push('');
  }

  lines.push('Períodos:');
  lines.push(dashboard.weeks.map(w => `${w.shortLabel} — ${w.compactLabel}`).join(' · '));
  lines.push('');
  lines.push('Legenda:');
  lines.push('✅ Realizada   ❌ Não realizada   ⚪ Não aplicável   ❔ Não informado');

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
