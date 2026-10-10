import { startOfDay, previousSunday, isSunday, format, differenceInDays } from 'date-fns';
import { db } from './storage';

/**
 * Parses a "YYYY-MM-DD" string into a local Date (midnight local time)
 * to avoid UTC timezone offset issues.
 */
export function parseLocalDate(dateStr: string): Date {
  if (!dateStr) return new Date();
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Formats a Date object to "YYYY-MM-DD" local string.
 */
export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Checks if a "YYYY-MM-DD" string represents a Sunday.
 */
export function isDateSunday(dateStr: string): boolean {
  if (!dateStr) return false;
  const date = parseLocalDate(dateStr);
  return date.getDay() === 0;
}

/**
 * Checks if a date represents the first Sunday of the month.
 * In the Church of Jesus Christ of Latter-day Saints, linked groups participate
 * in the sacramental meeting jointly with the main unit on the 1st Sunday of each month.
 */
export function isFirstSundayOfMonth(dateOrStr: Date | string): boolean {
  const date = typeof dateOrStr === 'string' ? parseLocalDate(dateOrStr) : dateOrStr;
  return date.getDay() === 0 && date.getDate() <= 7;
}

/**
 * Returns the most recent Sunday before the given reference date.
 * If reference date is Sunday, returns 7 days prior.
 * If reference date is Monday-Saturday, returns the previous Sunday.
 */
export function getPreviousSunday(referenceDate: Date = new Date()): Date {
  const date = startOfDay(referenceDate);
  if (date.getDay() === 0) {
    const prev = new Date(date);
    prev.setDate(prev.getDate() - 7);
    return prev;
  }
  return previousSunday(date);
}

/**
 * Returns the upcoming Sunday (relative to referenceDate).
 * If referenceDate is Monday-Saturday, returns the upcoming Sunday of the same week.
 * If referenceDate is Sunday, returns +7 days.
 */
export function getUpcomingSunday(referenceDate: Date = new Date()): Date {
  const date = startOfDay(referenceDate);
  const day = date.getDay();
  const daysUntil = (7 - day) % 7 || 7;
  const nextSun = new Date(date);
  nextSun.setDate(nextSun.getDate() + daysUntil);
  return nextSun;
}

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

/**
 * Retorna uma lista de domingos no intervalo especificado, restrita a datas que já passaram.
 * Trabalha com datas locais (YYYY-MM-DD).
 * Se a referenceDate for domingo, ela só será considerada "passada" no dia seguinte,
 * portanto o próprio domingo atual não será incluído.
 */
export function getPastSundaysInRange(startDateStr: string, endDateStr: string, referenceDate?: Date): string[] {
  const start = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);
  const ref = referenceDate || new Date();
  const refStr = formatLocalDate(ref);

  const sundays: string[] = [];
  
  let current = new Date(start);
  while (current.getDay() !== 0) {
    current.setDate(current.getDate() + 1);
  }

  while (current.getTime() <= end.getTime()) {
    const curStr = formatLocalDate(current);
    
    // Somente adiciona se a data do domingo for estritamente menor que a referência
    // (ou seja, se a referência for o próprio domingo, ele ainda é 'hoje', não 'passado')
    if (curStr < refStr) {
      sundays.push(curStr);
    }
    
    current.setDate(current.getDate() + 7);
  }

  return sundays;
}
