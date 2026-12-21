import { previousSunday, startOfDay } from 'date-fns';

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

  const current = new Date(start);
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
