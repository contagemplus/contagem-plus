import { format, parseISO } from 'date-fns';
import {
  HymnExecutionItem,
  HymnsAnalytics,
  ParticipationAnalytics,
} from '@/lib/analytics/sacramental-indicators';

export type SacramentalReportScope = 'participation' | 'hymns' | 'complete';

export interface SacramentalReportOptions {
  scope: SacramentalReportScope;
  includeSpeeches?: boolean;
  includePrayers?: boolean;
  includeParticipantSummary?: boolean;
  includeHymnRanking?: boolean;
  includeHymnsByCategory?: boolean;
  includeHymnHistory?: boolean;
}

export interface ParticipationEntryRow {
  id: string;
  date: string;
  formattedDate: string;
  person: string;
  detail: string;
  theme: string;
  organization: string;
  profileLabel: string;
  isYouth: boolean;
  isNewConvert: boolean;
}

export interface GroupedParticipationSection {
  totalCount: number;
  youth: ParticipationEntryRow[];
  newConverts: ParticipationEntryRow[];
  otherMembers: ParticipationEntryRow[];
}

export interface ParticipantSummaryRow {
  id: string;
  name: string;
  profileLabel: string;
  organization: string;
  speechesCount: number;
  prayersCount: number;
  totalParticipations: number;
  lastDate: string;
}

export interface HymnCategoryEntryRow {
  id: string;
  numberLabel: string;
  title: string;
  count: number;
  datesLabel: string;
}

export interface HymnCategoryGroup {
  slot: 'Sacramento' | 'Abertura' | 'Intermediário' | 'Encerramento';
  label: string;
  totalExecutions: number;
  uniqueHymns: number;
  items: HymnCategoryEntryRow[];
}

export interface HymnRankingRow {
  id: string;
  rank: number;
  numberLabel: string;
  title: string;
  slotsSummary: string;
  count: number;
  datesLabel: string;
}

export interface HymnMeetingHistoryRow {
  id: string;
  date: string;
  isFastAndTestimony: boolean;
  opening: string;
  sacrament: string;
  intermediate: string;
  closing: string;
}

export interface SacramentalReportData {
  unitName: string;
  periodLabel: string;
  periodSlug: string;
  scope: SacramentalReportScope;
  options: Required<SacramentalReportOptions>;
  participation: {
    totalMeetings: number;
    uniqueParticipantsCount: number;
    totalSpeechesCount: number;
    uniqueSpeakersCount: number;
    totalPrayersCount: number;
    uniquePrayersCount: number;
    youthCount: number;
    newConvertsCount: number;
    youthAndConvertsCount: number;
    speeches: GroupedParticipationSection;
    prayers: GroupedParticipationSection;
    participantsSummary: ParticipantSummaryRow[];
  };
  hymns: {
    totalMeetings: number;
    totalExecutions: number;
    uniqueHymnsCount: number;
    varietyRate: number;
    topHymnLabel: string;
    sacramentExecutionsCount: number;
    ranking: HymnRankingRow[];
    byCategory: HymnCategoryGroup[];
    meetingHistory: HymnMeetingHistoryRow[];
  };
}

function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const safeStr = dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`;
    return format(parseISO(safeStr), 'dd/MM/yyyy');
  } catch {
    return dateStr;
  }
}

function getProfileLabel(
  isYouth: boolean,
  isNewConvert: boolean,
  primaryContext?: 'youth' | 'convert'
): string {
  if (isYouth && isNewConvert) {
    return primaryContext === 'convert' ? 'Novo Converso / Jovem' : 'Jovem / Novo Converso';
  }
  if (isYouth) return 'Jovem';
  if (isNewConvert) return 'Novo Converso';
  return 'Membro';
}

function splitByProfile(rows: ParticipationEntryRow[]): GroupedParticipationSection {
  const youth: ParticipationEntryRow[] = [];
  const newConverts: ParticipationEntryRow[] = [];
  const otherMembers: ParticipationEntryRow[] = [];

  for (const row of rows) {
    if (row.isYouth) {
      youth.push({
        ...row,
        profileLabel: getProfileLabel(row.isYouth, row.isNewConvert, 'youth'),
      });
    }
    if (row.isNewConvert) {
      newConverts.push({
        ...row,
        profileLabel: getProfileLabel(row.isYouth, row.isNewConvert, 'convert'),
      });
    }
    if (!row.isYouth && !row.isNewConvert) {
      otherMembers.push({
        ...row,
        profileLabel: 'Membro',
      });
    }
  }

  return {
    totalCount: rows.length,
    youth,
    newConverts,
    otherMembers,
  };
}

function formatHymnSlotSummary(executions: { slot: string }[]): string {
  const slotCounts = new Map<string, number>();
  const order = ['Sacramento', 'Abertura', 'Intermediário', 'Encerramento'];

  for (const ex of executions) {
    slotCounts.set(ex.slot, (slotCounts.get(ex.slot) || 0) + 1);
  }

  return Array.from(slotCounts.entries())
    .sort((a, b) => {
      const idxA = order.indexOf(a[0]);
      const idxB = order.indexOf(b[0]);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    })
    .map(([slot, count]) => `${slot} (${count}x)`)
    .join(', ');
}

function formatProgramHymn(item?: HymnExecutionItem): string {
  if (!item) return '-';
  if (item.hymnNumber) {
    return `Nº ${item.hymnNumber} - ${item.hymnTitle}`;
  }
  return item.hymnTitle;
}

const ORDERED_HYMN_CATEGORIES: {
  slot: 'Sacramento' | 'Abertura' | 'Intermediário' | 'Encerramento';
  label: string;
}[] = [
  { slot: 'Sacramento', label: 'Sacramento' },
  { slot: 'Abertura', label: 'Abertura' },
  { slot: 'Intermediário', label: 'Intermediário / Especial' },
  { slot: 'Encerramento', label: 'Encerramento' },
];

export function buildSacramentalReportData(params: {
  unitName: string;
  periodLabel: string;
  periodSlug: string;
  participationAnalytics: ParticipationAnalytics;
  hymnsAnalytics: HymnsAnalytics;
  options: SacramentalReportOptions;
}): SacramentalReportData {
  const {
    unitName,
    periodLabel,
    periodSlug,
    participationAnalytics,
    hymnsAnalytics,
    options,
  } = params;

  const resolvedOptions: Required<SacramentalReportOptions> = {
    scope: options.scope,
    includeSpeeches: options.includeSpeeches ?? true,
    includePrayers: options.includePrayers ?? true,
    includeParticipantSummary: options.includeParticipantSummary ?? true,
    includeHymnRanking: options.includeHymnRanking ?? true,
    includeHymnsByCategory: options.includeHymnsByCategory ?? true,
    includeHymnHistory: options.includeHymnHistory ?? true,
  };

  // 1. Discursos / Testemunhos agrupados por Jovens, Novos Conversos e Demais Membros
  const speechRows: ParticipationEntryRow[] = participationAnalytics.speakersList.map((s) => ({
    id: s.id,
    date: s.date,
    formattedDate: formatShortDate(s.date),
    person: s.person,
    detail: s.type === 'testemunho' ? 'Testemunho' : 'Discurso',
    theme: s.type === 'testemunho' ? '-' : s.theme?.trim() || '-',
    organization: s.organization || '-',
    profileLabel: getProfileLabel(s.isYouth, s.isNewConvert),
    isYouth: s.isYouth,
    isNewConvert: s.isNewConvert,
  }));

  // 2. Orações agrupadas por Jovens, Novos Conversos e Demais Membros
  const prayerRows: ParticipationEntryRow[] = participationAnalytics.prayersList.map((p) => ({
    id: p.id,
    date: p.date,
    formattedDate: formatShortDate(p.date),
    person: p.person,
    detail: p.slot,
    theme: '-',
    organization: p.organization || '-',
    profileLabel: getProfileLabel(p.isYouth, p.isNewConvert),
    isYouth: p.isYouth,
    isNewConvert: p.isNewConvert,
  }));

  const participantsSummary: ParticipantSummaryRow[] =
    participationAnalytics.participantsSummary.map((p, idx) => ({
      id: p.personId || `${p.name}-${idx}`,
      name: p.name,
      profileLabel: getProfileLabel(p.isYouth, p.isNewConvert),
      organization: p.organization || '-',
      speechesCount: p.speechesCount,
      prayersCount: p.prayersCount,
      totalParticipations: p.totalParticipations,
      lastDate: formatShortDate(p.lastDate),
    }));

  const youthCount = participationAnalytics.participantsSummary.filter((p) => p.isYouth).length;
  const newConvertsCount = participationAnalytics.participantsSummary.filter(
    (p) => p.isNewConvert
  ).length;

  // 3. Ranking de Hinos Mais Cantados
  const ranking: HymnRankingRow[] = hymnsAnalytics.ranking.map((item, index) => ({
    id: item.key,
    rank: index + 1,
    numberLabel: item.hymnNumber ? `Nº ${item.hymnNumber}` : '-',
    title: item.hymnTitle,
    slotsSummary: formatHymnSlotSummary(item.executions),
    count: item.count,
    datesLabel: item.executions.map((e) => formatShortDate(e.date)).join(', ') || '-',
  }));

  // 4. Hinos separados por categoria (Sacramento, Abertura, Intermediário, Encerramento)
  const slotItemGetters: Record<
    'Sacramento' | 'Abertura' | 'Intermediário' | 'Encerramento',
    (m: HymnsAnalytics['meetingHistory'][number]) => HymnExecutionItem | undefined
  > = {
    Sacramento: (m) => m.sacrament,
    Abertura: (m) => m.opening,
    Intermediário: (m) => m.intermediate,
    Encerramento: (m) => m.closing,
  };

  const byCategory: HymnCategoryGroup[] = ORDERED_HYMN_CATEGORIES.map(({ slot, label }) => {
    const getter = slotItemGetters[slot];
    const aggMap = new Map<
      string,
      {
        id: string;
        hymnNumber?: number;
        title: string;
        count: number;
        dates: string[];
      }
    >();

    let totalExecutions = 0;

    for (const meeting of hymnsAnalytics.meetingHistory) {
      const exec = getter(meeting);
      if (!exec) continue;
      totalExecutions += 1;

      const key = exec.hymnNumber
        ? `num:${exec.hymnNumber}`
        : `title:${exec.hymnTitle.toLowerCase().trim()}`;

      const current = aggMap.get(key) || {
        id: `${slot}-${key}`,
        hymnNumber: exec.hymnNumber,
        title: exec.hymnTitle,
        count: 0,
        dates: [],
      };
      current.count += 1;
      current.dates.push(formatShortDate(exec.date));
      aggMap.set(key, current);
    }

    const sortedItems = Array.from(aggMap.values())
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        if (a.hymnNumber && b.hymnNumber) return a.hymnNumber - b.hymnNumber;
        return a.title.localeCompare(b.title, 'pt-BR');
      })
      .map((entry) => ({
        id: entry.id,
        numberLabel: entry.hymnNumber ? `Nº ${entry.hymnNumber}` : '-',
        title: entry.title,
        count: entry.count,
        datesLabel: entry.dates.join(', '),
      }));

    return {
      slot,
      label,
      totalExecutions,
      uniqueHymns: sortedItems.length,
      items: sortedItems,
    };
  });

  // 5. Histórico cronológico de hinos por reunião
  const meetingHistory: HymnMeetingHistoryRow[] = hymnsAnalytics.meetingHistory.map((m) => ({
    id: m.ataId,
    date: formatShortDate(m.date),
    isFastAndTestimony: Boolean(m.isFastAndTestimony),
    opening: formatProgramHymn(m.opening),
    sacrament: formatProgramHymn(m.sacrament),
    intermediate: formatProgramHymn(m.intermediate),
    closing: formatProgramHymn(m.closing),
  }));

  const topHymnLabel = hymnsAnalytics.topHymn
    ? `${hymnsAnalytics.topHymn.hymnNumber ? `Nº ${hymnsAnalytics.topHymn.hymnNumber} - ` : ''}${hymnsAnalytics.topHymn.hymnTitle} (${hymnsAnalytics.topHymn.count}x)`
    : '-';

  return {
    unitName: unitName || 'Unidade',
    periodLabel,
    periodSlug,
    scope: resolvedOptions.scope,
    options: resolvedOptions,
    participation: {
      totalMeetings: participationAnalytics.totalMeetings,
      uniqueParticipantsCount: participationAnalytics.uniqueParticipantsCount,
      totalSpeechesCount: participationAnalytics.totalSpeechesCount,
      uniqueSpeakersCount: participationAnalytics.uniqueSpeakersCount,
      totalPrayersCount: participationAnalytics.totalPrayersCount,
      uniquePrayersCount: participationAnalytics.uniquePrayersCount,
      youthCount,
      newConvertsCount,
      youthAndConvertsCount: participationAnalytics.youthAndConvertsCount,
      speeches: splitByProfile(speechRows),
      prayers: splitByProfile(prayerRows),
      participantsSummary,
    },
    hymns: {
      totalMeetings: hymnsAnalytics.meetingHistory.length,
      totalExecutions: hymnsAnalytics.totalExecutions,
      uniqueHymnsCount: hymnsAnalytics.uniqueHymnsCount,
      varietyRate: hymnsAnalytics.varietyRate,
      topHymnLabel,
      sacramentExecutionsCount: hymnsAnalytics.sacramentExecutionsCount,
      ranking,
      byCategory,
      meetingHistory,
    },
  };
}
