import { startOfToday, isSunday } from 'date-fns';
import { db } from './storage';
import { getPreviousSunday, formatLocalDate, isFirstSundayOfMonth } from './attendance-utils';

export interface MeetingFrequencyOption {
  name: string;
  groupId?: string;
  isMain: boolean;
  isPending: boolean;
  existingId?: string;
  isFirstSunday?: boolean;
  firstSundayNotice?: string;
}

export type NewFrequencyAction = 
  | { type: 'navigate'; date: string; groupId?: string; isFirstSunday?: boolean }
  | { type: 'popup-already-exists'; date: string; existingId: string; groupId?: string }
  | { type: 'popup-not-sunday'; prevDate: string; prevAction: 'edit' | 'new'; prevId?: string; groupId?: string }
  | { 
      type: 'select-meeting'; 
      date: string; 
      isNotSunday?: boolean;
      isFirstSunday?: boolean;
      pendingMeetings: MeetingFrequencyOption[];
      allMeetings: MeetingFrequencyOption[];
      groupId?: string;
    }
  | {
      type: 'all-already-exists';
      date: string;
      isNotSunday?: boolean;
      isFirstSunday?: boolean;
      allMeetings: MeetingFrequencyOption[];
      groupId?: string;
    };

export function evaluateNewFrequencyFlow(
  unitId: string,
  targetGroupId?: string | null,
  targetDate?: string
): NewFrequencyAction {
  const activeGroups = db.getActiveGroupsForUnit(unitId);

  // 1. Unidade sem grupos vinculados: comportamento 100% inalterado
  if (activeGroups.length === 0) {
    const today = startOfToday();
    const todayIsSunday = isSunday(today);
    const prevSundayDate = getPreviousSunday(today);
    
    const todayStr = formatLocalDate(today);
    const prevSundayStr = formatLocalDate(prevSundayDate);
    const existingPrevSunday = db.getSessionByDate(unitId, prevSundayStr);

    if (!todayIsSunday && !targetDate) {
      return {
        type: 'popup-not-sunday',
        prevDate: prevSundayStr,
        prevAction: existingPrevSunday ? 'edit' : 'new',
        prevId: existingPrevSunday?.id,
        groupId: undefined,
      };
    } else {
      const evalDate = targetDate || todayStr;
      const existingToday = db.getSessionByDate(unitId, evalDate);
      
      if (existingToday) {
        return {
          type: 'popup-already-exists',
          date: evalDate,
          existingId: existingToday.id,
          groupId: undefined,
        };
      }
      
      return { type: 'navigate', date: evalDate, groupId: undefined };
    }
  }

  // 2. Unidade possui grupos vinculados
  // Se uma reunião específica foi selecionada pelo chamador (targetGroupId !== undefined):
  // - targetGroupId === null ou 'main': reunião principal (Ala) selecionada explicitamente
  // - targetGroupId === string: grupo vinculado selecionado explicitamente
  if (targetGroupId !== undefined) {
    const isMainExplicit = targetGroupId === null || targetGroupId === 'main';
    const today = startOfToday();
    const todayIsSunday = isSunday(today);
    const prevSundayDate = getPreviousSunday(today);
    const todayStr = formatLocalDate(today);
    const prevSundayStr = formatLocalDate(prevSundayDate);

    const effectiveDate = targetDate || (todayIsSunday ? todayStr : prevSundayStr);
    const normGroupId = isMainExplicit ? undefined : (targetGroupId || undefined);
    const existing = db.getSessionByDate(unitId, effectiveDate, normGroupId);

    if (!todayIsSunday && !targetDate) {
      return {
        type: 'popup-not-sunday',
        prevDate: prevSundayStr,
        prevAction: existing ? 'edit' : 'new',
        prevId: existing?.id,
        groupId: normGroupId,
      };
    }

    if (existing) {
      return {
        type: 'popup-already-exists',
        date: effectiveDate,
        existingId: existing.id,
        groupId: normGroupId,
      };
    }

    return { type: 'navigate', date: effectiveDate, groupId: normGroupId };
  }

  // 3. Chamada geral sem reunião pré-selecionada (ex: botão do Dashboard):
  const today = startOfToday();
  const todayIsSunday = isSunday(today);
  const evalDate = targetDate || (todayIsSunday ? formatLocalDate(today) : formatLocalDate(getPreviousSunday(today)));
  const isNotSunday = !todayIsSunday && !targetDate;

  const unit = db.getUnit(unitId);
  const mainMeetingName = unit?.name ? `${unit.name} (Principal)` : 'Reunião Principal';
  const isFirstSunday = isFirstSundayOfMonth(evalDate);

  const mainSession = db.getSessionByDate(unitId, evalDate, undefined);
  const allMeetings: MeetingFrequencyOption[] = [
    {
      name: mainMeetingName,
      groupId: undefined,
      isMain: true,
      isPending: !mainSession,
      existingId: mainSession?.id,
      isFirstSunday,
      firstSundayNotice: isFirstSunday
        ? 'Reunião conjunta da Ala/Ramo e Grupos vinculados'
        : undefined,
    },
    ...activeGroups.map(g => {
      const groupSession = db.getSessionByDate(unitId, evalDate, g.id);
      return {
        name: g.name,
        groupId: g.id,
        isMain: false,
        isPending: !groupSession,
        existingId: groupSession?.id,
        isFirstSunday,
        firstSundayNotice: isFirstSunday
          ? 'No 1º domingo, o grupo participa na reunião principal'
          : undefined,
      };
    })
  ];

  const pendingMeetings = allMeetings.filter(m => m.isPending);

  // Se mais de uma frequência estiver pendente: exibir seleção (popup)
  if (pendingMeetings.length > 1) {
    return {
      type: 'select-meeting',
      date: evalDate,
      isNotSunday,
      isFirstSunday,
      pendingMeetings,
      allMeetings,
      groupId: undefined,
    };
  }

  // Se apenas uma frequência estiver pendente: abrir diretamente o lançamento daquela frequência
  if (pendingMeetings.length === 1) {
    return {
      type: 'navigate',
      date: evalDate,
      groupId: pendingMeetings[0].groupId,
      isFirstSunday,
    };
  }

  // Se todas já foram registradas:
  return {
    type: 'all-already-exists',
    date: evalDate,
    isNotSunday,
    isFirstSunday,
    allMeetings,
    groupId: undefined,
  };
}

