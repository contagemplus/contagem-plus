import { startOfDay } from 'date-fns';
import { db } from './storage';
import {
  parseLocalDate,
  formatLocalDate,
  isDateSunday,
  getPreviousSunday,
  getNextAvailableSundayFromToday,
  getNearestAvailableSunday
} from './attendance-utils';

export type SaveValidationResult =
  | { type: 'valid' }
  | {
      type: 'not-sunday';
      selectedDate: string;
      prevDate: string;
      prevAction: 'edit' | 'new';
      prevId?: string;
      nextAvailableDate: string;
    }
  | {
      type: 'duplicate';
      existingId: string;
      date: string;
      nextAvailableDate: string;
    }
  | {
      type: 'distant';
      selectedDate: string;
      options: {
        label: string;
        date: string;
        action: 'edit' | 'new';
        id?: string;
      }[];
    };

export interface CancelledNoMeetingConfirmationState {
  justifyingAbsence: false;
  textoJustificativa: '';
  justificationError: false;
  showConfirmJustify: false;
}

/** Estado único usado tanto pelo X quanto por "Continuar lançamento". */
export function cancelNoMeetingConfirmation(): CancelledNoMeetingConfirmationState {
  return {
    justifyingAbsence: false,
    textoJustificativa: '',
    justificationError: false,
    showConfirmJustify: false,
  };
}

/**
 * Validates the attendance date and state prior to saving.
 * 
 * Rules enforced:
 * 1. Must be a Sunday.
 * 2. Unit + Date must be unique (no duplicates).
 * 3. If a distant Sunday is selected and there are missing closer Sundays,
 *    prompts the user with contextual options (which can be overridden with 'bypassDistant').
 */
export function validateSave(
  unitId: string,
  selectedDateStr: string,
  isEditing: boolean,
  sessionId: string | null,
  bypassDistant = false,
  groupId?: string
): SaveValidationResult {
  const today = startOfDay(new Date());

  // 1. Check: Is it a Sunday?
  if (!isDateSunday(selectedDateStr)) {
    const prevSun = getPreviousSunday(today);
    const prevSunStr = formatLocalDate(prevSun);
    const existingPrev = db.getSessionByDate(unitId, prevSunStr, groupId);

    const nextAvail = getNextAvailableSundayFromToday(unitId, today, groupId);
    const nextAvailStr = formatLocalDate(nextAvail);

    return {
      type: 'not-sunday',
      selectedDate: selectedDateStr,
      prevDate: prevSunStr,
      prevAction: existingPrev ? 'edit' : 'new',
      prevId: existingPrev?.id,
      nextAvailableDate: nextAvailStr
    };
  }

  // 2. Check: Duplicate
  const existing = db.getSessionByDate(unitId, selectedDateStr, groupId);
  if (existing && (!isEditing || existing.id !== sessionId)) {
    const nearestAvail = getNearestAvailableSunday(unitId, today, groupId);
    return {
      type: 'duplicate',
      existingId: existing.id,
      date: selectedDateStr,
      nextAvailableDate: formatLocalDate(nearestAvail)
    };
  }

  // 3. Check: Distant Sunday conference
  if (!bypassDistant && !isEditing) {
    const hasPastSessions = (groupId ? db.getGroupSessions(groupId) : db.getSessions(unitId)).length > 0;
    if (!hasPastSessions) {
      return { type: 'valid' };
    }

    const selectedDate = parseLocalDate(selectedDateStr);
    const todayIsSunday = today.getDay() === 0;
    const expectedSunday = todayIsSunday ? today : getPreviousSunday(today);
    const expectedSundayStr = formatLocalDate(expectedSunday);

    // If selected date is in the past compared to the expected Sunday
    if (selectedDate.getTime() < expectedSunday.getTime()) {
      let cur = new Date(selectedDate);
      cur.setDate(cur.getDate() + 7);

      let hasMissingBetween = false;
      while (cur.getTime() <= expectedSunday.getTime()) {
        const curStr = formatLocalDate(cur);
        if (!db.getSessionByDate(unitId, curStr, groupId)) {
          hasMissingBetween = true;
          break;
        }
        cur.setDate(cur.getDate() + 7);
      }

      if (hasMissingBetween) {
        const options: { label: string; date: string; action: 'edit' | 'new'; id?: string }[] = [];

        // Option 1: Domingo anterior relevante (Sunday before today)
        const prevSun = getPreviousSunday(today);
        const prevSunStr = formatLocalDate(prevSun);
        if (prevSunStr !== selectedDateStr) {
          const prevSession = db.getSessionByDate(unitId, prevSunStr, groupId);
          options.push({
            label: prevSession ? 'Editar domingo anterior' : 'Registrar domingo anterior',
            date: prevSunStr,
            action: prevSession ? 'edit' : 'new',
            id: prevSession?.id
          });
        }

        // Option 2: Domingo atual (apenas se hoje for domingo; domingos futuros nunca são permitidos)
        if (todayIsSunday) {
          const todayStr = formatLocalDate(today);
          if (todayStr !== selectedDateStr) {
            const todaySession = db.getSessionByDate(unitId, todayStr, groupId);
            options.push({
              label: todaySession ? 'Editar domingo atual' : 'Registrar domingo atual',
              date: todayStr,
              action: todaySession ? 'edit' : 'new',
              id: todaySession?.id
            });
          }
        }

        return {
          type: 'distant',
          selectedDate: selectedDateStr,
          options
        };
      }
    }
  }

  return { type: 'valid' };
}
