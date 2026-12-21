import { startOfDay } from 'date-fns';
import { db } from './storage';
import {
  parseLocalDate,
  formatLocalDate,
  isDateSunday,
  isFirstSundayOfMonth,
  getPreviousSunday,
  getUpcomingSunday,
  getPastSundaysInRange,
} from './utils/local-date';

export {
  parseLocalDate,
  formatLocalDate,
  isDateSunday,
  isFirstSundayOfMonth,
  getPreviousSunday,
  getUpcomingSunday,
  getPastSundaysInRange,
};

/**
 * Calculates the next available Sunday from the device reference date.
 * Rule: "O próximo domingo disponível deve considerar o domingo atual,
 * caso hoje seja domingo e esteja vazio, ou o próximo domingo sem lançamento."
 */
export function getNextAvailableSundayFromToday(unitId: string, referenceDate: Date = new Date(), groupId?: string): Date {
  const today = startOfDay(referenceDate);
  
  if (today.getDay() === 0) {
    const todayStr = formatLocalDate(today);
    const existingToday = db.getSessionByDate(unitId, todayStr, groupId);
    if (!existingToday) {
      return today;
    }
  }

  // Otherwise search forward from upcoming Sunday
  let current = today.getDay() === 0 ? new Date(today) : getUpcomingSunday(today);
  if (today.getDay() === 0) {
    current.setDate(current.getDate() + 7);
  }

  let limit = 0;
  while (limit < 52) {
    const dateStr = formatLocalDate(current);
    const existing = db.getSessionByDate(unitId, dateStr, groupId);
    if (!existing) {
      return current;
    }
    current.setDate(current.getDate() + 7);
    limit++;
  }

  return current;
}

/**
 * Finds the most suitable and closest empty Sunday to reference date.
 * Searches outwards: today (if Sunday), previous Sunday, next Sunday,
 * previous 2nd Sunday, next 2nd Sunday, etc.
 */
export function getNearestAvailableSunday(unitId: string, referenceDate: Date = new Date(), groupId?: string): Date {
  const ref = startOfDay(referenceDate);

  // 1. If today is Sunday and has no session
  if (ref.getDay() === 0) {
    const todayStr = formatLocalDate(ref);
    if (!db.getSessionByDate(unitId, todayStr, groupId)) {
      return ref;
    }
  }

  // 2. Check previous Sunday
  const prevSun = getPreviousSunday(ref);
  const prevSunStr = formatLocalDate(prevSun);
  if (!db.getSessionByDate(unitId, prevSunStr, groupId)) {
    return prevSun;
  }

  // 3. Check next Sunday
  const nextSun = getUpcomingSunday(ref);
  const nextSunStr = formatLocalDate(nextSun);
  if (!db.getSessionByDate(unitId, nextSunStr, groupId)) {
    return nextSun;
  }

  // 4. Search alternating back and forward
  let step = 1;
  while (step < 52) {
    // Backwards
    const backCandidate = new Date(prevSun);
    backCandidate.setDate(backCandidate.getDate() - (step * 7));
    const backStr = formatLocalDate(backCandidate);
    if (!db.getSessionByDate(unitId, backStr, groupId)) {
      return backCandidate;
    }

    // Forward
    const fwdCandidate = new Date(nextSun);
    fwdCandidate.setDate(fwdCandidate.getDate() + (step * 7));
    const fwdStr = formatLocalDate(fwdCandidate);
    if (!db.getSessionByDate(unitId, fwdStr, groupId)) {
      return fwdCandidate;
    }

    step++;
  }

  return getNextAvailableSundayFromToday(unitId, referenceDate, groupId);
}

/**
 * Helper to find available Sunday in a direction
 */
export function findNextAvailableSunday(unitId: string, fromDate: Date, direction: 'back' | 'forward', groupId?: string): Date {
  let current = new Date(fromDate);
  if (current.getDay() !== 0) {
    current = direction === 'back' ? getPreviousSunday(current) : getUpcomingSunday(current);
  }

  let limit = 0;
  while (limit < 52) {
    const existing = db.getSessionByDate(unitId, formatLocalDate(current), groupId);
    if (!existing) return current;

    current.setDate(current.getDate() + (direction === 'back' ? -7 : 7));
    limit++;
  }
  return current;
}
