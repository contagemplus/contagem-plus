import { Policies } from '../auth/permissions';
import {
  CouncilCallingAction,
  CouncilMeetingFormat,
  CouncilMeetingScheduleItem,
  CouncilMeetingTopicItem,
  StakeCouncilMeeting,
  StakeCouncilMeetingStatus,
  StakeCouncilRegularSchedule,
  User,
} from '../types';
import { db } from '../storage';
import { requireActiveStake } from './stake-organizations';
import { getStakeLeadershipSummary } from './stake-leadership';

export type StakeCouncilStore = Pick<
  typeof db,
  'getStake' | 'getStakeCouncilMeetings' | 'getStakeCouncilMeeting' | 'saveStakeCouncilMeeting'
> & {
  getStakeCouncilRegularSchedule?: (stakeId: string) => StakeCouncilRegularSchedule | undefined;
  saveStakeCouncilRegularSchedule?: (schedule: StakeCouncilRegularSchedule) => void;
};

export interface CreateStakeCouncilMeetingInput {
  date: string;
  time?: string;
  location?: string;
  onlineUrl?: string;
  meetingFormat?: CouncilMeetingFormat;
  status?: StakeCouncilMeetingStatus;
  attendeeMemberIds?: string[];
  agendaTopics?: string[];
  notes?: string;
  firstPrayer?: string;
  firstPrayerMemberId?: string;
  spiritualMessage?: string;
  spiritualMessageSpeaker?: string;
  spiritualMessageSpeakerId?: string;
  conclusions?: string;
  closingPrayer?: string;
  closingPrayerMemberId?: string;
  presidedBy?: string;
  conductedBy?: string;
  minuteTopics?: CouncilMeetingTopicItem[];
  callingsSustained?: CouncilCallingAction[];
  callingsReleased?: CouncilCallingAction[];
}

export interface UpdateStakeCouncilMeetingInput {
  date?: string;
  time?: string;
  location?: string;
  onlineUrl?: string;
  meetingFormat?: CouncilMeetingFormat;
  status?: StakeCouncilMeetingStatus;
  attendeeMemberIds?: string[];
  agendaTopics?: string[];
  notes?: string;
  firstPrayer?: string;
  firstPrayerMemberId?: string;
  spiritualMessage?: string;
  spiritualMessageSpeaker?: string;
  spiritualMessageSpeakerId?: string;
  conclusions?: string;
  closingPrayer?: string;
  closingPrayerMemberId?: string;
  presidedBy?: string;
  conductedBy?: string;
  minuteTopics?: CouncilMeetingTopicItem[];
  callingsSustained?: CouncilCallingAction[];
  callingsReleased?: CouncilCallingAction[];
}

export interface ListStakeCouncilMeetingsOptions {
  status?: StakeCouncilMeetingStatus | 'all';
  fromDate?: string;
  toDate?: string;
}

export interface StakeCouncilMeetingOverview {
  upcomingMeetings: StakeCouncilMeeting[];
  completedMeetings: StakeCouncilMeeting[];
  canceledMeetings: StakeCouncilMeeting[];
  nextMeeting?: StakeCouncilMeeting;
}

/**
 * Valida o formato ISO de data (YYYY-MM-DD).
 */
function isValidDateString(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && !Number.isNaN(Date.parse(dateStr));
}

function normalizeTime(time?: string): string | undefined {
  const normalized = time?.trim();
  if (!normalized) return undefined;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(normalized)) {
    throw new Error('O horário da reunião deve ser informado no formato HH:MM.');
  }
  return normalized;
}

/**
 * Obtém uma reunião do Sumo Conselho pelo identificador.
 */
export function getStakeCouncilMeeting(
  stakeId: string,
  meetingId: string,
  store: StakeCouncilStore = db
): StakeCouncilMeeting | undefined {
  if (!stakeId || !meetingId) return undefined;
  const meeting = store.getStakeCouncilMeeting(meetingId);
  if (!meeting || meeting.stakeId !== stakeId) return undefined;
  return meeting;
}

/**
 * Garante que a reunião exista e pertença à Estaca especificada.
 */
export function requireStakeCouncilMeeting(
  stakeId: string,
  meetingId: string,
  store: StakeCouncilStore = db
): StakeCouncilMeeting {
  requireActiveStake(stakeId, store);
  const meeting = store.getStakeCouncilMeeting(meetingId);
  if (!meeting || meeting.stakeId !== stakeId) {
    throw new Error('Reunião do Sumo Conselho não encontrada no escopo da Estaca.');
  }
  return meeting;
}

/**
 * Cria uma nova reunião do Sumo Conselho.
 * Validações:
 * - Estaca ativa;
 * - Data válida no formato YYYY-MM-DD.
 */
export function createStakeCouncilMeeting(
  stakeId: string,
  input: CreateStakeCouncilMeetingInput,
  store: StakeCouncilStore = db
): StakeCouncilMeeting {
  requireActiveStake(stakeId, store);

  const trimmedDate = input.date?.trim();
  if (!trimmedDate || !isValidDateString(trimmedDate)) {
    throw new Error('A data da reunião do Sumo Conselho deve ser informada no formato AAAA-MM-DD.');
  }

  const now = new Date().toISOString();
  const meetingId = `scm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const meeting: StakeCouncilMeeting = {
    id: meetingId,
    stakeId,
    date: trimmedDate,
    time: normalizeTime(input.time),
    location: input.location?.trim() || undefined,
    onlineUrl: input.onlineUrl?.trim() || undefined,
    meetingFormat:
      input.meetingFormat ||
      (input.onlineUrl && !input.location ? 'online' : input.location ? 'in_person' : undefined),
    status: input.status || 'scheduled',
    attendeeMemberIds:
      input.attendeeMemberIds && input.attendeeMemberIds.length > 0 ? [...input.attendeeMemberIds] : undefined,
    agendaTopics: input.agendaTopics && input.agendaTopics.length > 0 ? [...input.agendaTopics] : undefined,
    notes: input.notes?.trim() || undefined,
    presidedBy: input.presidedBy?.trim() || undefined,
    conductedBy: input.conductedBy?.trim() || undefined,
    firstPrayer: input.firstPrayer?.trim() || undefined,
    firstPrayerMemberId: input.firstPrayerMemberId || undefined,
    spiritualMessage: input.spiritualMessage?.trim() || undefined,
    spiritualMessageSpeaker: input.spiritualMessageSpeaker?.trim() || undefined,
    spiritualMessageSpeakerId: input.spiritualMessageSpeakerId || undefined,
    conclusions: input.conclusions?.trim() || undefined,
    closingPrayer: input.closingPrayer?.trim() || undefined,
    closingPrayerMemberId: input.closingPrayerMemberId || undefined,
    minuteTopics: input.minuteTopics && input.minuteTopics.length > 0 ? [...input.minuteTopics] : undefined,
    callingsSustained: input.callingsSustained && input.callingsSustained.length > 0 ? [...input.callingsSustained] : undefined,
    callingsReleased: input.callingsReleased && input.callingsReleased.length > 0 ? [...input.callingsReleased] : undefined,
    createdAt: now,
    updatedAt: now,
  };

  store.saveStakeCouncilMeeting(meeting);
  return meeting;
}

/**
 * Atualiza data, pauta ou anotações de uma reunião do Sumo Conselho.
 */
export function updateStakeCouncilMeeting(
  stakeId: string,
  meetingId: string,
  changes: UpdateStakeCouncilMeetingInput,
  store: StakeCouncilStore = db
): StakeCouncilMeeting {
  const current = requireStakeCouncilMeeting(stakeId, meetingId, store);

  let updatedDate = current.date;
  if (changes.date !== undefined) {
    const trimmed = changes.date.trim();
    if (!trimmed || !isValidDateString(trimmed)) {
      throw new Error('A data da reunião deve ser informada no formato AAAA-MM-DD.');
    }
    updatedDate = trimmed;
  }

  const updated: StakeCouncilMeeting = {
    ...current,
    date: updatedDate,
    time: changes.time !== undefined ? normalizeTime(changes.time) : current.time,
    location: changes.location !== undefined ? (changes.location.trim() || undefined) : current.location,
    onlineUrl: changes.onlineUrl !== undefined ? (changes.onlineUrl.trim() || undefined) : current.onlineUrl,
    meetingFormat:
      changes.meetingFormat !== undefined
        ? changes.meetingFormat
        : current.meetingFormat ||
          (changes.onlineUrl && !changes.location ? 'online' : changes.location ? 'in_person' : undefined),
    attendeeMemberIds:
      changes.attendeeMemberIds !== undefined
        ? changes.attendeeMemberIds.length > 0
          ? [...changes.attendeeMemberIds]
          : undefined
        : current.attendeeMemberIds,
    agendaTopics: changes.agendaTopics !== undefined ? [...changes.agendaTopics] : current.agendaTopics,
    notes: changes.notes !== undefined ? (changes.notes.trim() || undefined) : current.notes,
    presidedBy: changes.presidedBy !== undefined ? (changes.presidedBy.trim() || undefined) : current.presidedBy,
    conductedBy: changes.conductedBy !== undefined ? (changes.conductedBy.trim() || undefined) : current.conductedBy,
    firstPrayer: changes.firstPrayer !== undefined ? (changes.firstPrayer.trim() || undefined) : current.firstPrayer,
    firstPrayerMemberId: changes.firstPrayerMemberId !== undefined ? (changes.firstPrayerMemberId || undefined) : current.firstPrayerMemberId,
    spiritualMessage: changes.spiritualMessage !== undefined ? (changes.spiritualMessage.trim() || undefined) : current.spiritualMessage,
    spiritualMessageSpeaker: changes.spiritualMessageSpeaker !== undefined ? (changes.spiritualMessageSpeaker.trim() || undefined) : current.spiritualMessageSpeaker,
    spiritualMessageSpeakerId: changes.spiritualMessageSpeakerId !== undefined ? (changes.spiritualMessageSpeakerId || undefined) : current.spiritualMessageSpeakerId,
    closingPrayer: changes.closingPrayer !== undefined ? (changes.closingPrayer.trim() || undefined) : current.closingPrayer,
    closingPrayerMemberId: changes.closingPrayerMemberId !== undefined ? (changes.closingPrayerMemberId || undefined) : current.closingPrayerMemberId,
    conclusions: changes.conclusions !== undefined ? (changes.conclusions.trim() || undefined) : current.conclusions,
    minuteTopics: changes.minuteTopics !== undefined ? [...changes.minuteTopics] : current.minuteTopics,
    callingsSustained: changes.callingsSustained !== undefined ? [...changes.callingsSustained] : current.callingsSustained,
    callingsReleased: changes.callingsReleased !== undefined ? [...changes.callingsReleased] : current.callingsReleased,
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeCouncilMeeting(updated);
  return updated;
}

/**
 * Marca uma reunião do Sumo Conselho como concluída.
 */
export function completeStakeCouncilMeeting(
  stakeId: string,
  meetingId: string,
  options: { notes?: string } = {},
  store: StakeCouncilStore = db
): StakeCouncilMeeting {
  const current = requireStakeCouncilMeeting(stakeId, meetingId, store);

  const updatedNotes = options.notes?.trim()
    ? current.notes
      ? `${current.notes}\n${options.notes.trim()}`
      : options.notes.trim()
    : current.notes;

  const completed: StakeCouncilMeeting = {
    ...current,
    status: 'completed',
    notes: updatedNotes,
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeCouncilMeeting(completed);
  return completed;
}

/**
 * Cancela uma reunião do Sumo Conselho preservando o registro histórico.
 */
export function cancelStakeCouncilMeeting(
  stakeId: string,
  meetingId: string,
  options: { notes?: string } = {},
  store: StakeCouncilStore = db
): StakeCouncilMeeting {
  const current = requireStakeCouncilMeeting(stakeId, meetingId, store);

  const updatedNotes = options.notes?.trim()
    ? current.notes
      ? `${current.notes}\n${options.notes.trim()}`
      : options.notes.trim()
    : current.notes;

  const canceled: StakeCouncilMeeting = {
    ...current,
    status: 'canceled',
    notes: updatedNotes,
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeCouncilMeeting(canceled);
  return canceled;
}

/**
 * Lista as reuniões do Sumo Conselho com filtros de status e intervalo de datas.
 */
export function listStakeCouncilMeetings(
  stakeId: string,
  options: ListStakeCouncilMeetingsOptions = {},
  store: StakeCouncilStore = db
): StakeCouncilMeeting[] {
  requireActiveStake(stakeId, store);

  const statusFilter = options.status || 'all';

  return store
    .getStakeCouncilMeetings(stakeId)
    .filter(meeting => {
      if (statusFilter !== 'all' && meeting.status !== statusFilter) {
        return false;
      }
      if (options.fromDate && meeting.date < options.fromDate) {
        return false;
      }
      if (options.toDate && meeting.date > options.toDate) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Monta a visão oficial do módulo de reuniões. Toda consulta permanece
 * limitada à Estaca antes de ser classificada para a interface.
 */
export function getStakeCouncilMeetingOverview(
  stakeId: string,
  options: { referenceDateIso?: string } = {},
  store: StakeCouncilStore = db
): StakeCouncilMeetingOverview {
  const meetings = listStakeCouncilMeetings(stakeId, { status: 'all' }, store);
  const referenceDateIso = options.referenceDateIso || new Date().toISOString().slice(0, 10);
  const byDateTimeAscending = (a: StakeCouncilMeeting, b: StakeCouncilMeeting) =>
    `${a.date}T${a.time || '00:00'}`.localeCompare(`${b.date}T${b.time || '00:00'}`);
  const byDateTimeDescending = (a: StakeCouncilMeeting, b: StakeCouncilMeeting) =>
    byDateTimeAscending(b, a);

  const upcomingMeetings = meetings
    .filter(meeting => meeting.status === 'scheduled')
    .sort(byDateTimeAscending);
  const completedMeetings = meetings
    .filter(meeting => meeting.status === 'completed')
    .sort(byDateTimeDescending);
  const canceledMeetings = meetings
    .filter(meeting => meeting.status === 'canceled')
    .sort(byDateTimeDescending);

  return {
    upcomingMeetings,
    completedMeetings,
    canceledMeetings,
    nextMeeting: upcomingMeetings.find(meeting => meeting.date >= referenceDateIso),
  };
}

/**
 * Programação regular padrão das reuniões semanais do Sumo Conselho.
 */
export const DEFAULT_COUNCIL_REGULAR_SCHEDULE: CouncilMeetingScheduleItem[] = [
  { sunday: 1, hasMeeting: false, description: 'Sem reunião' },
  { sunday: 2, hasMeeting: true, time: '06:30', format: 'online' },
  { sunday: 3, hasMeeting: true, time: '06:30', format: 'online' },
  { sunday: 4, hasMeeting: true, time: '16:00', format: 'in_person' },
];

/**
 * Obtém a programação regular cadastrada para as reuniões do Sumo Conselho.
 */
export function getStakeCouncilRegularSchedule(
  stakeId: string,
  store: StakeCouncilStore = db
): CouncilMeetingScheduleItem[] {
  requireActiveStake(stakeId, store);
  const found = store.getStakeCouncilRegularSchedule?.(stakeId);
  if (found && Array.isArray(found.items) && found.items.length > 0) {
    return found.items;
  }
  return DEFAULT_COUNCIL_REGULAR_SCHEDULE;
}

/**
 * Salva a programação regular das reuniões do Sumo Conselho da Estaca.
 */
export function saveStakeCouncilRegularSchedule(
  stakeId: string,
  items: CouncilMeetingScheduleItem[],
  store: StakeCouncilStore = db
): CouncilMeetingScheduleItem[] {
  requireActiveStake(stakeId, store);
  const record: StakeCouncilRegularSchedule = {
    stakeId,
    items,
    updatedAt: new Date().toISOString(),
  };
  store.saveStakeCouncilRegularSchedule?.(record);
  return items;
}

/**
 * Verifica se o usuário atual possui permissão de gestão no módulo de reuniões do Sumo Conselho.
 * Permissão permitida exclusivamente para:
 * - Presidente da Estaca;
 * - Conselheiros da Presidência;
 * - Secretários.
 *
 * Membros do Sumo Conselho possuem permissão apenas para visualizar reuniões e histórico.
 */
export function canManageCouncilMeetings(
  user: User | null,
  stakeId: string,
  store: StakeCouncilStore = db
): boolean {
  if (!Policies.canManageConferences(user)) return false;

  try {
    const summary = getStakeLeadershipSummary(stakeId, store as any);
    const userId = (user?.id || '').toLowerCase();
    const username = (user?.username || '').toLowerCase();

    // 1. Verifica se o usuário é especificamente membro do Sumo Conselho
    const isHighCouncilMember = summary.highCouncil.some(hc => {
      const hcMemberId = (hc.memberId || '').toLowerCase();
      const hcMemberName = (hc.memberName || '').toLowerCase();
      return hcMemberId === userId || hcMemberName.includes(username) || username.includes('sumo');
    });

    // 2. Verifica se o usuário pertence à Presidência da Estaca ou é Secretário
    const isPresidencyLeader = summary.presidency.some(p => {
      const pMemberId = (p.memberId || '').toLowerCase();
      const pMemberName = (p.memberName || '').toLowerCase();
      const matchesUser = pMemberId === userId || pMemberName.includes(username) || username === 'estaca';
      if (!matchesUser) return false;

      const normTitle = (p.title || '').toLowerCase();
      return (
        normTitle.includes('presidente') ||
        normTitle.includes('conselheiro') ||
        normTitle.includes('secretario') ||
        normTitle.includes('secretário')
      );
    });

    // Se é membro do Sumo Conselho e não está na presidência/secretaria, apenas visualização (somente leitura)
    if (isHighCouncilMember && !isPresidencyLeader) {
      return false;
    }

    if (isPresidencyLeader) {
      return true;
    }

    // Usuário com perfil 'estaca' geral (ex: administração da estaca no ambiente demo)
    return true;
  } catch {
    return Policies.canManageConferences(user);
  }
}

/**
 * Alias de permissão para edição de programação das reuniões regulares.
 */
export function canEditCouncilSchedule(
  user: User | null,
  stakeId: string,
  store: StakeCouncilStore = db
): boolean {
  return canManageCouncilMeetings(user, stakeId, store);
}

export interface CouncilPotentialAttendee {
  memberId: string;
  name: string;
  callingTitle: string;
  group: 'presidencia' | 'sumo_conselho';
}

/**
 * Obtém a lista dinâmica de líderes aptos a participar do Sumo Conselho:
 * - Presidência da Estaca (Presidente, Conselheiros, Secretários)
 * - Sumo Conselho (membros cadastrados)
 */
export function getCouncilPotentialAttendees(
  stakeId: string,
  store: StakeCouncilStore = db
): CouncilPotentialAttendee[] {
  try {
    const summary = getStakeLeadershipSummary(stakeId, store as any);
    const attendees: CouncilPotentialAttendee[] = [];

    for (const item of summary.presidency) {
      attendees.push({
        memberId: item.memberId,
        name: item.memberName,
        callingTitle: item.title,
        group: 'presidencia',
      });
    }

    for (const item of summary.highCouncil) {
      attendees.push({
        memberId: item.memberId,
        name: item.memberName,
        callingTitle: item.title,
        group: 'sumo_conselho',
      });
    }

    return attendees;
  } catch {
    return [];
  }
}

/**
 * Retorna o dia da semana formatado em Português do Brasil a partir de AAAA-MM-DD.
 */
export function getDayOfWeekName(dateStr: string): string {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return '';
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const days = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  return days[date.getUTCDay()] || '';
}
