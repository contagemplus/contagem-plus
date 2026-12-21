import type { User } from '@/lib/types';
import { db } from '@/lib/storage';
import { formatLocalDate } from '@/lib/utils/local-date';
import { calculateAgeAtDate, formatAge, parseMemberBirthData } from '@/lib/utils';
import { getStoredStakeUser, getUserAccessSwitchInfo } from './access-switching';
import { CONTAGEM_STAKE_ID } from './stakes';
import {
  getUnitNotificationPreferences,
  normalizeNotificationTime,
  type UnitNotificationPreferences,
} from './unit-notification-preferences';

export type UnitNotificationDeliveryResolution = {
  deliverInAppToast: boolean;
  deliverBrowserNotification: boolean;
};

export interface SundayConferenceException {
  type: 'stake_conference' | 'general_conference';
  reason: 'Conferência da Estaca' | 'Conferência Geral';
  title: string;
}

export type SacramentReminderPhase = 'before_meeting' | 'after_meeting_start';

export interface EvaluatedUnitSacramentReminder {
  phase: SacramentReminderPhase;
  shouldNotify: boolean;
  unitId: string;
  unitName: string;
  dateIso: string;
  meetingTime: string;
  triggerTime: string;
  offsetMinutes: number;
  title: string;
  message: string;
  storageKey: string;
  suppressedReason?:
    | 'blocked_stake_leader'
    | 'not_sunday'
    | 'disabled'
    | 'stake_conference'
    | 'general_conference'
    | 'already_recorded'
    | 'invalid_meeting_time'
    | 'before_window'
    | 'past_before_window';
}

export interface CallListBirthdayMember {
  memberId: string;
  fullName: string;
  age: number | null;
  ageLabel: string | null;
  displayText: string;
}

export interface EvaluatedUnitDailyBirthdayNotification {
  shouldNotify: boolean;
  unitId: string;
  unitName: string;
  dateIso: string;
  triggerTime: string;
  birthdays: CallListBirthdayMember[];
  title: string;
  message: string;
  storageKey: string;
  suppressedReason?:
    | 'blocked_stake_leader'
    | 'disabled'
    | 'before_time'
    | 'no_birthdays';
}

export const UNIT_NOTIFIED_STORAGE_PREFIX = 'contagem_unit_notified_v1:';

export function parseTimeToMinutes(value: string | undefined | null): number | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = Math.min(23 * 60 + 59, Math.max(0, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseIsoToLocalDate(dateIso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Garante isolamento estrito:
 * Líderes com acesso na base da Estaca NUNCA recebem notificações da base da unidade,
 * mesmo quando acessam uma unidade através do login da Estaca.
 */
export function canReceiveUnitNotifications(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.role !== 'unidade' || !user.unitId) return false;

  // Líder da Estaca visitando unidade via troca de escopo
  if (getStoredStakeUser()) return false;

  const accessInfo = getUserAccessSwitchInfo(user);
  if (accessInfo.isVisitingUnit || accessInfo.isPresidency || accessInfo.isHighCouncil) {
    return false;
  }

  const accountByUsername = db.getUserAccountByUsername(user.username);
  if (accountByUsername && accountByUsername.status !== 'inactive' && accountByUsername.accessArea === 'estaca') {
    return false;
  }

  // Caso o usuário logado tenha outra conta ativa vinculada ao mesmo membro na área da Estaca
  if (accountByUsername?.memberId) {
    const accounts = db.getUserAccounts();
    const hasStakeAccessAccount = accounts.some(
      (acc) =>
        acc.status !== 'inactive' &&
        acc.memberId === accountByUsername.memberId &&
        acc.accessArea === 'estaca'
    );
    if (hasStakeAccessAccount) {
      return false;
    }
  }

  return true;
}

export function resolveUnitNotificationDelivery(
  prefs: UnitNotificationPreferences
): UnitNotificationDeliveryResolution {
  if (!prefs.enabled) {
    return { deliverInAppToast: false, deliverBrowserNotification: false };
  }
  return {
    deliverInAppToast: Boolean(prefs.channels.inAppToast),
    deliverBrowserNotification: Boolean(prefs.channels.browserNotification),
  };
}

/**
 * Verifica na base da Estaca se determinado domingo é Conferência da Estaca ou Conferência Geral.
 */
export function getSundayConferenceException(
  stakeId: string,
  dateIso: string
): SundayConferenceException | null {
  const localDate = parseIsoToLocalDate(dateIso);
  if (!localDate || localDate.getDay() !== 0) return null;

  const targetStakeId = stakeId || CONTAGEM_STAKE_ID;

  // 1. Sessões explícitas de Conferência da Estaca cadastradas na base da Estaca
  const conferences = db.getStakeConferences(targetStakeId);
  for (const conference of conferences) {
    if (conference.status === 'canceled') continue;
    const sessions = db.getStakeConferenceSessions(conference.id);
    if (sessions.some((session) => session.date === dateIso)) {
      return {
        type: 'stake_conference',
        reason: 'Conferência da Estaca',
        title: conference.title || 'Conferência da Estaca',
      };
    }
  }

  // 2. Programação de discursos / calendário da Estaca: apenas Conferência Geral no 1º domingo (4º domingo indica mês sem discursantes da Estaca, não cancela sacramental)
  const month = localDate.getMonth() + 1;
  const day = localDate.getDate();
  const isFirstSundayOfMonth = day >= 1 && day <= 7;
  if (isFirstSundayOfMonth) {
    const speakingPrograms = db.getStakeSpeakingPrograms(targetStakeId);
    const matchingProgram = speakingPrograms.find(
      (program) =>
        program.date === dateIso && program.specialType === 'general_conference'
    );
    if (matchingProgram) {
      return {
        type: 'general_conference',
        reason: 'Conferência Geral',
        title: matchingProgram.specialDescription || 'Conferência Geral da Igreja',
      };
    }
  }

  // 3. Regra canônica da Conferência Geral (1º domingo de abril e de outubro)
  if ((month === 4 || month === 10) && isFirstSundayOfMonth) {
    return {
      type: 'general_conference',
      reason: 'Conferência Geral',
      title: 'Conferência Geral da Igreja',
    };
  }

  return null;
}

export function hasUnitSacramentAttendanceRecorded(unitId: string, dateIso: string): boolean {
  const session = db.getSessionByDate(unitId, dateIso);
  if (!session) return false;

  if (
    session.status === 'completed' ||
    session.status === 'no_meeting' ||
    session.noSacrament === true
  ) {
    return true;
  }

  if (
    (session.numericCount ?? 0) > 0 ||
    (session.visitorsCount ?? 0) > 0 ||
    (session.onlineCount ?? 0) > 0
  ) {
    return true;
  }

  const records = db.getRecordsForSession(session.id);
  return records.some((record) => record.present);
}

export function getUnitNotificationStorageKey(
  unitId: string,
  userIdentifier: string,
  dateIso: string,
  kind: SacramentReminderPhase | 'daily_birthdays',
  signature?: string
): string {
  const suffix = signature ? `:${signature}` : '';
  return `${UNIT_NOTIFIED_STORAGE_PREFIX}${unitId}:${userIdentifier}:${dateIso}:${kind}${suffix}`;
}

export function evaluateUnitSacramentAttendanceReminders(params: {
  unitId: string;
  user: User | null | undefined;
  now?: Date;
  preferences?: UnitNotificationPreferences;
}): EvaluatedUnitSacramentReminder[] {
  const now = params.now ?? new Date();
  const dateIso = formatLocalDate(now);
  const unit = db.getUnit(params.unitId);
  const unitName = unit?.name || 'Unidade';
  const profile = db.getUnitProfile(params.unitId);
  const meetingTime = normalizeNotificationTime(profile?.sacramentMeeting?.time, '09:00');
  const prefs = params.preferences ?? getUnitNotificationPreferences(params.unitId);
  const userIdentifier = params.user?.id || params.user?.username || params.unitId;

  const buildResult = (
    phase: SacramentReminderPhase,
    offsetMinutes: number,
    triggerTime: string,
    overrides: Partial<EvaluatedUnitSacramentReminder>
  ): EvaluatedUnitSacramentReminder => ({
    phase,
    shouldNotify: false,
    unitId: params.unitId,
    unitName,
    dateIso,
    meetingTime,
    triggerTime,
    offsetMinutes,
    title: '',
    message: '',
    storageKey: getUnitNotificationStorageKey(
      params.unitId,
      userIdentifier,
      dateIso,
      phase,
      `${meetingTime}:${offsetMinutes}`
    ),
    ...overrides,
  });

  const beforeOffset = prefs.sacramentAttendance.minutesBeforeMeeting;
  const afterOffset = prefs.sacramentAttendance.minutesAfterMeetingStart;

  if (!canReceiveUnitNotifications(params.user)) {
    return [
      buildResult('before_meeting', beforeOffset, meetingTime, { suppressedReason: 'blocked_stake_leader' }),
      buildResult('after_meeting_start', afterOffset, meetingTime, { suppressedReason: 'blocked_stake_leader' }),
    ];
  }

  if (now.getDay() !== 0) {
    return [
      buildResult('before_meeting', beforeOffset, meetingTime, { suppressedReason: 'not_sunday' }),
      buildResult('after_meeting_start', afterOffset, meetingTime, { suppressedReason: 'not_sunday' }),
    ];
  }

  const stakeId = unit?.stakeId || params.user?.stakeId || CONTAGEM_STAKE_ID;
  const conferenceException = getSundayConferenceException(stakeId, dateIso);
  if (conferenceException) {
    const suppressedReason =
      conferenceException.type === 'general_conference' ? 'general_conference' : 'stake_conference';
    return [
      buildResult('before_meeting', beforeOffset, meetingTime, { suppressedReason }),
      buildResult('after_meeting_start', afterOffset, meetingTime, { suppressedReason }),
    ];
  }

  if (hasUnitSacramentAttendanceRecorded(params.unitId, dateIso)) {
    return [
      buildResult('before_meeting', beforeOffset, meetingTime, { suppressedReason: 'already_recorded' }),
      buildResult('after_meeting_start', afterOffset, meetingTime, { suppressedReason: 'already_recorded' }),
    ];
  }

  const meetingMinutes = parseTimeToMinutes(profile?.sacramentMeeting?.time);
  if (meetingMinutes === null) {
    return [
      buildResult('before_meeting', beforeOffset, '', { suppressedReason: 'invalid_meeting_time' }),
      buildResult('after_meeting_start', afterOffset, '', { suppressedReason: 'invalid_meeting_time' }),
    ];
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const beforeTriggerMinutes = Math.max(0, meetingMinutes - beforeOffset);
  const afterTriggerMinutes = Math.min(23 * 60 + 59, meetingMinutes + afterOffset);
  const beforeTriggerTime = formatMinutesToHHMM(beforeTriggerMinutes);
  const afterTriggerTime = formatMinutesToHHMM(afterTriggerMinutes);

  const results: EvaluatedUnitSacramentReminder[] = [];

  // 1. Lembrete antes da Reunião Sacramental
  if (!prefs.enabled || !prefs.sacramentAttendance.beforeMeetingEnabled) {
    results.push(
      buildResult('before_meeting', beforeOffset, beforeTriggerTime, {
        suppressedReason: 'disabled',
      })
    );
  } else if (nowMinutes < beforeTriggerMinutes) {
    results.push(
      buildResult('before_meeting', beforeOffset, beforeTriggerTime, {
        suppressedReason: 'before_window',
      })
    );
  } else if (nowMinutes >= meetingMinutes) {
    results.push(
      buildResult('before_meeting', beforeOffset, beforeTriggerTime, {
        suppressedReason: 'past_before_window',
      })
    );
  } else {
    results.push(
      buildResult('before_meeting', beforeOffset, beforeTriggerTime, {
        shouldNotify: true,
        title: `Lembrete de frequência — ${unitName}`,
        message: `Faltam cerca de ${beforeOffset} min para a Reunião Sacramental (${meetingTime}). Lembre-se de registrar a frequência da unidade.`,
      })
    );
  }

  // 2. Lembrete após o início da Reunião Sacramental
  if (!prefs.enabled || !prefs.sacramentAttendance.afterMeetingStartEnabled) {
    results.push(
      buildResult('after_meeting_start', afterOffset, afterTriggerTime, {
        suppressedReason: 'disabled',
      })
    );
  } else if (nowMinutes < afterTriggerMinutes) {
    results.push(
      buildResult('after_meeting_start', afterOffset, afterTriggerTime, {
        suppressedReason: 'before_window',
      })
    );
  } else {
    results.push(
      buildResult('after_meeting_start', afterOffset, afterTriggerTime, {
        shouldNotify: true,
        title: `Frequência pendente — ${unitName}`,
        message: `A Reunião Sacramental (${meetingTime}) já começou há mais de ${afterOffset} min. Não se esqueça de registrar a frequência da unidade.`,
      })
    );
  }

  return results;
}

export function getTodayCallListBirthdays(
  unitId: string,
  dateIso: string
): CallListBirthdayMember[] {
  const localDate = parseIsoToLocalDate(dateIso);
  if (!localDate) return [];

  const targetMonth = localDate.getMonth() + 1;
  const targetDay = localDate.getDate();

  const members = db.getMembers(unitId);
  const matches: CallListBirthdayMember[] = [];

  for (const member of members) {
    // Somente membros selecionados para a lista de chamada
    if (member.participatesInAttendance !== true) continue;

    const birth = parseMemberBirthData(member);
    if (birth.month !== targetMonth || birth.day !== targetDay) {
      continue;
    }

    const age =
      birth.year !== null ? calculateAgeAtDate(member, localDate) : null;
    const ageLabel = age !== null ? formatAge(age) : null;
    const displayText = ageLabel ? `${member.fullName} (${ageLabel})` : member.fullName;

    matches.push({
      memberId: member.id,
      fullName: member.fullName,
      age,
      ageLabel,
      displayText,
    });
  }

  matches.sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
  return matches;
}

export function evaluateUnitDailyBirthdayNotification(params: {
  unitId: string;
  user: User | null | undefined;
  now?: Date;
  preferences?: UnitNotificationPreferences;
}): EvaluatedUnitDailyBirthdayNotification {
  const now = params.now ?? new Date();
  const dateIso = formatLocalDate(now);
  const unit = db.getUnit(params.unitId);
  const unitName = unit?.name || 'Unidade';
  const prefs = params.preferences ?? getUnitNotificationPreferences(params.unitId);
  const triggerTime = normalizeNotificationTime(prefs.dailyBirthdays.time, '08:00');
  const userIdentifier = params.user?.id || params.user?.username || params.unitId;
  const birthdays = getTodayCallListBirthdays(params.unitId, dateIso);

  const base: EvaluatedUnitDailyBirthdayNotification = {
    shouldNotify: false,
    unitId: params.unitId,
    unitName,
    dateIso,
    triggerTime,
    birthdays,
    title: '',
    message: '',
    storageKey: getUnitNotificationStorageKey(
      params.unitId,
      userIdentifier,
      dateIso,
      'daily_birthdays',
      triggerTime
    ),
  };

  if (!canReceiveUnitNotifications(params.user)) {
    return { ...base, suppressedReason: 'blocked_stake_leader' };
  }

  if (!prefs.enabled || !prefs.dailyBirthdays.enabled) {
    return { ...base, suppressedReason: 'disabled' };
  }

  if (birthdays.length === 0) {
    return { ...base, suppressedReason: 'no_birthdays' };
  }

  const triggerMinutes = parseTimeToMinutes(triggerTime) ?? 8 * 60;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  if (nowMinutes < triggerMinutes) {
    return { ...base, suppressedReason: 'before_time' };
  }

  const title =
    birthdays.length === 1
      ? `Aniversariante do dia — ${unitName}`
      : `Aniversariantes do dia (${birthdays.length}) — ${unitName}`;

  const namesList = birthdays.map((b) => b.displayText).join(', ');
  const message =
    birthdays.length === 1
      ? `Hoje é aniversário de ${namesList}.`
      : `Aniversariantes de hoje: ${namesList}.`;

  return {
    ...base,
    shouldNotify: true,
    title,
    message,
  };
}
