import { addDays, differenceInCalendarDays, parseISO, startOfWeek } from 'date-fns';
import { formatLocalDate, getPastSundaysInRange } from '../utils/local-date';

export interface AttendancePeriodPoint {
  date: string;
  total: number;
  membros: number;
  amigos: number;
  transmissao: number;
  conferencia?: number;
  isStakeConference?: boolean;
  isIncomplete?: boolean;
  meetingScope?: string;
}

export interface AttendancePeriodBounds {
  start: Date;
  end: Date;
}

export interface AttendanceComparisonRow {
  date: string;
  previousDate?: string;
  current?: AttendancePeriodPoint;
  previous?: AttendancePeriodPoint;
  comparable: boolean;
  status?: 'completed' | 'no_meeting' | 'not_recorded';
}

export type AttendanceSeriesKey = 'total' | 'membros' | 'amigos' | 'transmissao';

export interface AttendanceSeriesComparisonSummary {
  currentAverage: number | null;
  previousAverage: number | null;
  percentChange: number | null;
}

export function getAttendanceComparison(
  currentBounds: AttendancePeriodBounds,
  previousBounds: AttendancePeriodBounds,
  current: readonly AttendancePeriodPoint[],
  previous: readonly AttendancePeriodPoint[],
  statuses: readonly { date: string; status: AttendanceComparisonRow['status'] }[],
  referenceDate = new Date(),
) {
  const start = formatLocalDate(currentBounds.start);
  const end = formatLocalDate(currentBounds.end);
  const today = formatLocalDate(referenceDate);
  const currentByDate = new Map(current.map(point => [point.date, point]));
  const previousByDate = new Map(previous.map(point => [point.date, point]));
  const byStatus = new Map(statuses.map(item => [item.date, item.status]));
  const firstSunday = startOfWeek(addDays(currentBounds.start, 6), { weekStartsOn: 0 });
  const previousFirstSunday = startOfWeek(addDays(previousBounds.start, 6), { weekStartsOn: 0 });
  const previousEnd = formatLocalDate(previousBounds.end);
  const dates = new Set([...byStatus.keys(), ...currentByDate.keys()]);
  const firstObserved = [...dates].sort()[0];

  // Preserve gaps between observed Sundays, including dates with no launch in any unit.
  if (firstObserved) {
    for (const date of getPastSundaysInRange(firstObserved, end, referenceDate)) dates.add(date);
  }

  const rows: AttendanceComparisonRow[] = [];
  const seriesSums: Record<AttendanceSeriesKey, { current: number; previous: number }> = {
    total: { current: 0, previous: 0 },
    membros: { current: 0, previous: 0 },
    amigos: { current: 0, previous: 0 },
    transmissao: { current: 0, previous: 0 },
  };
  let pairCount = 0;

  for (const date of [...dates].sort()) {
    if (date < start || date > end || date > today) continue;

    const daysFromFirstSunday = differenceInCalendarDays(parseISO(date), firstSunday);
    const aligned = daysFromFirstSunday >= 0 && daysFromFirstSunday % 7 === 0
      ? formatLocalDate(addDays(previousFirstSunday, daysFromFirstSunday))
      : undefined;
    const previousDate = aligned && aligned <= previousEnd ? aligned : undefined;
    const currentPoint = currentByDate.get(date);
    const previousPoint = previousDate ? previousByDate.get(previousDate) : undefined;
    const comparable = Boolean(currentPoint && previousPoint &&
      !currentPoint.isIncomplete && !previousPoint.isIncomplete &&
      currentPoint.meetingScope === previousPoint.meetingScope);

    if (comparable && currentPoint && previousPoint) {
      seriesSums.total.current += currentPoint.total;
      seriesSums.total.previous += previousPoint.total;
      seriesSums.membros.current += currentPoint.membros;
      seriesSums.membros.previous += previousPoint.membros;
      seriesSums.amigos.current += currentPoint.amigos;
      seriesSums.amigos.previous += previousPoint.amigos;
      seriesSums.transmissao.current += currentPoint.transmissao;
      seriesSums.transmissao.previous += previousPoint.transmissao;
      pairCount++;
    }

    rows.push({
      date,
      previousDate,
      current: currentPoint,
      previous: previousPoint,
      comparable,
      status: byStatus.get(date),
    });
  }

  const buildSeriesSummary = (key: AttendanceSeriesKey): AttendanceSeriesComparisonSummary => {
    if (pairCount === 0) {
      return { currentAverage: null, previousAverage: null, percentChange: null };
    }
    const cSum = seriesSums[key].current;
    const pSum = seriesSums[key].previous;
    return {
      currentAverage: cSum / pairCount,
      previousAverage: pSum / pairCount,
      percentChange: pSum > 0 ? Math.round(((cSum - pSum) / pSum) * 100) : null,
    };
  };

  const seriesSummary: Record<AttendanceSeriesKey, AttendanceSeriesComparisonSummary> = {
    total: buildSeriesSummary('total'),
    membros: buildSeriesSummary('membros'),
    amigos: buildSeriesSummary('amigos'),
    transmissao: buildSeriesSummary('transmissao'),
  };

  const complete = rows.flatMap(row => row.current && !row.current.isIncomplete ? [row.current] : []);
  const commonScope = new Set(complete.map(day => day.meetingScope)).size === 1;
  const totals = commonScope && complete.length >= 8 ? complete.map(day => day.total).sort((a, b) => a - b) : [];
  const quantile = (portion: number) => {
    const index = (totals.length - 1) * portion;
    const lower = Math.floor(index);
    return totals[lower] + (totals[Math.ceil(index)] - totals[lower]) * (index - lower);
  };

  return {
    rows,
    quartiles: totals.length ? {
      count: totals.length,
      min: totals[0],
      first: quantile(0.25),
      median: quantile(0.5),
      third: quantile(0.75),
      max: totals[totals.length - 1],
    } : null,
    pairCount,
    currentAverage: seriesSummary.total.currentAverage,
    previousAverage: seriesSummary.total.previousAverage,
    percentChange: seriesSummary.total.percentChange,
    seriesSummary,
  };
}

export type AttendanceComparison = ReturnType<typeof getAttendanceComparison>;
