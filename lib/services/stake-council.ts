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

export type { CouncilMeetingScheduleItem };
import { db } from '../storage';
import { requireActiveStake } from './stake-organizations';
import { getStakeLeadershipSummary } from './stake-leadership';
import { ensureDefaultLeaderAccounts } from './account-management';
import { canEditStakeModuleCard } from './account-permissions';

export type StakeCouncilStore = Pick<
  typeof db,
  'getStake' | 'getStakeCouncilMeetings' | 'getStakeCouncilMeeting' | 'saveStakeCouncilMeeting'
> & {
  deleteStakeCouncilMeeting?: (id: string) => void;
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
  releasesNote?: string;
  sustainingsNote?: string;
  simplifiedAffairs?: boolean;
  announcements?: string[];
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
  releasesNote?: string;
  sustainingsNote?: string;
  simplifiedAffairs?: boolean;
  announcements?: string[];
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
  pastScheduledMeetings?: StakeCouncilMeeting[];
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

function formatLocalDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function deriveAgendaTopics(
  explicitAgenda?: string[],
  minuteTopics?: CouncilMeetingTopicItem[]
): string[] | undefined {
  if (explicitAgenda !== undefined) {
    const cleaned = explicitAgenda.map((t) => t.trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : undefined;
  }
  if (minuteTopics !== undefined) {
    const derived = minuteTopics
      .map((t) => t.title?.trim())
      .filter((t): t is string => Boolean(t));
    return derived.length > 0 ? derived : undefined;
  }
  return undefined;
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
    agendaTopics: deriveAgendaTopics(input.agendaTopics, input.minuteTopics),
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
    releasesNote: input.releasesNote?.trim() || undefined,
    sustainingsNote: input.sustainingsNote?.trim() || undefined,
    simplifiedAffairs: input.simplifiedAffairs ?? false,
    announcements: input.announcements && input.announcements.length > 0 ? [...input.announcements] : undefined,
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
    agendaTopics:
      changes.agendaTopics !== undefined || changes.minuteTopics !== undefined
        ? deriveAgendaTopics(changes.agendaTopics, changes.minuteTopics)
        : current.agendaTopics,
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
    minuteTopics:
      changes.minuteTopics !== undefined
        ? changes.minuteTopics.length > 0
          ? [...changes.minuteTopics]
          : undefined
        : current.minuteTopics,
    callingsSustained:
      changes.callingsSustained !== undefined
        ? changes.callingsSustained.length > 0
          ? [...changes.callingsSustained]
          : undefined
        : current.callingsSustained,
    callingsReleased:
      changes.callingsReleased !== undefined
        ? changes.callingsReleased.length > 0
          ? [...changes.callingsReleased]
          : undefined
        : current.callingsReleased,
    releasesNote: changes.releasesNote !== undefined ? (changes.releasesNote.trim() || undefined) : current.releasesNote,
    sustainingsNote: changes.sustainingsNote !== undefined ? (changes.sustainingsNote.trim() || undefined) : current.sustainingsNote,
    simplifiedAffairs: changes.simplifiedAffairs !== undefined ? changes.simplifiedAffairs : current.simplifiedAffairs,
    announcements:
      changes.announcements !== undefined
        ? changes.announcements.length > 0
          ? [...changes.announcements]
          : undefined
        : current.announcements,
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
 * Exclui permanentemente uma reunião do Sumo Conselho.
 */
export function deleteStakeCouncilMeeting(
  stakeId: string,
  meetingId: string,
  store: StakeCouncilStore = db
): void {
  requireStakeCouncilMeeting(stakeId, meetingId, store);
  store.deleteStakeCouncilMeeting?.(meetingId);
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
  const now = options.referenceDateIso
    ? new Date(options.referenceDateIso.includes('T') ? options.referenceDateIso : `${options.referenceDateIso}T00:00:00`)
    : new Date();
  const todayIso = options.referenceDateIso ? options.referenceDateIso.slice(0, 10) : formatLocalDateIso(now);

  const byDateTimeAscending = (a: StakeCouncilMeeting, b: StakeCouncilMeeting) =>
    `${a.date}T${a.time || '00:00'}`.localeCompare(`${b.date}T${b.time || '00:00'}`);
  const byDateTimeDescending = (a: StakeCouncilMeeting, b: StakeCouncilMeeting) =>
    byDateTimeAscending(b, a);

  const isFuture = (m: StakeCouncilMeeting) => {
    if (m.date > todayIso) return true;
    if (m.date < todayIso) return false;
    // No mesmo dia, mantém a reunião ativa durante todo o dia (ou até +3h quando referência tem horário explícito)
    if (options.referenceDateIso && options.referenceDateIso.includes('T')) {
      const meetingTime = m.time || '06:30';
      const meetingDateTime = new Date(`${m.date}T${meetingTime}:00`);
      const toleranceMs = 3 * 60 * 60 * 1000;
      return !isNaN(meetingDateTime.getTime()) && meetingDateTime.getTime() + toleranceMs >= now.getTime();
    }
    return true;
  };

  const upcomingMeetings = meetings
    .filter(meeting => meeting.status === 'scheduled' && isFuture(meeting))
    .sort(byDateTimeAscending);
  const pastScheduledMeetings = meetings
    .filter(meeting => meeting.status === 'scheduled' && !isFuture(meeting))
    .sort(byDateTimeDescending);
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
    pastScheduledMeetings,
    nextMeeting: upcomingMeetings.length > 0 ? upcomingMeetings[0] : undefined,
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
  const current = store.getStakeCouncilRegularSchedule?.(stakeId);
  const record: StakeCouncilRegularSchedule = {
    stakeId,
    items,
    defaultOnlineUrl: current?.defaultOnlineUrl,
    updatedAt: new Date().toISOString(),
  };
  store.saveStakeCouncilRegularSchedule?.(record);
  return items;
}

/**
 * Obtém o link padrão de transmissão das reuniões do Sumo Conselho da Estaca.
 */
export function getDefaultCouncilMeetingUrl(
  stakeId: string,
  store: StakeCouncilStore = db
): string {
  if (!stakeId) return '';
  const schedule = store.getStakeCouncilRegularSchedule?.(stakeId);
  return schedule?.defaultOnlineUrl || '';
}

/**
 * Salva o link padrão de transmissão das reuniões do Sumo Conselho da Estaca.
 */
export function saveDefaultCouncilMeetingUrl(
  stakeId: string,
  url: string,
  store: StakeCouncilStore = db
): string {
  requireActiveStake(stakeId, store);
  const current = store.getStakeCouncilRegularSchedule?.(stakeId);
  const updated: StakeCouncilRegularSchedule = {
    stakeId,
    items: current?.items || DEFAULT_COUNCIL_REGULAR_SCHEDULE,
    defaultOnlineUrl: url.trim(),
    updatedAt: new Date().toISOString(),
  };
  store.saveStakeCouncilRegularSchedule?.(updated);
  return url.trim();
}

export interface SundayMeetingCalculation {
  isSunday: boolean;
  sundayIndex: number; // 1..5
  hasMeeting: boolean;
  time: string;
  format: CouncilMeetingFormat;
  location?: string;
  onlineUrl?: string;
  badgeLabel: string;
  message?: string;
}

/**
 * Calcula qual domingo do mês uma data representa (1º a 5º domingo).
 */
export function getSundayOfMonth(dateStr: string): { sundayIndex: number; isSunday: boolean } {
  if (!dateStr) return { sundayIndex: 0, isSunday: false };
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return { sundayIndex: 0, isSunday: false };

  const date = new Date(year, month - 1, day);
  const isSunday = date.getDay() === 0;
  if (!isSunday) return { sundayIndex: 0, isSunday: false };

  const sundayIndex = Math.ceil(day / 7);
  return { sundayIndex, isSunday: true };
}

/**
 * Calcula a sugestão automática de horário, formato e transmissão para reuniões do Sumo Conselho:
 * 1° Domingo = Sem reunião
 * 2° Domingo = 06:30 Online
 * 3° Domingo = 06:30 Online
 * 4° Domingo = 16:00 Presencial
 */
export function calculateSundayMeetingDefault(
  dateStr: string,
  defaultOnlineUrl?: string,
  regularSchedule?: CouncilMeetingScheduleItem[]
): SundayMeetingCalculation {
  const { sundayIndex, isSunday } = getSundayOfMonth(dateStr);

  if (!isSunday) {
    return {
      isSunday: false,
      sundayIndex: 0,
      hasMeeting: true,
      time: '06:30',
      format: 'online',
      onlineUrl: defaultOnlineUrl || '',
      badgeLabel: 'Dia de semana / Sábado',
    };
  }

  if (sundayIndex >= 1 && sundayIndex <= 4 && regularSchedule && regularSchedule.length > 0) {
    const customItem = regularSchedule.find((item) => item.sunday === sundayIndex);
    if (customItem) {
      const customTime = customItem.time || '06:30';
      const customFormat: CouncilMeetingFormat = customItem.format || 'online';
      if (!customItem.hasMeeting) {
        return {
          isSunday: true,
          sundayIndex,
          hasMeeting: false,
          time: customTime,
          format: customFormat,
          badgeLabel: `${sundayIndex}º Domingo`,
          message: `${sundayIndex}º Domingo = Sem reunião (programação regular)`,
        };
      }
      return {
        isSunday: true,
        sundayIndex,
        hasMeeting: true,
        time: customTime,
        format: customFormat,
        location: customFormat === 'in_person' ? 'Sede da Estaca' : undefined,
        onlineUrl: customFormat === 'online' ? defaultOnlineUrl || '' : undefined,
        badgeLabel: `${sundayIndex}º Domingo`,
        message: `${sundayIndex}º Domingo = ${customTime} ${customFormat === 'in_person' ? 'Presencial' : 'Online'}`,
      };
    }
  }

  if (sundayIndex === 1) {
    return {
      isSunday: true,
      sundayIndex: 1,
      hasMeeting: false,
      time: '06:30',
      format: 'online',
      badgeLabel: '1º Domingo',
      message: '1º Domingo = Sem reunião por padrão',
    };
  }

  if (sundayIndex === 2) {
    return {
      isSunday: true,
      sundayIndex: 2,
      hasMeeting: true,
      time: '06:30',
      format: 'online',
      onlineUrl: defaultOnlineUrl || '',
      badgeLabel: '2º Domingo',
      message: '2º Domingo = 06:30 Online',
    };
  }

  if (sundayIndex === 3) {
    return {
      isSunday: true,
      sundayIndex: 3,
      hasMeeting: true,
      time: '06:30',
      format: 'online',
      onlineUrl: defaultOnlineUrl || '',
      badgeLabel: '3º Domingo',
      message: '3º Domingo = 06:30 Online',
    };
  }

  if (sundayIndex === 4) {
    return {
      isSunday: true,
      sundayIndex: 4,
      hasMeeting: true,
      time: '16:00',
      format: 'in_person',
      location: 'Centro da Estaca',
      badgeLabel: '4º Domingo',
      message: '4º Domingo = 16:00 Presencial',
    };
  }

  return {
    isSunday: true,
    sundayIndex: 5,
    hasMeeting: false,
    time: '06:30',
    format: 'online',
    onlineUrl: defaultOnlineUrl || '',
    badgeLabel: '5º Domingo',
    message: '5º Domingo = Definição da Presidência',
  };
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

  if (store === db) {
    return canEditStakeModuleCard(user, 'conselho', 'reuniao_sumo', stakeId);
  }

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
  unitName?: string;
}

/**
 * Obtém a lista dinâmica de líderes aptos a participar do Sumo Conselho.
 * REGRA ESTRITA: Mostra APENAS chamados ocupados (ignora posições em aberto).
 * Consulta as contas oficiais da Gestão da Estaca e o catálogo de liderança da Estaca.
 */
export function getCouncilPotentialAttendees(
  stakeId: string,
  store: StakeCouncilStore = db
): CouncilPotentialAttendee[] {
  try {
    ensureDefaultLeaderAccounts();
    const attendees: CouncilPotentialAttendee[] = [];
    const seen = new Set<string>();

    // 1. Contas da Gestão (fonte prioritária)
    const allAccounts = db.getUserAccounts ? db.getUserAccounts() : [];
    const units = db.getUnits ? db.getUnits() : [];
    const unitMap = new Map<string, string>();
    for (const u of units) {
      unitMap.set(u.id, u.name);
    }

    const stakeAccounts = allAccounts.filter(
      (a) => a.accessArea === 'estaca' && (!a.stakeId || a.stakeId === stakeId) && a.status !== 'inactive'
    );

    for (const acc of stakeAccounts) {
      const name = acc.memberName?.trim();
      const title = acc.callingTitle?.trim() || '';
      if (!name || name.toLowerCase().includes('placeholder') || name.toLowerCase().includes('aberto')) {
        continue;
      }
      const memberId = acc.memberId || acc.id;
      const key = `${memberId}_${name.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const normTitle = title.toLowerCase();
      const isHighCouncilTitle = normTitle.includes('sumo');
      const isPresidency =
        !isHighCouncilTitle &&
        (normTitle.includes('presidente') ||
          normTitle.includes('conselheiro') ||
          normTitle.includes('secret'));

      attendees.push({
        memberId,
        name,
        callingTitle: title || (isPresidency ? 'Presidência da Estaca' : 'Sumo Conselho'),
        group: isPresidency ? 'presidencia' : 'sumo_conselho',
        unitName: acc.unitId ? unitMap.get(acc.unitId) : undefined,
      });
    }

    // 2. Chamados oficiais ocupados do resumo da Estaca
    const summary = getStakeLeadershipSummary(stakeId, store as any);
    for (const item of summary.presidency) {
      const name = item.memberName?.trim();
      if (!name || name.toLowerCase().includes('placeholder') || name.toLowerCase().includes('aberto')) continue;
      const memberId = item.memberId;
      const key = `${memberId}_${name.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      attendees.push({
        memberId,
        name,
        callingTitle: item.title,
        group: 'presidencia',
        unitName: item.unitName,
      });
    }

    for (const item of summary.highCouncil) {
      const name = item.memberName?.trim();
      if (!name || name.toLowerCase().includes('placeholder') || name.toLowerCase().includes('aberto')) continue;
      const memberId = item.memberId;
      const key = `${memberId}_${name.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      attendees.push({
        memberId,
        name,
        callingTitle: item.title,
        group: 'sumo_conselho',
        unitName: item.unitName,
      });
    }

    // Ordenação canônica: Presidência primeiro (por hierarquia), depois Sumo Conselho
    return attendees.sort((a, b) => {
      if (a.group === 'presidencia' && b.group !== 'presidencia') return -1;
      if (a.group !== 'presidencia' && b.group === 'presidencia') return 1;
      return a.callingTitle.localeCompare(b.callingTitle);
    });
  } catch {
    return [];
  }
}

function normalizeCallingLookup(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Resolve os chamados atuais ocupados por um membro (Estaca e Unidades) em ordem de descoberta,
 * permitindo preencher automaticamente o primeiro chamado na desobrigação e oferecer os demais como opção.
 */
export function getMemberCurrentCallingsForRelease(
  stakeId: string,
  params: {
    memberId?: string;
    personName?: string;
    unitId?: string;
    occupiedLeaders?: CouncilPotentialAttendee[];
  }
): string[] {
  const memberId = params.memberId?.trim() || '';
  const normName = normalizeCallingLookup(params.personName);
  if (!memberId && !normName) return [];

  const results: string[] = [];
  const seen = new Set<string>();

  const addTitle = (rawTitle?: string) => {
    const title = rawTitle?.trim();
    if (!title) return;
    const normTitle = normalizeCallingLookup(title);
    if (
      !normTitle ||
      normTitle === 'em aberto' ||
      normTitle === 'vago' ||
      normTitle === 'sem chamado'
    ) {
      return;
    }
    if (seen.has(normTitle)) return;
    seen.add(normTitle);
    results.push(title);
  };

  const matchesMember = (candMemberId?: string, candName?: string): boolean => {
    if (memberId && candMemberId && candMemberId === memberId) return true;
    if (normName && candName && normalizeCallingLookup(candName) === normName) return true;
    return false;
  };

  // 1. Chamados da Presidência / Sumo Conselho registrados na Liderança da Estaca
  try {
    const stakeLeadershipCallings = db.getStakeLeadershipCallings
      ? db.getStakeLeadershipCallings(stakeId)
      : [];
    for (const c of stakeLeadershipCallings) {
      if (matchesMember(c.memberId, c.memberName)) {
        addTitle(c.title);
      }
    }
  } catch {}

  // 2. Chamados gerais da Estaca ativos
  try {
    const stakeCallings = db.getStakeCallings ? db.getStakeCallings(stakeId) : [];
    for (const c of stakeCallings) {
      if (c.status === 'active' && matchesMember(c.memberId)) {
        addTitle(c.title);
      }
    }
  } catch {}

  // 3. Contas de usuários ativas da Gestão
  try {
    const accounts = db.getUserAccounts ? db.getUserAccounts() : [];
    for (const acc of accounts) {
      if (
        acc.status !== 'inactive' &&
        (!acc.stakeId || acc.stakeId === stakeId) &&
        matchesMember(acc.memberId, acc.memberName)
      ) {
        addTitle(acc.callingTitle);
      }
    }
  } catch {}

  // 4. Lista de líderes ocupados em memória no formulário
  if (params.occupiedLeaders && params.occupiedLeaders.length > 0) {
    for (const leader of params.occupiedLeaders) {
      if (matchesMember(leader.memberId, leader.name)) {
        addTitle(leader.callingTitle);
      }
    }
  }

  // 5. Chamados ocupados nas unidades (priorizando a unidade do membro)
  try {
    const resolvedUnitId =
      params.unitId || (memberId && db.getMember ? db.getMember(memberId)?.unitId : undefined);
    const activeUnits = (
      db.getUnitsByStake
        ? db.getUnitsByStake(stakeId)
        : db.getUnits
        ? db.getUnits()
        : []
    ).filter((u) => u.active !== false);

    const orderedUnitIds: string[] = [];
    if (resolvedUnitId) orderedUnitIds.push(resolvedUnitId);
    for (const u of activeUnits) {
      if (!orderedUnitIds.includes(u.id)) orderedUnitIds.push(u.id);
    }

    for (const uId of orderedUnitIds) {
      if (!db.getMemberCallings) break;
      const unitCallings = db.getMemberCallings(uId, memberId, params.personName);
      for (const c of unitCallings) {
        addTitle(c.title);
      }
    }
  } catch {}

  return results;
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

export interface AnnouncementFormattedUnits {
  prefix: string;
  body: string;
  full: string;
}

/**
 * Junta uma lista de itens com vírgulas e "e" no último elemento.
 * Ex: ['Ala Barreiro', 'Ala Riacho'] => 'Ala Barreiro e Ala Riacho'
 */
export function formatListWithAnd(items: string[]): string {
  if (!items || items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} e ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

/**
 * Formata o texto de anúncio de desobrigações e apoios de forma inteligente:
 * - Se todas as unidades estiverem selecionadas: "Anunciar em: todas as alas"
 * - Se a maioria estiver selecionada: "Anunciar em: todas as alas, exceto Ala X e Ala Y"
 * - Se a minoria/metade estiver selecionada: "Anunciar somente em: Ala X e Ala Y"
 */
export function formatAnnouncementUnits(
  targetUnitNames: string[] | undefined | null,
  allUnits: Array<{ name: string; active?: boolean } | string> = []
): AnnouncementFormattedUnits | null {
  if (!targetUnitNames || targetUnitNames.length === 0) {
    return null;
  }

  // Sanitizar mantendo a ordem original e sem duplicatas
  const selectedNames: string[] = [];
  const selectedLowerSet = new Set<string>();
  for (const name of targetUnitNames) {
    const trimmed = (name || '').trim();
    if (trimmed && !selectedLowerSet.has(trimmed.toLowerCase())) {
      selectedNames.push(trimmed);
      selectedLowerSet.add(trimmed.toLowerCase());
    }
  }

  if (selectedNames.length === 0) {
    return null;
  }

  // Filtrar apenas unidades ativas
  const cleanAllUnits = allUnits.filter((u) => {
    if (typeof u === 'object' && u !== null && 'active' in u && u.active === false) {
      return false;
    }
    return true;
  });

  const allNames: string[] = [];
  const allLowerSet = new Set<string>();
  for (const u of cleanAllUnits) {
    const rawName = typeof u === 'string' ? u : u.name;
    const trimmed = (rawName || '').trim();
    if (trimmed && !allLowerSet.has(trimmed.toLowerCase())) {
      allNames.push(trimmed);
      allLowerSet.add(trimmed.toLowerCase());
    }
  }

  // Fallback se allUnits não foi fornecido
  if (allNames.length === 0) {
    const body = formatListWithAnd(selectedNames);
    const prefix = 'Anunciar somente em: ';
    return {
      prefix,
      body,
      full: `${prefix}${body}`,
    };
  }

  const unselectedNames = allNames.filter(
    (name) => !selectedLowerSet.has(name.toLowerCase())
  );

  // Caso 1: Todas as unidades da estaca selecionadas
  if (unselectedNames.length === 0) {
    const prefix = 'Anunciar em: ';
    const body = 'todas as alas';
    return {
      prefix,
      body,
      full: `${prefix}${body}`,
    };
  }

  // Caso 2: Mais da metade selecionada -> mencionar exceções
  if (unselectedNames.length < selectedNames.length) {
    const prefix = 'Anunciar em: ';
    const body = `todas as alas, exceto ${formatListWithAnd(unselectedNames)}`;
    return {
      prefix,
      body,
      full: `${prefix}${body}`,
    };
  }

  // Caso 3: Metade ou menos selecionada -> mencionar somente as selecionadas
  const matchedSelected = allNames.filter((name) => selectedLowerSet.has(name.toLowerCase()));
  const displaySelected = matchedSelected.length > 0 ? matchedSelected : selectedNames;
  const prefix = 'Anunciar somente em: ';
  const body = formatListWithAnd(displaySelected);
  return {
    prefix,
    body,
    full: `${prefix}${body}`,
  };
}

