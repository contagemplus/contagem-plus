"use client";

import { useAuth } from "@/components/auth-provider";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { db } from "@/lib/storage";
import { isCompleted, getCompletedSessions } from "@/lib/analytics/core";
import { cn, getMemberAttendanceGroup, formatarTelefoneBrasil } from "@/lib/utils";
import {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useTransition,
} from "react";
import React from "react";
import {
  format,
  parseISO,
  subDays,
  subMonths,
  getYear,
  getMonth,
  differenceInCalendarMonths,
} from "date-fns";
import {
  MaterialSymbol,
  SecondaryButton,
  PrimaryButton,
  SheetMemberRow,
  AppBottomSheet,
  StatusChip,
  FilterChip,
  PageHeader,
  EmptyState,
  ErrorState,
  Select,
  IconButton,
  SlidingTabs,
  toast,
} from "@/components/design-system";
import { MetricCard } from "@/components/design-system/cards";
import { BarList, type BarListItem } from "@/components/design-system/charts";
import dynamic from "next/dynamic";
import { AttendanceOverview } from "@/components/indicators/AttendanceOverview";
import { CoverageCalendar } from "@/components/indicators/CoverageCalendar";
import { MonthlyCohorts } from "@/components/indicators/MonthlyCohorts";
import { AutoInsightsBanner } from "@/components/indicators/AutoInsightsBanner";
import {
  AaronicPriesthoodCard,
  FamilyAttendanceCard,
  RetentionIndicatorCard,
  UnitCallingsCard,
} from "@/components/indicators/CareIndicatorCards";
import { FollowUpNowCard } from "@/components/indicators/FollowUpNowCard";
import { ConstancyCard } from "@/components/indicators/ConstancyCard";
import { PeriodHalvesCard, type PeriodHalfBucket } from "@/components/indicators/PeriodHalvesCard";
import { MeetingFlowCard } from "@/components/indicators/MeetingFlowCard";
import { AttendanceHistogramCard } from "@/components/indicators/AttendanceHistogramCard";

const MemberProfileSheet = dynamic(
  () => import("@/components/MemberProfileSheet").then((m) => m.MemberProfileSheet),
  { ssr: false }
);

import { getUnitAnalytics } from "@/lib/analytics/unit-metrics";
import {
  getUnitNewMemberRetention,
  getMemberBaptismDate,
  type MonthlyCohortSummary,
} from "@/lib/analytics/new-member-retention";
import {
  calculateAaronicPriesthoodAnalytics,
  calculateUnitCallingsAnalytics,
} from "@/lib/analytics/callings-and-priesthood";
import {
  generateUnitInsights,
  type InsightActionTarget,
} from "@/lib/analytics/insights-engine";
import type { ConstancyBucketKey } from "@/lib/analytics/stake-metrics";
import type { Member } from "@/lib/types";
import {
  calculateFamilyAttendanceSummary,
  formatFamilyRole,
  type FamilyAttendanceStatus,
} from "@/lib/analytics/family-attendance";
import type { ExportOrganizationOption } from "@/components/unit/ExportUnitIndicatorsSheet";

const AttentionMembersSheet = dynamic(
  () => import("@/components/indicators/AttentionMembersSheet").then((m) => m.AttentionMembersSheet),
  { ssr: false }
);

const ExportUnitIndicatorsSheet = dynamic(
  () => import("@/components/unit/ExportUnitIndicatorsSheet").then((m) => m.ExportUnitIndicatorsSheet),
  { ssr: false }
);
import type {
  ExportAaronicPriesthoodSummary,
  ExportCallingsSummary,
  ExportFamilySummary,
} from "@/lib/export/reports/types";

function toSafeExportSlug(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

const QUARTERS = [
  { value: 1, label: "1º Trimestre", desc: "Jan a Mar" },
  { value: 2, label: "2º Trimestre", desc: "Abr a Jun" },
  { value: 3, label: "3º Trimestre", desc: "Jul a Set" },
  { value: 4, label: "4º Trimestre", desc: "Out a Dez" },
];

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const ORGANIZATION_OPTIONS = [
  { label: "Primária", value: "Primária" },
  { label: "Moças", value: "Moças" },
  { label: "Quóruns do Sacerdócio Aarônico", value: "Quóruns do Sacerdócio Aarônico" },
  { label: "Sociedade de Socorro", value: "Sociedade de Socorro" },
  { label: "Quórum de Élderes", value: "Quórum de élderes" },
];

const TARGET_ORGS = [
  "Primária",
  "Moças",
  "Quóruns do Sacerdócio Aarônico",
  "Sociedade de Socorro",
  "Quórum de élderes",
  "Quórum de Élderes",
  "Não definido",
];

const ORG_LABELS: Record<string, string> = {
  Primária: "Primária",
  Moças: "Moças",
  "Quóruns do Sacerdócio Aarônico": "Quóruns do Sacerdócio Aarônico",
  "Sociedade de Socorro": "Sociedade de Socorro",
  "Quórum de élderes": "Quórum de Élderes",
  "Quórum de Élderes": "Quórum de Élderes",
  "Não definido": "Não definido",
};

type PeriodType = "year" | "quarter" | "month";
type UnitTabKey = "overview" | "frequency" | "care" | "quality";

function formatFullDate(dateStr: string) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

function formatDisplayDate(dateStr?: string | null) {
  if (!dateStr) return "";
  if (dateStr.includes("/")) return dateStr;
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

export default function DadosUnidadeClient() {
  const { user } = useAuth();
  const dbTick = useDbSubscribe();
  const [isPending, startTransition] = useTransition();
  const [retrySeed, setRetrySeed] = useState(0);

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const currentQuarter = Math.floor(currentMonth / 3) + 1;

  const [year, setYear] = useState<number>(currentYear);
  const [periodType, setPeriodType] = useState<PeriodType>("quarter");
  const [quarter, setQuarter] = useState<number>(currentQuarter);
  const [month, setMonth] = useState<number>(currentMonth);
  const [activeTab, setActiveTab] = useState<UnitTabKey>("overview");

  const [showQuarterInfo, setShowQuarterInfo] = useState(false);
  const [showQualityInfo, setShowQualityInfo] = useState(false);
  const [infoModalData, setInfoModalData] = useState<{
    title: string;
    description: string;
    link?: string;
    linkLabel?: string;
  } | null>(null);

  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [hasOpenedExportMenu, setHasOpenedExportMenu] = useState(false);
  const [isExportingExecutivePdf, setIsExportingExecutivePdf] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const isAnyExporting = isExportingExecutivePdf || isExportingPdf || isExportingExcel;

  type AttentionCategory = "contact_recent" | "drop" | "returned" | null;
  const [attentionCategory, setAttentionCategory] = useState<AttentionCategory>(null);

  const [currentPairIndex, setCurrentPairIndex] = useState(0);
  const [sheetData, setSheetData] = useState<{
    title: string;
    memberIds: string[];
    subtitleMap?: Record<string, { text: string; isGreen?: boolean }>;
    infoDescription?: string;
  } | null>(null);

  const [orgSheetData, setOrgSheetData] = useState<{
    orgName: string;
    totalMembers: number;
    avg: number;
    percent: number;
    totalPresent: number;
    opportunityCount: number;
    absentIds: string[];
    frequentIds: string[];
    attentionIds: string[];
  } | null>(null);
  const [orgSheetTab, setOrgSheetTab] = useState<"acompanhar" | "constancia">("acompanhar");
  const [selectedMemberForProfile, setSelectedMemberForProfile] = useState<Member | null>(null);

  const unitId = user?.unitId;

  const availableYears = useMemo(() => {
    void dbTick;
    const ySet = new Set<number>();
    ySet.add(currentYear);
    if (unitId) {
      const allSessions = db.getAllSessionsForUnit(unitId);
      allSessions.forEach((s) => {
        if (s.sessionDate && s.sessionDate.length >= 4) {
          const yr = parseInt(s.sessionDate.substring(0, 4), 10);
          if (!isNaN(yr)) ySet.add(yr);
        }
      });
    }
    return Array.from(ySet).sort((a, b) => b - a);
  }, [unitId, currentYear, dbTick]);

  // Retenção de membros novos
  const [isRetentionSheetOpen, setIsRetentionSheetOpen] = useState(false);
  const [retentionFilter, setRetentionFilter] = useState<string>("last-12-months");
  const [retentionStatusFilter, setRetentionStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [retentionSheetView, setRetentionSheetView] = useState<"members" | "months">("members");
  const [selectedCohortFilter, setSelectedCohortFilter] = useState<MonthlyCohortSummary | null>(null);

  // Membros novos com Sacerdócio Aarônico
  const [isAaronicSheetOpen, setIsAaronicSheetOpen] = useState(false);
  const [aaronicSheetFilter, setAaronicSheetFilter] = useState<"all" | "with" | "awaiting">("all");

  // Chamados da Unidade
  const [isCallingsSheetOpen, setIsCallingsSheetOpen] = useState(false);
  const [callingsSheetFilter, setCallingsSheetFilter] = useState<
    "all" | "without_calling" | "vacant" | "with_calling" | "multiple"
  >("all");

  // Presença por Núcleos Familiares
  const [isFamilySheetOpen, setIsFamilySheetOpen] = useState(false);
  const [selectedFamilyCategory, setSelectedFamilyCategory] = useState<
    FamilyAttendanceStatus | "all"
  >("all");

  const { hasMoreThan12MonthsOfRecords, retentionFilterOptions } = useMemo(() => {
    void dbTick;
    if (!unitId) return { hasMoreThan12MonthsOfRecords: false, retentionFilterOptions: [] };

    const allSessions = db.getAllSessionsForUnit(unitId);
    const completed = allSessions.filter(isCompleted);
    const dates = completed.map((s) => s.sessionDate).filter(Boolean).sort();

    if (dates.length === 0) {
      return { hasMoreThan12MonthsOfRecords: false, retentionFilterOptions: [] };
    }

    const distinctMonths = new Set(dates.map((d) => d.substring(0, 7)));
    const earliest = parseISO(dates[0]);
    const latest = parseISO(dates[dates.length - 1]);
    const monthsDiff = Math.abs(differenceInCalendarMonths(latest, earliest));
    const hasMore = distinctMonths.size > 12 || monthsDiff > 12;

    const options: { value: string; label: string; subtitle: string }[] = [
      {
        value: "last-12-months",
        label: "Últimos 12 meses",
        subtitle: "Batizados nos últimos 12 meses",
      },
    ];

    if (hasMore) {
      options.push({
        value: "prev-12-months",
        label: "12 meses anteriores",
        subtitle: "Batizados nos 12 meses anteriores",
      });

      const yearsWithRecords = Array.from(
        new Set(dates.map((d) => parseInt(d.substring(0, 4), 10)))
      ).sort((a, b) => b - a);

      yearsWithRecords.forEach((yr) => {
        options.push({
          value: `year-${yr}`,
          label: `Ano de ${yr}`,
          subtitle: `Batizados em ${yr}`,
        });
      });
    }

    return {
      hasMoreThan12MonthsOfRecords: hasMore,
      retentionFilterOptions: options,
    };
  }, [unitId, dbTick]);

  const retentionPeriod = useMemo(() => {
    if (!hasMoreThan12MonthsOfRecords || retentionFilter === "last-12-months") {
      return undefined;
    }
    if (retentionFilter === "prev-12-months") {
      const today = new Date();
      const endD = subDays(subMonths(today, 12), 1);
      const startD = subMonths(today, 24);
      return {
        startDate: format(startD, "yyyy-MM-dd"),
        endDate: format(endD, "yyyy-MM-dd"),
      };
    }
    if (retentionFilter.startsWith("year-")) {
      const yr = parseInt(retentionFilter.replace("year-", ""), 10);
      return {
        startDate: `${yr}-01-01`,
        endDate: `${yr}-12-31`,
      };
    }
    return undefined;
  }, [hasMoreThan12MonthsOfRecords, retentionFilter]);

  const retentionData = useMemo(() => {
    void dbTick;
    if (!unitId) return null;
    try {
      return getUnitNewMemberRetention(unitId, {
        period: retentionPeriod,
      });
    } catch (err) {
      console.error("Retention error:", err);
      return null;
    }
  }, [unitId, retentionPeriod, dbTick]);

  const filteredRetentionList = useMemo(() => {
    if (!retentionData) return [];
    let list = retentionData.nominalList;
    if (selectedCohortFilter) {
      list = list.filter((m) => m.cohort === selectedCohortFilter.cohort);
    }
    if (retentionStatusFilter === "active") {
      return list.filter((m) => m.isActive);
    }
    if (retentionStatusFilter === "inactive") {
      return list.filter((m) => !m.isActive);
    }
    return list;
  }, [retentionData, retentionStatusFilter, selectedCohortFilter]);

  const openRetentionInfo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!retentionData) return;

    const startFormatted = formatFullDate(retentionData.period.startDate);
    const endFormatted = formatFullDate(retentionData.period.endDate);
    const windowCount = retentionData.activityMeetingsWindow ?? 12;
    const windowText =
      windowCount === 1
        ? "na última reunião sacramental"
        : `nas últimas ${windowCount} reuniões sacramentais`;

    setInfoModalData({
      title: "Retenção de membros novos",
      description: `Acompanha a participação sacramental de membros batizados na janela selecionada:\n\n• Ativos: Membro novo com pelo menos 1 presença registrada ${windowText} pós-batismo.\n• Inativos: Sem presença pós-batismo registrada na janela.\n\nPeríodo analisado: ${startFormatted} a ${endFormatted} (${retentionData.consideredMeetings.count} ${retentionData.consideredMeetings.count === 1 ? "reunião considerada" : "reuniões consideradas"}).`,
    });
  };

  const openAaronicInfo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setInfoModalData({
      title: "Sacerdócio de membros novos",
      description: `Acompanha o avanço no Sacerdócio Aarônico dos homens recém-conversos batizados na janela de retenção:\n\n• Com sacerdócio: Homens ordenados ao Sacerdócio Aarônico.\n• Aguardando sacerdócio: Homens que ainda necessitam receber a ordenação ao sacerdócio.\n\nAtualizado diretamente no cadastro individual do membro (aba Membros).`,
    });
  };

  const openCallingsInfo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setInfoModalData({
      title: "Indicadores de Chamados",
      description: `A ocupação usa o cadastro atual de chamados. A presença dos membros segue o período selecionado.\n\n• Taxa de ocupação: chamados preenchidos sobre o total cadastrado, incluindo funções vinculadas ao bispo ou presidente do ramo.\n• Presentes sem chamado: Membros participantes na sacramental que não possuem nenhum chamado designado.\n• Mais de 1 chamado: Membros que acumulam duas ou mais designações ativas na unidade (excluindo o espelhamento automático do bispo no Quórum de Sacerdotes).`,
    });
  };

  const openFamilyInfo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setInfoModalData({
      title: "Presença por grupos familiares",
      description: `Acompanha a frequência na sacramental dos grupos familiares cadastrados na unidade (integrantes nominais elegíveis):\n\n• Todos participaram (Plena): Todos os integrantes da família participaram de reuniões no período, inclusive em domingos diferentes.\n• Parciais: Apenas parte da família compareceu — foco prioritário para ministração da liderança.\n• Ausentes (0%): Nenhum integrante do lar esteve presente nas reuniões do período.`,
    });
  };

  const { periodSessions, filteredSessions, records, allMembers } = useMemo(() => {
    void dbTick;
    if (!unitId) {
      return {
        periodSessions: [],
        filteredSessions: [],
        records: [],
        allMembers: [],
      };
    }

    const allSessions = db.getAllSessionsForUnit(unitId);
    allSessions.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));

    const filteredByPeriod = allSessions.filter((s) => {
      const d = parseISO(s.sessionDate);
      if (getYear(d) !== year) return false;
      const m = getMonth(d);
      if (periodType === "month") return m === month;
      if (periodType === "quarter") return Math.floor(m / 3) + 1 === quarter;
      return true;
    });

    const completed = getCompletedSessions(filteredByPeriod);
    const allRecords = completed.flatMap((s) => db.getRecordsForSession(s.id));
    const members = db.getMembers(unitId);

    return {
      periodSessions: filteredByPeriod,
      filteredSessions: completed,
      records: allRecords,
      allMembers: members,
    };
  }, [unitId, year, periodType, quarter, month, dbTick]);

  const memberById = useMemo(
    () => new Map(allMembers.map((m) => [m.id, m])),
    [allMembers]
  );

  const unitFamilies = useMemo(() => {
    void dbTick;
    if (!unitId) return [];
    return db.getVisibleFamilies(unitId);
  }, [unitId, dbTick]);

  const { analytics, analyticsError } = useMemo(() => {
    void dbTick;
    void retrySeed;
    if (!unitId) return { analytics: null, analyticsError: null as string | null };

    try {
      let prevYear = year;
      let prevMonth = month;
      let prevQuarter = quarter;
      if (periodType === "month") {
        if (month === 0) {
          prevMonth = 11;
          prevYear -= 1;
        } else {
          prevMonth -= 1;
        }
      } else if (periodType === "quarter") {
        if (quarter === 1) {
          prevQuarter = 4;
          prevYear -= 1;
        } else {
          prevQuarter -= 1;
        }
      } else {
        prevYear -= 1;
      }

      const allSessions = db.getAllSessionsForUnit(unitId);
      const prevFiltered = allSessions.filter((s) => {
        const d = parseISO(s.sessionDate);
        if (getYear(d) !== prevYear) return false;
        const m = getMonth(d);
        if (periodType === "month") return m === prevMonth;
        if (periodType === "quarter") return Math.floor(m / 3) + 1 === prevQuarter;
        return true;
      });

      let startD: Date;
      let endD: Date;
      if (periodType === "month") {
        startD = new Date(year, month, 1);
        endD = new Date(year, month + 1, 0);
      } else if (periodType === "quarter") {
        startD = new Date(year, (quarter - 1) * 3, 1);
        endD = new Date(year, quarter * 3, 0);
      } else {
        startD = new Date(year, 0, 1);
        endD = new Date(year, 11, 31);
      }

      const unit = db.getUnit(unitId);
      const unitGroups = db.getGroupsForUnit(unitId, true);

      const res = getUnitAnalytics(
        filteredSessions,
        prevFiltered,
        allSessions,
        unitId,
        startD,
        endD,
        (id) => db.getRecordsForSession(id),
        allMembers,
        unitGroups,
        unit?.name,
        periodType === "month"
          ? { start: new Date(prevYear, prevMonth, 1), end: new Date(prevYear, prevMonth + 1, 0) }
          : periodType === "quarter"
            ? {
                start: new Date(prevYear, (prevQuarter - 1) * 3, 1),
                end: new Date(prevYear, prevQuarter * 3, 0),
              }
            : { start: new Date(prevYear, 0, 1), end: new Date(prevYear, 11, 31) }
      );
      return { analytics: res, analyticsError: null };
    } catch (err) {
      console.error("Unit analytics error:", err);
      return {
        analytics: null,
        analyticsError: "Não foi possível processar os indicadores da unidade.",
      };
    }
  }, [allMembers, filteredSessions, unitId, year, periodType, quarter, month, dbTick, retrySeed]);

  const meetingBreakdown = analytics?.meetingBreakdown || [];
  const hasMeetingBreakdown = meetingBreakdown.length > 0;

  const stats = analytics?.summary || {
    avg: 0,
    unique: 0,
    count: 0,
    prevAvg: 0,
    avgDiff: null,
  };

  const participationStats = analytics?.retention.participationStats || {
    "Alta constância": [],
    "Constância variável": [],
    "Baixa constância": [],
    "Sem participação recente": [],
  };
  const membersWithoutBase = analytics?.retention.membersWithoutBase || 0;
  const neverAttendedCount = analytics?.retention.neverAttendedCount || 0;

  const constancyCounts: Record<ConstancyBucketKey, number> = {
    "Alta constância": participationStats["Alta constância"].length,
    "Constância variável": participationStats["Constância variável"].length,
    "Baixa constância": participationStats["Baixa constância"].length,
    "Sem participação recente": participationStats["Sem participação recente"].length,
  };
  const totalClassified =
    constancyCounts["Alta constância"] +
    constancyCounts["Constância variável"] +
    constancyCounts["Baixa constância"] +
    constancyCounts["Sem participação recente"];
  const constancyPercentages: Record<ConstancyBucketKey, number> = {
    "Alta constância":
      totalClassified > 0
        ? Math.round((constancyCounts["Alta constância"] / totalClassified) * 100)
        : 0,
    "Constância variável":
      totalClassified > 0
        ? Math.round((constancyCounts["Constância variável"] / totalClassified) * 100)
        : 0,
    "Baixa constância":
      totalClassified > 0
        ? Math.round((constancyCounts["Baixa constância"] / totalClassified) * 100)
        : 0,
    "Sem participação recente":
      totalClassified > 0
        ? Math.round((constancyCounts["Sem participação recente"] / totalClassified) * 100)
        : 0,
  };

  const activePresencesCountArr = analytics?.distribution.activePresencesCountArr || [];
  const zeroPresenceCount = analytics?.distribution.zeroPresenceCount || 0;
  const memberIdsByCount = analytics?.distribution.memberIdsByCount || {};
  const continuityPairs = analytics?.flowPairs || [];
  const naoDefinidoCount = analytics?.groupAttendance.naoDefinidoCount || 0;
  const classifiedPresent = analytics?.groupAttendance.classifiedPresent || 0;
  const orgAverages = analytics?.groupAttendance.orgAverages || [];
  const qualityStats = analytics?.quality || {
    completed: 0,
    noMeeting: 0,
    notRecorded: 0,
    partial: 0,
    avgDifference: "0.0",
    avgDifferencePercent: "0.0",
    manualComparisons: 0,
    manualDifferenceSum: 0,
    manualDifferencePercentSum: 0,
    recordedLocations: 0,
    expectedLocations: 0,
    sessionsWithNominalList: 0,
    sessionsWithManualCount: 0,
    completedSessions: 0,
    sundaysDetail: [],
  };

  const returnedMembers = analytics?.alerts.returnedMembers || [];
  const absent4PlusMembers = analytics?.alerts.absent4PlusMembers || [];
  const dropMembers = analytics?.alerts.dropMembers || [];

  const familySummary = useMemo(() => {
    if (!unitFamilies.length || !filteredSessions.length) return null;
    const memberStats = analytics?.retention.memberStats || {};
    return calculateFamilyAttendanceSummary(unitFamilies, memberStats, allMembers);
  }, [unitFamilies, analytics?.retention.memberStats, allMembers, filteredSessions.length]);

  const totalMembersInFamilies = useMemo(() => {
    return familySummary
      ? familySummary.families.reduce((acc, f) => acc + f.totalFamilyMembers, 0)
      : 0;
  }, [familySummary]);

  const filteredFamiliesList = useMemo(() => {
    if (!familySummary) return [];
    if (selectedFamilyCategory === "all") return familySummary.families;
    return familySummary.families.filter((f) => f.status === selectedFamilyCategory);
  }, [familySummary, selectedFamilyCategory]);

  useEffect(() => {
    setCurrentPairIndex(Math.max(0, continuityPairs.length - 1));
  }, [continuityPairs.length, year, periodType, quarter, month]);

  const aaronicPriesthoodData = useMemo(() => {
    if (!retentionData) {
      return calculateAaronicPriesthoodAnalytics([]);
    }
    return calculateAaronicPriesthoodAnalytics(retentionData.nominalList);
  }, [retentionData]);

  const callingsAnalytics = useMemo(() => {
    void dbTick;
    if (!unitId) {
      return calculateUnitCallingsAnalytics([], [], {}, 0);
    }
    const rawCallings = db.getUnitCallings(unitId);
    return calculateUnitCallingsAnalytics(
      rawCallings,
      allMembers,
      analytics?.retention.memberStats || {},
      stats.unique
    );
  }, [unitId, allMembers, stats.unique, analytics?.retention.memberStats, dbTick]);

  const analyticsComparison = analytics?.comparison;
  const analyticsInsights = analytics?.insights;

  const autoInsights = useMemo(() => {
    const pendingLocations = Math.max(
      0,
      (qualityStats.expectedLocations ?? 0) - (qualityStats.recordedLocations ?? 0)
    );
    return generateUnitInsights({
      pendingLocations,
      hasPendingBannerAbove: pendingLocations > 0,
      observedSundays: stats.count,
      comparison: analyticsComparison,
      periodInsights: analyticsInsights
        ? {
            onlyFirst: analyticsInsights.onlyFirst,
            continuityPercent: analyticsInsights.continuityPercent,
            completeSundaysCount: analyticsInsights.completeSundaysCount,
            activeOnlyFirstCount: analyticsInsights.activeOnlyFirstIds.length,
          }
        : null,
      presentWithoutCallingCount: callingsAnalytics.presentWithoutCallingCount,
    });
  }, [
    qualityStats.expectedLocations,
    qualityStats.recordedLocations,
    stats.count,
    analyticsComparison,
    analyticsInsights,
    callingsAnalytics.presentWithoutCallingCount,
  ]);

  const handleInsightAction = (target: InsightActionTarget) => {
    if (target.type === "tab") {
      setActiveTab(target.tab);
      return;
    }
    switch (target.sheet) {
      case "attention_drop":
        setAttentionCategory("drop");
        break;
      case "attention_absent":
        setAttentionCategory("contact_recent");
        break;
      case "period_only_first":
        if (analytics?.insights) {
          const subtitleMap: Record<string, { text: string; isGreen?: boolean }> = {};
          const firstCounts = analytics.insights.firstHalfCounts ?? {};
          const lastDates = analytics.insights.lastFirstHalfDate ?? {};
          const targetIds = analytics.insights.activeOnlyFirstIds ?? analytics.insights.onlyFirstIds;
          for (const id of targetIds) {
            const count = firstCounts[id];
            const dateStr = lastDates[id];
            if (count !== undefined) {
              const shortD = dateStr ? `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}` : null;
              subtitleMap[id] = {
                text: `${count} ${count === 1 ? "presença" : "presenças"} na 1ª metade${
                  shortD ? ` · Última em ${shortD}` : ""
                }`,
                isGreen: false,
              };
            }
          }
          setSheetData({
            title: "Presentes apenas na 1ª metade",
            memberIds: targetIds,
            subtitleMap,
            infoDescription:
              "Membros ativos que estiveram presentes na 1ª metade dos domingos completos do período, mas não registraram presença na 2ª metade.",
          });
        }
        break;
      case "aaronic_awaiting":
        setAaronicSheetFilter("awaiting");
        setIsAaronicSheetOpen(true);
        break;
      case "callings_unassigned":
        setCallingsSheetFilter("without_calling");
        setIsCallingsSheetOpen(true);
        break;
      case "retention":
        setRetentionSheetView("members");
        setRetentionStatusFilter("all");
        setSelectedCohortFilter(null);
        setIsRetentionSheetOpen(true);
        break;
      case "quality_calendar":
        setActiveTab("quality");
        break;
    }
  };

  const handleOrgClick = (org: (typeof orgAverages)[number]) => {
    const memberIds: string[] = org.memberIds || [];
    const orgMembers = memberIds
      .map((id) => memberById.get(id))
      .filter((m): m is Member => Boolean(m));
    const frequentIds = participationStats["Alta constância"].filter((id) =>
      memberIds.includes(id)
    );

    const dropSet = new Set(dropMembers.map((m) => m.id));
    const absentSet = new Set(absent4PlusMembers.map((m) => m.id));
    const variableSet = new Set(participationStats["Constância variável"]);
    const lowSet = new Set(participationStats["Baixa constância"]);
    const noRecentSet = new Set(participationStats["Sem participação recente"]);

    const attentionIds = memberIds.filter(
      (id) =>
        variableSet.has(id) ||
        lowSet.has(id) ||
        noRecentSet.has(id) ||
        absentSet.has(id) ||
        dropSet.has(id)
    );

    const absentIds = memberIds.filter((id) => absentSet.has(id));
    const percent = org.opportunityCount
      ? Math.round((org.totalPresent / org.opportunityCount) * 100)
      : 0;

    setOrgSheetTab("acompanhar");
    setOrgSheetData({
      orgName: org.originalName,
      totalMembers: orgMembers.length,
      avg: org.avg || 0,
      percent,
      totalPresent: org.totalPresent,
      opportunityCount: org.opportunityCount,
      absentIds,
      frequentIds,
      attentionIds,
    });
  };

  const exportUnitName = useMemo(() => {
    void dbTick;
    if (!unitId) return "Unidade";
    return db.getUnit(unitId)?.name || "Unidade";
  }, [unitId, dbTick]);

  const exportPeriodLabel = useMemo(() => {
    if (periodType === "month") {
      return `${MONTHS[month] || ""} de ${year}`.trim();
    }
    if (periodType === "quarter") {
      return `${quarter}º Trimestre de ${year}`;
    }
    return `${year}`;
  }, [periodType, year, quarter, month]);

  const buildExtendedExportPayloads = useCallback(
    (includeContactInfo: boolean): {
      familySummary: ExportFamilySummary | null;
      callingsSummary: ExportCallingsSummary | null;
      aaronicPriesthood: ExportAaronicPriesthoodSummary | null;
    } => {
      const mappedFamilySummary: ExportFamilySummary | null = familySummary
        ? {
            totalFamilies: familySummary.totalFamilies,
            fullCount: familySummary.plenasCount,
            partialCount: familySummary.parciaisCount,
            absentCount: familySummary.ausentesCount,
            fullPercentage: Math.round(familySummary.plenasPercentage),
            families: familySummary.families.map((f) => ({
              id: f.familyId,
              name: f.familyName,
              status:
                f.status === "plena"
                  ? "full"
                  : f.status === "parcial"
                    ? "partial"
                    : "absent",
              totalMembers: f.totalFamilyMembers,
              presentMembers: f.presentCount,
              attendancePercentage:
                f.totalFamilyMembers > 0
                  ? Math.round((f.presentCount / f.totalFamilyMembers) * 100)
                  : 0,
              absentNames: f.members
                .filter((m) => m.presentCount === 0)
                .map((m) => m.fullName),
            })),
          }
        : null;

      const memberByLowerName = new Map(
        allMembers.map((m) => [m.fullName.trim().toLowerCase(), m])
      );

      const mappedCallingsSummary: ExportCallingsSummary | null =
        callingsAnalytics.totalCallings > 0
          ? {
              totalCallings: callingsAnalytics.totalCallings,
              occupiedCallings: callingsAnalytics.occupiedCallings,
              vacantCallings: callingsAnalytics.vacantCallings,
              occupancyRate: callingsAnalytics.occupancyRate,
              membersWithCallingCount: callingsAnalytics.membersWithCallingCount,
              membersWithMultipleCallingsCount:
                callingsAnalytics.membersWithMultipleCallingsCount,
              presentWithoutCallingCount:
                callingsAnalytics.presentWithoutCallingCount,
              callings: callingsAnalytics.normalizedCallings.map((c) => {
                const matched = c.memberId
                  ? memberById.get(c.memberId)
                  : c.memberName
                    ? memberByLowerName.get(c.memberName.trim().toLowerCase())
                    : undefined;
                const presentCount = matched
                  ? analytics?.retention.memberStats?.[matched.id]?.presentCount ?? 0
                  : 0;
                const memberCallingsCount = matched
                  ? callingsAnalytics.memberCallingsCountById[matched.id] ?? 1
                  : 0;
                const occupied = Boolean(
                  c.memberId || (c.memberName && c.memberName.trim().length > 0)
                );
                return {
                  organization: c.organization,
                  title: c.title,
                  occupied,
                  memberName: matched?.fullName || c.memberName || null,
                  presentCount,
                  memberCallingsCount,
                };
              }),
              multipleCallings: callingsAnalytics.membersWithMultipleCallingsList.map(
                (item) => ({
                  memberName: item.member.fullName,
                  organization: getMemberAttendanceGroup(item.member),
                  callingsText: item.callings.map((c) => c.title).join(", "),
                  presentCount:
                    analytics?.retention.memberStats?.[item.member.id]?.presentCount ?? 0,
                })
              ),
              presentWithoutCalling: callingsAnalytics.presentWithoutCallingList.map(
                (m) => {
                  const statsMem = analytics?.retention.memberStats?.[m.id];
                  return {
                    memberId: m.id,
                    name: m.fullName,
                    organization: getMemberAttendanceGroup(m),
                    presentCount: statsMem?.presentCount ?? 0,
                    eligibleCount:
                      statsMem?.totalEligible ?? analytics?.quality.completed ?? 0,
                    phone:
                      includeContactInfo && m.phone
                        ? formatarTelefoneBrasil(m.phone) || m.phone
                        : undefined,
                  };
                }
              ),
            }
          : null;

      const mappedAaronicPriesthood: ExportAaronicPriesthoodSummary | null =
        aaronicPriesthoodData.totalMen > 0
          ? {
              totalMen: aaronicPriesthoodData.totalMen,
              withPriesthoodCount: aaronicPriesthoodData.withPriesthoodCount,
              withoutPriesthoodCount:
                aaronicPriesthoodData.withoutPriesthoodCount,
              percentage: aaronicPriesthoodData.percentage,
              awaitingList: aaronicPriesthoodData.withoutPriesthoodList.map((m) => ({
                memberId: m.id,
                name: m.fullName,
                baptismDate: formatDisplayDate(getMemberBaptismDate(m)) || "—",
                organization: getMemberAttendanceGroup(m),
              })),
              ordainedList: aaronicPriesthoodData.withPriesthoodList.map((m) => ({
                memberId: m.id,
                name: m.fullName,
                baptismDate: formatDisplayDate(getMemberBaptismDate(m)) || "—",
                ordinationDate:
                  formatDisplayDate(m.aaronicPriesthoodDate) || "—",
                organization: getMemberAttendanceGroup(m),
              })),
            }
          : null;

      return {
        familySummary: mappedFamilySummary,
        callingsSummary: mappedCallingsSummary,
        aaronicPriesthood: mappedAaronicPriesthood,
      };
    },
    [
      familySummary,
      callingsAnalytics,
      aaronicPriesthoodData,
      allMembers,
      memberById,
      analytics,
    ]
  );

  const handleExportExecutivePdf = async () => {
    if (!analytics || !unitId || !allMembers.length) {
      toast.info("Não há dados disponíveis no período selecionado para exportar.");
      return;
    }

    try {
      setIsExportingExecutivePdf(true);

      const { downloadExecutiveReportPdf } = await import("@/lib/export/pdf");
      const { getExecutiveReportData } = await import(
        "@/lib/export/reports/executive-report"
      );
      const extended = buildExtendedExportPayloads(false);

      const reportData = getExecutiveReportData(
        exportUnitName,
        exportPeriodLabel,
        analytics,
        allMembers,
        {
          retention: retentionData,
          familySummary: extended.familySummary,
          callingsSummary: extended.callingsSummary,
          aaronicPriesthood: extended.aaronicPriesthood,
        }
      );

      const fileName = `Relatorio_Executivo_${toSafeExportSlug(exportUnitName)}_${toSafeExportSlug(exportPeriodLabel)}.pdf`;
      await downloadExecutiveReportPdf(reportData, fileName);

      setIsExportMenuOpen(false);
      toast.success("Relatório executivo gerado com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar o relatório. Tente novamente.");
    } finally {
      setIsExportingExecutivePdf(false);
    }
  };

  const handleExportPdf = async (includeContactInfo: boolean) => {
    if (!analytics || !unitId || !allMembers.length) {
      toast.info("Não há dados disponíveis no período selecionado para exportar.");
      return;
    }

    try {
      setIsExportingPdf(true);

      const { downloadUnitReportPdf } = await import("@/lib/export/pdf");
      const { getUnitReportData } = await import("@/lib/export/reports/unit-report");
      const extended = buildExtendedExportPayloads(includeContactInfo);

      const reportData = getUnitReportData(
        exportUnitName,
        exportPeriodLabel,
        analytics,
        allMembers,
        {
          includeContactInfo,
          retention: retentionData,
          familySummary: extended.familySummary,
          callingsSummary: extended.callingsSummary,
          aaronicPriesthood: extended.aaronicPriesthood,
        }
      );

      const fileName = `Relatorio_Analitico_${toSafeExportSlug(exportUnitName)}_${toSafeExportSlug(exportPeriodLabel)}.pdf`;
      await downloadUnitReportPdf(reportData, fileName);

      setIsExportMenuOpen(false);
      toast.success("Relatório analítico gerado com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar o relatório. Tente novamente.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async (includeContactInfo: boolean) => {
    if (!analytics || !unitId || !allMembers.length || !filteredSessions.length) {
      toast.info(
        "Não há reuniões concluídas no período selecionado para gerar a planilha."
      );
      return;
    }

    try {
      setIsExportingExcel(true);

      const { downloadUnitReportExcel, getExcelUnitReportData } = await import(
        "@/lib/export/excel"
      );
      const extended = buildExtendedExportPayloads(includeContactInfo);

      const reportData = getExcelUnitReportData(
        exportUnitName,
        exportPeriodLabel,
        analytics,
        allMembers,
        periodSessions,
        records,
        retentionData,
        {
          includeContactInfo,
          familySummary: extended.familySummary,
          callingsSummary: extended.callingsSummary,
          aaronicPriesthood: extended.aaronicPriesthood,
        }
      );

      const fileName = `Relatorio_Analitico_${toSafeExportSlug(exportUnitName)}_${toSafeExportSlug(exportPeriodLabel)}.xlsx`;
      await downloadUnitReportExcel(reportData, fileName);

      setIsExportMenuOpen(false);
      toast.success("Planilha gerada com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar a planilha. Tente novamente.");
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportOrgPdf = async (
    selectedOrg: ExportOrganizationOption,
    includeContactInfo: boolean
  ) => {
    if (!analytics || !unitId || !allMembers.length) {
      toast.info("Não há dados disponíveis para exportar esta organização.");
      return;
    }

    try {
      setIsExportingPdf(true);

      const { downloadOrganizationReportPdf } = await import("@/lib/export/pdf");
      const { getOrganizationReportData } = await import(
        "@/lib/export/reports/unit-report"
      );

      const reportData = getOrganizationReportData(
        selectedOrg.value,
        exportPeriodLabel,
        analytics,
        allMembers,
        periodSessions,
        records,
        {
          unitName: exportUnitName,
          includeContactInfo,
        }
      );

      if (!reportData) {
        toast.error(
          "Não foram encontrados dados para esta organização no período selecionado."
        );
        return;
      }

      const fileName = `Relatorio_${toSafeExportSlug(selectedOrg.value)}_${toSafeExportSlug(exportPeriodLabel)}.pdf`;
      await downloadOrganizationReportPdf(reportData, fileName);

      setIsExportMenuOpen(false);
      toast.success("Relatório da organização gerado com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar o relatório. Tente novamente.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportOrgExcel = async (
    selectedOrg: ExportOrganizationOption,
    includeContactInfo: boolean
  ) => {
    if (!analytics || !unitId || !allMembers.length || !filteredSessions.length) {
      toast.info(
        "Não há reuniões concluídas no período para gerar a planilha desta organização."
      );
      return;
    }

    try {
      setIsExportingExcel(true);

      const { downloadOrganizationReportExcel } = await import(
        "@/lib/export/excel"
      );
      const { getOrganizationReportData } = await import(
        "@/lib/export/reports/unit-report"
      );

      const reportData = getOrganizationReportData(
        selectedOrg.value,
        exportPeriodLabel,
        analytics,
        allMembers,
        periodSessions,
        records,
        {
          unitName: exportUnitName,
          includeContactInfo,
        }
      );

      if (!reportData) {
        toast.error(
          "Não foram encontrados dados para esta organização no período selecionado."
        );
        return;
      }

      const fileName = `Relatorio_${toSafeExportSlug(selectedOrg.value)}_${toSafeExportSlug(exportPeriodLabel)}.xlsx`;
      await downloadOrganizationReportExcel(reportData, fileName);

      setIsExportMenuOpen(false);
      toast.success("Planilha da organização gerada com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar a planilha. Tente novamente.");
    } finally {
      setIsExportingExcel(false);
    }
  };

  if (analyticsError) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
        <PageHeader
          title="Indicadores da Unidade"
          description="Métricas e indicadores para acompanhar a participação na reunião sacramental da unidade."
          className="py-0"
        />
        <ErrorState
          title="Erro ao calcular indicadores"
          description={analyticsError}
          onRetry={() => setRetrySeed((s) => s + 1)}
        />
      </div>
    );
  }

  const orgBarItems: BarListItem[] = orgAverages
    .filter((o) => o.hasBase)
    .sort(
      (a, b) =>
        TARGET_ORGS.indexOf(a.originalName) - TARGET_ORGS.indexOf(b.originalName)
    )
    .map((org) => {
      const percent = org.opportunityCount
        ? Math.round((org.totalPresent / org.opportunityCount) * 100)
        : 0;
      return {
        key: org.originalName,
        label: ORG_LABELS[org.originalName] || org.originalName,
        value: percent,
        displayValue: `${percent}%`,
        sublabel: (
          <span>
            {org.totalPresent}/{org.opportunityCount} presenças por oportunidade · média{" "}
            {org.avg?.toLocaleString("pt-BR")} por domingo
          </span>
        ),
        trailing: (
          <MaterialSymbol
            name="chevron_right"
            size={18}
            className="text-on-surface-variant"
          />
        ),
        onClick: () => handleOrgClick(org),
        ariaLabel: `Ver detalhes de ${ORG_LABELS[org.originalName] || org.originalName}`,
      };
    });

  const pendingLocationsCount = Math.max(
    0,
    (qualityStats.expectedLocations ?? 0) - (qualityStats.recordedLocations ?? 0)
  );
  const nominalCoveragePct =
    qualityStats.completedSessions > 0
      ? Math.round(
          (qualityStats.sessionsWithNominalList / qualityStats.completedSessions) * 100
        )
      : null;
  const manualCoveragePct =
    qualityStats.completedSessions > 0
      ? Math.round(
          (qualityStats.sessionsWithManualCount / qualityStats.completedSessions) * 100
        )
      : null;

  const transitionKey = `${year}-${periodType}-${quarter}-${month}`;

  return (
    <div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
      <PageHeader
        title="Indicadores da Unidade"
        description="Métricas e indicadores para acompanhar a participação na reunião sacramental da unidade."
        className="py-0"
      />

      {/* Barra de Filtros Unificada */}
      <div className="bg-surface rounded-xl border border-surface-container p-3 sm:p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <Select
            aria-label="Selecionar ano"
            value={year}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
              const next = parseInt(e.target.value, 10);
              startTransition(() => setYear(next));
            }}
            className="w-auto text-sm font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Tipo de período"
            value={periodType}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
              const next = e.target.value as PeriodType;
              startTransition(() => setPeriodType(next));
            }}
            className="w-auto text-sm font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
          >
            <option value="year">Ano Inteiro</option>
            <option value="quarter">Trimestre</option>
            <option value="month">Mês</option>
          </Select>

          {periodType === "quarter" && (
            <div className="flex items-center gap-1 shrink-0">
              <Select
                aria-label="Selecionar trimestre"
                value={quarter}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                  const next = parseInt(e.target.value, 10);
                  startTransition(() => setQuarter(next));
                }}
                className="w-auto text-sm font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
              >
                {QUARTERS.map((q) => (
                  <option key={q.value} value={q.value}>
                    {q.label}
                  </option>
                ))}
              </Select>
              <IconButton
                icon="info"
                onClick={() => setShowQuarterInfo(true)}
                aria-label="Informações dos trimestres"
                title="Informações dos trimestres"
                className="shrink-0"
              />
            </div>
          )}

          {periodType === "month" && (
            <Select
              aria-label="Selecionar mês"
              value={month}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                const next = parseInt(e.target.value, 10);
                startTransition(() => setMonth(next));
              }}
              className="w-auto text-sm font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
            >
              {MONTHS.map((m, i) => (
                <option key={i} value={i}>
                  {m}
                </option>
              ))}
            </Select>
          )}
        </div>

        <SecondaryButton
          iconLeft="download"
          onClick={() => {
            setHasOpenedExportMenu(true);
            setIsExportMenuOpen(true);
          }}
          className="text-sm min-h-11 px-4 font-semibold w-full sm:w-auto shrink-0"
        >
          Exportar
        </SecondaryButton>
      </div>

      {/* Navegação por domínios analíticos */}
      <div className="w-full overflow-x-auto hide-scrollbar">
        <SlidingTabs
          ariaLabel="Seções dos indicadores da unidade"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as UnitTabKey)}
          items={[
            { id: "overview", label: "Visão geral" },
            { id: "frequency", label: "Frequência" },
            { id: "care", label: "Retenção e vínculos" },
            {
              id: "quality",
              label: "Qualidade",
              badge:
                pendingLocationsCount > 0 ? (
                  <StatusChip
                    size="sm"
                    variant="warning"
                    label={String(pendingLocationsCount)}
                  />
                ) : undefined,
            },
          ]}
        />
      </div>

      <div
        className={cn("space-y-3.5 transition-opacity", isPending && "opacity-70")}
        data-period-key={transitionKey}
      >
        {activeTab === "overview" && (
          <>
            <AttendanceOverview
              average={stats.avg}
              distinctMembers={stats.unique}
              observedSundays={stats.count}
              recorded={qualityStats.recordedLocations ?? 0}
              expected={qualityStats.expectedLocations ?? 0}
              pending={pendingLocationsCount}
              coverageUnit="lançamentos esperados"
              comparison={analytics?.comparison}
              qualitySection="#qualidade-registros"
              onOpenQuality={() => setActiveTab("quality")}
            />

            <AutoInsightsBanner insights={autoInsights} onAction={handleInsightAction} />

            {/* Detalhamento por reunião (quando a unidade possuir grupos vinculados) */}
            {hasMeetingBreakdown && (
              <section className="bg-surface rounded-xl border border-surface-container p-4 sm:p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-on-surface">
                    Locais de reunião
                  </h2>
                  <span className="text-xs text-on-surface-variant font-medium">
                    Sede e grupos vinculados
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {meetingBreakdown.map((item) => (
                    <div
                      key={item.id}
                      className="bg-surface-container-low/40 rounded-xl border border-surface-container p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-bold text-on-surface break-words">
                            {item.name}
                          </span>
                          <span className="text-xs font-medium text-on-surface-variant">
                            {item.isMainMeeting ? "Sede da Unidade" : "Grupo Vinculado"}
                          </span>
                        </div>
                        <StatusChip
                          size="sm"
                          variant={item.isMainMeeting ? "primary" : "info"}
                          label={`${item.meetingsCount} ${
                            item.meetingsCount === 1 ? "reunião" : "reuniões"
                          }`}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-outline-variant/20 tabular-nums">
                        <div>
                          <span className="text-xs font-medium text-on-surface-variant block">
                            Média
                          </span>
                          <span className="text-lg font-bold text-on-surface">
                            {item.averageAttendance}
                            <span className="text-xs font-normal text-on-surface-variant ml-1">
                              part.
                            </span>
                          </span>
                        </div>
                        <div>
                          <span className="text-xs font-medium text-on-surface-variant block">
                            Distintos
                          </span>
                          <span className="text-lg font-bold text-on-surface">
                            {item.uniqueParticipants}
                            <span className="text-xs font-normal text-on-surface-variant ml-1">
                              {item.uniqueParticipants === 1 ? "membro" : "membros"}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <FollowUpNowCard
              subtitle="Pessoas em destaque para ministração e apoio da liderança."
              absentCount={absent4PlusMembers.length}
              dropCount={dropMembers.length}
              returnedCount={returnedMembers.length}
              aaronicAwaitingCount={aaronicPriesthoodData.withoutPriesthoodCount}
              onSelectCategory={(cat) => setAttentionCategory(cat)}
              onSelectAaronic={() => {
                setAaronicSheetFilter("awaiting");
                setIsAaronicSheetOpen(true);
              }}
            />
          </>
        )}

        {activeTab === "frequency" && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <ConstancyCard
                subtitle="Regularidade de presença nas reuniões registradas do período"
                sundaysCount={stats.count}
                counts={constancyCounts}
                percentages={constancyPercentages}
                membersWithoutBase={membersWithoutBase}
                neverAttendedCount={neverAttendedCount}
                onSelectBucket={(bucket) =>
                  setSheetData({
                    title: bucket,
                    memberIds: participationStats[bucket],
                    infoDescription:
                      "Classifica membros com base elegível no período: Alta (75%+), Variável (40–74%), Baixa (1–39%) e Sem participação recente (0% no período com histórico prévio).",
                  })
                }
                onOpenInfo={() =>
                  setInfoModalData({
                    title: "Constância no período",
                    description:
                      "Classifica a regularidade de frequência dos membros nas reuniões registradas do período:\n\n• Alta constância: Presença em 75% ou mais das reuniões.\n• Constância variável: Presença entre 40% e 74% das reuniões.\n• Baixa constância: Presença entre 1% e 39% das reuniões.\n• Sem participação recente: Membros sem presença no período que possuíam histórico anterior (membros que nunca registraram presença ficam contabilizados à parte para não distorcer a base ativa).",
                  })
                }
              />

              {continuityPairs.length > 0 ? (
                <MeetingFlowCard
                  pairs={continuityPairs}
                  currentPairIndex={currentPairIndex}
                  onChangeIndex={setCurrentPairIndex}
                  onSelectGroup={(title, memberIds) =>
                    setSheetData({
                      title,
                      memberIds,
                    })
                  }
                />
              ) : (
                <section className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl flex items-center justify-center">
                  <EmptyState
                    icon="repeat"
                    title="Fluxo entre reuniões"
                    description="Disponível quando houver pelo menos duas reuniões sacramentais concluídas no período."
                  />
                </section>
              )}
            </div>

            {analytics?.insights && (
              <PeriodHalvesCard
                both={analytics.insights.both}
                onlyFirst={analytics.insights.onlyFirst}
                onlySecond={analytics.insights.onlySecond}
                firstDates={analytics.insights.firstDates}
                secondDates={analytics.insights.secondDates}
                continuityPercent={analytics.insights.continuityPercent}
                clickable={true}
                onSelectBucket={(bucket: PeriodHalfBucket) => {
                  if (!analytics.insights) return;
                  const title =
                    bucket === "both"
                      ? "Presentes em ambas as metades"
                      : bucket === "onlyFirst"
                        ? "Presentes apenas na 1ª metade"
                        : "Presentes apenas na 2ª metade";
                  const ids =
                    bucket === "both"
                      ? analytics.insights.bothIds
                      : bucket === "onlyFirst"
                        ? analytics.insights.onlyFirstIds
                        : analytics.insights.onlySecondIds;
                  setSheetData({
                    title,
                    memberIds: ids,
                  });
                }}
              />
            )}

            <AttendanceHistogramCard
              activeBuckets={activePresencesCountArr}
              zeroPresenceCount={zeroPresenceCount}
              memberIdsByCount={memberIdsByCount}
              onSelectBucket={(count, ids) =>
                setSheetData({
                  title:
                    count === 0
                      ? "0 reuniões no período"
                      : `${count} ${count === 1 ? "reunião" : "reuniões"} no período`,
                  memberIds: ids,
                })
              }
              onOpenInfo={() =>
                setInfoModalData({
                  title: "Distribuição de presença",
                  description:
                    "Mostra em quantas reuniões elegíveis da unidade cada membro teve presença registrada no período selecionado. A faixa 0× fica separada para preservar a proporção visual entre os participantes.",
                })
              }
            />

            {/* Participação por Organização */}
            <section className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl space-y-3">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h2 className="text-base font-bold text-on-surface">
                    Participação na sacramental por organização
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Toque em uma organização para acompanhar quem precisa de apoio ou mantém alta constância.
                  </p>
                </div>
                <IconButton
                  icon="info"
                  onClick={() =>
                    setInfoModalData({
                      title: "Participação na sacramental por organização",
                      description:
                        "Taxa de presença sacramental por organização. Divide as presenças nominais pelas oportunidades elegíveis em cada domingo. A classificação usa a organização registrada na data, quando disponível.",
                    })
                  }
                  aria-label="Mais informações"
                  title="Mais informações"
                />
              </div>

              {orgBarItems.length === 0 ? (
                <div className="py-6 px-4 text-center rounded-xl bg-surface-container-low/40 border border-surface-container">
                  <MaterialSymbol
                    name="analytics"
                    size={26}
                    className="mx-auto text-on-surface-variant/70 mb-1.5"
                  />
                  <p className="text-sm font-semibold text-on-surface">
                    Nenhum dado para o período
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Não há dados registrados para as organizações no período selecionado.
                  </p>
                </div>
              ) : (
                <BarList items={orgBarItems} maxValue={100} />
              )}

              {classifiedPresent + naoDefinidoCount > 0 && (
                <div className="flex items-center justify-center gap-1.5 text-xs text-on-surface-variant text-center bg-surface-container-low/40 py-2 px-3 rounded-lg border border-surface-container/60 tabular-nums">
                  <MaterialSymbol
                    name="info"
                    size={14}
                    className="text-on-surface-variant/80 shrink-0"
                  />
                  <span>
                    Organização identificada em {classifiedPresent}/
                    {classifiedPresent + naoDefinidoCount} presenças nominais.
                  </span>
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === "care" && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <RetentionIndicatorCard
                id="retention-card"
                totalBaptized={retentionData?.totalBaptized ?? 0}
                activeCount={retentionData?.activeCount ?? 0}
                inactiveCount={retentionData?.inactiveCount ?? 0}
                retentionRate={retentionData?.retentionRate ?? 0}
                cohortsCount={retentionData?.monthlyCohorts.length ?? 0}
                scopeLabel={
                  retentionFilterOptions.find((o) => o.value === retentionFilter)?.label ||
                  "Últimos 12 meses"
                }
                hasFilter={hasMoreThan12MonthsOfRecords}
                filterValue={retentionFilter}
                filterOptions={retentionFilterOptions}
                onFilterChange={(next) => startTransition(() => setRetentionFilter(next))}
                onOpenInfo={openRetentionInfo}
                onOpenDetails={() => {
                  setRetentionSheetView("members");
                  setRetentionStatusFilter("all");
                  setSelectedCohortFilter(null);
                  setIsRetentionSheetOpen(true);
                }}
                onSelectBucket={(bucket) => {
                  setSelectedCohortFilter(null);
                  if (bucket === "months") {
                    setRetentionSheetView("months");
                    setRetentionStatusFilter("all");
                  } else {
                    setRetentionSheetView("members");
                    setRetentionStatusFilter(bucket);
                  }
                  setIsRetentionSheetOpen(true);
                }}
                detailsLabel="Ver membros novos"
              />

              <AaronicPriesthoodCard
                id="aaronic-priesthood-card"
                totalMen={aaronicPriesthoodData.totalMen}
                withPriesthoodCount={aaronicPriesthoodData.withPriesthoodCount}
                withoutPriesthoodCount={aaronicPriesthoodData.withoutPriesthoodCount}
                percentage={aaronicPriesthoodData.percentage}
                scopeLabel={
                  retentionFilterOptions.find((o) => o.value === retentionFilter)?.label ||
                  "Últimos 12 meses"
                }
                onOpenInfo={openAaronicInfo}
                onOpenDetails={() => {
                  setAaronicSheetFilter("all");
                  setIsAaronicSheetOpen(true);
                }}
                onSelectBucket={(bucket) => {
                  setAaronicSheetFilter(bucket);
                  setIsAaronicSheetOpen(true);
                }}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <FamilyAttendanceCard
                id="family-attendance-card"
                hasRegisteredFamilies={unitFamilies.length > 0}
                totalFamilies={familySummary?.totalFamilies ?? 0}
                totalMembersInFamilies={totalMembersInFamilies}
                plenasCount={familySummary?.plenasCount ?? 0}
                parciaisCount={familySummary?.parciaisCount ?? 0}
                ausentesCount={familySummary?.ausentesCount ?? 0}
                plenasPercentage={familySummary?.plenasPercentage ?? 0}
                emptyHref="/unidade/membros/familias"
                emptyHrefLabel="Ir para Gestão de Famílias"
                onOpenInfo={openFamilyInfo}
                onOpenCategory={(category) => {
                  setSelectedFamilyCategory(category);
                  setIsFamilySheetOpen(true);
                }}
              />

              <UnitCallingsCard
                id="unit-callings-card"
                title="Chamados da Unidade"
                totalCallings={callingsAnalytics.totalCallings}
                occupiedCallings={callingsAnalytics.occupiedCallings}
                vacantCallings={callingsAnalytics.vacantCallings}
                occupancyRate={callingsAnalytics.occupancyRate}
                presentWithoutCallingCount={callingsAnalytics.presentWithoutCallingCount}
                membersWithCallingCount={callingsAnalytics.membersWithCallingCount}
                membersWithMultipleCallingsCount={
                  callingsAnalytics.membersWithMultipleCallingsCount
                }
                unmatchedOccupiedCallingsCount={callingsAnalytics.unmatchedOccupiedCallingsCount}
                onOpenInfo={openCallingsInfo}
                onOpenDetails={() => {
                  setCallingsSheetFilter("all");
                  setIsCallingsSheetOpen(true);
                }}
                onSelectFilter={(filter) => {
                  setCallingsSheetFilter(filter);
                  setIsCallingsSheetOpen(true);
                }}
                detailsLabel="Gerenciar e ver detalhes"
              />
            </div>
          </>
        )}

        {activeTab === "quality" && (
          <section
            id="qualidade-registros"
            className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl space-y-3.5"
          >
            <div className="flex justify-between items-start gap-2">
              <div>
                <h2 className="text-base font-bold text-on-surface">
                  Qualidade e cobertura dos registros
                </h2>
                <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                  {(qualityStats.expectedLocations ?? 0) > 0
                    ? `${qualityStats.recordedLocations ?? 0}/${qualityStats.expectedLocations ?? 0} lançamentos resolvidos (${Math.round(
                        ((qualityStats.recordedLocations ?? 0) / (qualityStats.expectedLocations ?? 1)) * 100
                      )}%)`
                    : "Aderência dos lançamentos dominicais da unidade"}
                </p>
              </div>
              <IconButton
                icon="info"
                onClick={() => setShowQualityInfo(true)}
                aria-label="Mais informações"
                title="Mais informações"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <MetricCard
                label="Registradas"
                value={`${qualityStats.completed}`}
                description={qualityStats.completed === 1 ? "reunião" : "reuniões"}
                valueClassName="text-sm sm:text-base font-semibold tabular-nums"
              />
              <MetricCard
                label="Sem reunião"
                value={`${qualityStats.noMeeting}`}
                description={qualityStats.noMeeting === 1 ? "domingo" : "domingos"}
                valueClassName="text-sm sm:text-base font-semibold tabular-nums"
              />
              <MetricCard
                label="Não registradas"
                value={`${qualityStats.notRecorded}`}
                description={qualityStats.notRecorded === 1 ? "domingo" : "domingos"}
                valueClassName={cn(
                  "text-sm sm:text-base font-semibold tabular-nums",
                  qualityStats.notRecorded > 0 ? "text-warning-deep" : "text-on-surface"
                )}
              />
              <MetricCard
                label="Diferença na contagem"
                value={
                  qualityStats.manualComparisons
                    ? `${qualityStats.avgDifference.replace(".", ",")} (${(qualityStats.avgDifferencePercent ?? "0.0").replace(".", ",")}%)`
                    : "—"
                }
                description="pessoas / reunião"
                valueClassName="text-sm sm:text-base font-semibold tabular-nums"
              />
            </div>

            {qualityStats.completedSessions > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-surface-container bg-surface-container-low/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-on-surface tabular-nums">
                    <span>Cobertura de lista nominal</span>
                    <span>
                      {qualityStats.sessionsWithNominalList}/{qualityStats.completedSessions} ({nominalCoveragePct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${nominalCoveragePct ?? 0}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-surface-container bg-surface-container-low/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-on-surface tabular-nums">
                    <span>Aderência à contagem manual</span>
                    <span>
                      {qualityStats.sessionsWithManualCount}/{qualityStats.completedSessions} ({manualCoveragePct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full bg-success rounded-full"
                      style={{ width: `${manualCoveragePct ?? 0}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            <CoverageCalendar
              units={[
                {
                  id: unitId ?? "sede",
                  name: "Sede e grupos vinculados",
                  days: qualityStats.sundaysDetail,
                },
              ]}
            />
          </section>
        )}
      </div>

      {/* ============================================================== */}
      {/* BOTTOM SHEETS DE DETALHAMENTO                                  */}
      {/* ============================================================== */}

      <AppBottomSheet
        title="Trimestres"
        isOpen={showQuarterInfo}
        onClose={() => setShowQuarterInfo(false)}
        actions={<PrimaryButton onClick={() => setShowQuarterInfo(false)}>Entendi</PrimaryButton>}
      >
        <div className="mb-4">
          <div className="w-12 h-12 bg-primary-container text-on-primary-container rounded-full flex items-center justify-center">
            <MaterialSymbol name="calendar_month" size={24} />
          </div>
        </div>
        <div className="space-y-4">
          {QUARTERS.map((q) => (
            <div
              key={q.value}
              className="flex justify-between items-center py-2 border-b border-surface-container last:border-0"
            >
              <span className="font-medium text-on-surface">{q.label}</span>
              <span className="text-on-surface-variant">{q.desc}</span>
            </div>
          ))}
        </div>
      </AppBottomSheet>

      <AppBottomSheet
        title="Qualidade dos Registros"
        isOpen={showQualityInfo}
        onClose={() => setShowQualityInfo(false)}
        actions={<PrimaryButton onClick={() => setShowQualityInfo(false)}>Entendi</PrimaryButton>}
      >
        <div className="space-y-4">
          <div className="py-2 border-b border-surface-container">
            <span className="font-medium text-on-surface block mb-1">
              Domingos sem reunião
            </span>
            <span className="text-on-surface-variant text-sm">
              Domingos no período em que as reuniões foram canceladas (ex: Conferência de Estaca).
            </span>
          </div>
          <div className="py-2 border-b border-surface-container">
            <span className="font-medium text-on-surface block mb-1">
              Frequências não registradas
            </span>
            <span className="text-on-surface-variant text-sm">
              Domingos esperados sem lançamento de frequência e sem registro de &apos;sem reunião&apos;.
            </span>
          </div>
        </div>
      </AppBottomSheet>

      {!!orgSheetData && (
        <AppBottomSheet
          title={ORG_LABELS[orgSheetData.orgName] || orgSheetData.orgName}
          subtitle={`${orgSheetData.totalPresent}/${orgSheetData.opportunityCount} presenças elegíveis (${orgSheetData.percent}%) · média ${Math.round(orgSheetData.avg)}/dom.`}
          isOpen={!!orgSheetData}
          onClose={() => setOrgSheetData(null)}
        >
          <div className="space-y-4">
            {orgSheetData.absentIds.length > 0 && (
              <div className="bg-error-container/30 border border-error-border/60 p-3.5 rounded-xl flex items-start gap-3">
                <MaterialSymbol
                  name="error"
                  className="text-on-error-container mt-0.5 shrink-0"
                  size={20}
                />
                <div>
                  <h4 className="text-sm font-bold text-on-error-container">
                    Sem presença recente
                  </h4>
                  <p className="text-xs text-on-error-container mt-0.5 leading-relaxed">
                    {orgSheetData.absentIds.length}{" "}
                    {orgSheetData.absentIds.length === 1 ? "membro" : "membros"} desta
                    organização{" "}
                    {orgSheetData.absentIds.length === 1 ? "está" : "estão"} sem presença
                    registrada nas reuniões sacramentais mais recentes.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pb-1">
              <FilterChip
                label={`Para acompanhar (${orgSheetData.attentionIds.length})`}
                isSelected={orgSheetTab === "acompanhar"}
                onClick={() => setOrgSheetTab("acompanhar")}
              />
              <FilterChip
                label={`Alta constância (${orgSheetData.frequentIds.length})`}
                isSelected={orgSheetTab === "constancia"}
                onClick={() => setOrgSheetTab("constancia")}
              />
            </div>

            {orgSheetTab === "acompanhar" && (
              <div>
                {orgSheetData.attentionIds.length === 0 ? (
                  <p className="text-sm text-on-surface-variant italic py-6 text-center">
                    Nenhum membro nesta situação no momento.
                  </p>
                ) : (
                  <div className="divide-y divide-surface-container/40">
                    {orgSheetData.attentionIds.map((id) => {
                      const m = memberById.get(id);
                      if (!m) return null;
                      let statusText = "Atenção necessária";
                      let statusColor = "text-warning-deep";
                      if (dropMembers.some((mem) => mem.id === id)) {
                        statusText = "↓ Redução recente";
                        statusColor = "text-warning-deep";
                      } else if (
                        participationStats["Sem participação recente"]?.includes(id) ||
                        absent4PlusMembers.some((mem) => mem.id === id)
                      ) {
                        statusText = "Sem participação recente";
                        statusColor = "text-error";
                      } else if (participationStats["Baixa constância"]?.includes(id)) {
                        statusText = "Baixa constância";
                        statusColor = "text-warning-deep";
                      } else if (participationStats["Constância variável"]?.includes(id)) {
                        statusText = "Constância variável";
                        statusColor = "text-primary";
                      }

                      const memStats = analytics?.retention.memberStats?.[m.id];
                      const presencesStr = memStats
                        ? `${memStats.presentCount} de ${memStats.totalEligible} domingos`
                        : null;

                      return (
                        <SheetMemberRow
                          key={m.id}
                          name={m.fullName}
                          subtitle={getMemberAttendanceGroup(m)}
                          metricText={
                            presencesStr ? `${statusText} · ${presencesStr}` : statusText
                          }
                          metricColor={statusColor}
                          phone={m.phone}
                          onClick={() => setSelectedMemberForProfile(m)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {orgSheetTab === "constancia" && (
              <div>
                {orgSheetData.frequentIds.length === 0 ? (
                  <p className="text-sm text-on-surface-variant italic py-6 text-center">
                    Nenhum membro classificado nesta categoria.
                  </p>
                ) : (
                  <div className="divide-y divide-surface-container/40">
                    {orgSheetData.frequentIds.map((id) => {
                      const m = memberById.get(id);
                      if (!m) return null;
                      const memStats = analytics?.retention.memberStats?.[m.id];
                      const presencesStr = memStats
                        ? `${memStats.presentCount} de ${memStats.totalEligible} domingos`
                        : "Alta constância no período";
                      return (
                        <SheetMemberRow
                          key={m.id}
                          name={m.fullName}
                          subtitle={getMemberAttendanceGroup(m)}
                          metricText={presencesStr}
                          metricColor="text-success"
                          phone={m.phone}
                          onClick={() => setSelectedMemberForProfile(m)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </AppBottomSheet>
      )}

      {!!sheetData && (
        <AppBottomSheet
          title={sheetData.title || "Detalhes"}
          subtitle={sheetData.infoDescription}
          isOpen={!!sheetData}
          onClose={() => setSheetData(null)}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-surface-container/60">
              <p className="text-xs sm:text-sm text-on-surface-variant font-medium tabular-nums">
                {sheetData.memberIds.length}{" "}
                {sheetData.memberIds.length === 1 ? "membro" : "membros"}
              </p>
              {sheetData.infoDescription && (
                <button
                  type="button"
                  onClick={() =>
                    setInfoModalData({
                      title: sheetData.title,
                      description: sheetData.infoDescription!,
                    })
                  }
                  className="min-h-11 text-xs text-primary font-medium flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <MaterialSymbol name="info" size={15} />
                  Regras e critérios
                </button>
              )}
            </div>

            <div className="divide-y divide-surface-container/40">
              {sheetData.memberIds.length === 0 ? (
                <p className="text-on-surface-variant text-center py-8">
                  Nenhum membro nesta lista.
                </p>
              ) : (
                sheetData.memberIds.map((id) => {
                  const member = memberById.get(id);
                  if (!member) return null;
                  const subtitle = sheetData.subtitleMap?.[id];

                  let statsText = subtitle?.text;
                  let statsColor = subtitle?.isGreen ? "text-success" : "text-error";

                  if (
                    [
                      "Alta constância",
                      "Constância variável",
                      "Baixa constância",
                      "Sem participação recente",
                    ].includes(sheetData.title)
                  ) {
                    const memStats = analytics?.retention.memberStats?.[member.id];
                    if (memStats) {
                      statsText = `${memStats.presentCount} de ${memStats.totalEligible} domingos`;
                      if (sheetData.title === "Alta constância") statsColor = "text-success";
                      else if (sheetData.title === "Constância variável") statsColor = "text-primary";
                      else if (sheetData.title === "Baixa constância")
                        statsColor = "text-warning-deep";
                      else if (sheetData.title === "Sem participação recente")
                        statsColor = "text-error";
                    }
                  }

                  return (
                    <SheetMemberRow
                      key={id}
                      name={member.fullName}
                      subtitle={getMemberAttendanceGroup(member)}
                      metricText={statsText}
                      metricColor={statsColor}
                      phone={member.phone}
                      onClick={() => setSelectedMemberForProfile(member)}
                    />
                  );
                })
              )}
            </div>
          </div>
        </AppBottomSheet>
      )}

      {attentionCategory !== null && (
        <AttentionMembersSheet
          mode="nominal"
          category={attentionCategory}
          onChangeCategory={(cat) => setAttentionCategory(cat)}
          onClose={() => setAttentionCategory(null)}
          absentMembers={absent4PlusMembers}
          dropMembers={dropMembers}
          returnedMembers={returnedMembers}
          onSelectMember={(member) => setSelectedMemberForProfile(member)}
        />
      )}

      {isRetentionSheetOpen && (
        <AppBottomSheet
          title="Retenção de membros novos"
          isOpen={isRetentionSheetOpen}
          onClose={() => {
            setIsRetentionSheetOpen(false);
            setSelectedCohortFilter(null);
          }}
        >
          <div className="space-y-3">
            <div className="space-y-2.5 pb-2.5 border-b border-surface-container/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs sm:text-sm text-on-surface-variant font-medium tabular-nums">
                  {retentionData?.totalBaptized || 0}{" "}
                  {retentionData?.totalBaptized === 1
                    ? "membro batizado"
                    : "membros batizados"}{" "}
                  &middot; {retentionData?.activeCount || 0} ativos (
                  {retentionData && retentionData.totalBaptized > 0
                    ? `${retentionData.retentionRate}%`
                    : "—"}
                  )
                </p>
                <button
                  type="button"
                  onClick={openRetentionInfo}
                  className="min-h-11 text-xs text-primary font-medium flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <MaterialSymbol name="info" size={15} />
                  Critério da Estaca
                </button>
              </div>

              {(retentionData && retentionData.totalBaptized > 0) ||
              (retentionData && retentionData.monthlyCohorts.length > 0) ? (
                <div className="flex flex-wrap gap-2 pb-0.5">
                  <FilterChip
                    label={`Todos (${retentionData.totalBaptized})`}
                    isSelected={retentionSheetView === "members" && retentionStatusFilter === "all"}
                    onClick={() => {
                      setRetentionSheetView("members");
                      setRetentionStatusFilter("all");
                    }}
                  />
                  <FilterChip
                    label={`Ativos (${retentionData.activeCount})`}
                    isSelected={retentionSheetView === "members" && retentionStatusFilter === "active"}
                    onClick={() => {
                      setRetentionSheetView("members");
                      setRetentionStatusFilter("active");
                    }}
                  />
                  <FilterChip
                    label={`Inativos (${retentionData.inactiveCount})`}
                    isSelected={
                      retentionSheetView === "members" && retentionStatusFilter === "inactive"
                    }
                    onClick={() => {
                      setRetentionSheetView("members");
                      setRetentionStatusFilter("inactive");
                    }}
                  />
                  {retentionData.monthlyCohorts.length > 0 && (
                    <FilterChip
                      label={`Por mês (${retentionData.monthlyCohorts.length})`}
                      isSelected={retentionSheetView === "months"}
                      onClick={() => {
                        setSelectedCohortFilter(null);
                        setRetentionSheetView("months");
                      }}
                    />
                  )}
                  {selectedCohortFilter && retentionSheetView === "members" && (
                    <FilterChip
                      label={`Batismo: ${selectedCohortFilter.label} ×`}
                      isSelected={true}
                      onClick={() => setSelectedCohortFilter(null)}
                    />
                  )}
                </div>
              ) : null}
            </div>

            {retentionSheetView === "months" ? (
              retentionData && retentionData.monthlyCohorts.length > 0 ? (
                <MonthlyCohorts
                  cohorts={retentionData.monthlyCohorts}
                  defaultOpenMatrix={true}
                  onSelectCohort={(cohort) => {
                    setSelectedCohortFilter(cohort);
                    setRetentionStatusFilter("all");
                    setRetentionSheetView("members");
                  }}
                />
              ) : (
                <div className="py-10 text-center text-on-surface-variant">
                  <MaterialSymbol
                    name="calendar_today"
                    size={36}
                    className="mx-auto text-outline-variant mb-2"
                  />
                  <p className="font-semibold text-sm text-on-surface">
                    Nenhum mês de batismo no período
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Não há batismos registrados na janela selecionada.
                  </p>
                </div>
              )
            ) : (
              <div className="divide-y divide-surface-container/40">
                {filteredRetentionList.length === 0 ? (
                  <div className="py-10 text-center text-on-surface-variant">
                    <MaterialSymbol
                      name="person_search"
                      size={40}
                      className="mx-auto text-outline-variant mb-2"
                    />
                    <p className="font-semibold text-sm text-on-surface">
                      Nenhum membro encontrado
                    </p>
                    <p className="text-xs text-on-surface-variant mt-1">
                      {retentionStatusFilter === "active"
                        ? "Não há membros novos ativos neste período."
                        : retentionStatusFilter === "inactive"
                          ? "Não há membros novos inativos neste período."
                          : "Não há membros novos no período analisado."}
                    </p>
                  </div>
                ) : (
                  filteredRetentionList.map((item) => {
                    const baptismFormatted = formatFullDate(item.baptismDate);
                    const lastPresenceFormatted = item.lastPresenceDate
                      ? formatFullDate(item.lastPresenceDate)
                      : "Sem presença registrada";
                    const mem = memberById.get(item.memberId) || item.member;
                    const memPhone = mem?.phone;

                    return (
                      <SheetMemberRow
                        key={item.memberId}
                        name={item.fullName}
                        subtitle={`Batismo: ${baptismFormatted} • Última presença: ${lastPresenceFormatted}`}
                        badge={
                          <StatusChip
                            label={
                              item.isActive
                                ? "Ativo"
                                : (item.observedEligibleMeetingsCount ??
                                      item.eligibleMeetingsCount) === 0
                                  ? "Sem base nominal"
                                  : "Inativo"
                            }
                            variant={item.isActive ? "success" : "neutral"}
                          />
                        }
                        phone={memPhone}
                        onClick={() => {
                          if (mem) setSelectedMemberForProfile(mem);
                        }}
                      />
                    );
                  })
                )}
              </div>
            )}
          </div>
        </AppBottomSheet>
      )}

      {isAaronicSheetOpen && (
        <AppBottomSheet
          title="Sacerdócio membros novos"
          isOpen={isAaronicSheetOpen}
          onClose={() => setIsAaronicSheetOpen(false)}
        >
          <div className="space-y-4">
            <div className="space-y-2.5 pb-2.5 border-b border-surface-container/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs sm:text-sm text-on-surface-variant font-medium tabular-nums">
                  {aaronicPriesthoodData.totalMen}{" "}
                  {aaronicPriesthoodData.totalMen === 1
                    ? "homem batizado"
                    : "homens batizados"}{" "}
                  &middot; {aaronicPriesthoodData.withPriesthoodCount} com Sacerdócio (
                  {aaronicPriesthoodData.percentage}%)
                </p>
                <button
                  type="button"
                  onClick={openAaronicInfo}
                  className="min-h-11 text-xs text-primary font-medium flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <MaterialSymbol name="info" size={15} />
                  Orientações
                </button>
              </div>

              <div className="flex flex-wrap gap-2 pb-0.5">
                <FilterChip
                  label={`Todos (${aaronicPriesthoodData.totalMen})`}
                  isSelected={aaronicSheetFilter === "all"}
                  onClick={() => setAaronicSheetFilter("all")}
                />
                <FilterChip
                  label={`Com sacerdócio (${aaronicPriesthoodData.withPriesthoodCount})`}
                  isSelected={aaronicSheetFilter === "with"}
                  onClick={() => setAaronicSheetFilter("with")}
                />
                <FilterChip
                  label={`Aguardando (${aaronicPriesthoodData.withoutPriesthoodCount})`}
                  isSelected={aaronicSheetFilter === "awaiting"}
                  onClick={() => setAaronicSheetFilter("awaiting")}
                />
              </div>
            </div>

            <div className="space-y-5">
              {(aaronicSheetFilter === "all" || aaronicSheetFilter === "awaiting") && (
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                    <MaterialSymbol
                      name="schedule"
                      size={18}
                      className="text-warning-deep"
                    />
                    <h4 className="text-sm font-bold text-on-surface">
                      Aguardando Sacerdócio Aarônico ({aaronicPriesthoodData.withoutPriesthoodCount})
                    </h4>
                  </div>

                  {aaronicPriesthoodData.withoutPriesthoodList.length === 0 ? (
                    <p className="text-xs text-on-surface-variant italic py-4 text-center">
                      Nenhum homem novo membro aguardando ordenação no período.
                    </p>
                  ) : (
                    <div className="divide-y divide-surface-container/40">
                      {aaronicPriesthoodData.withoutPriesthoodList.map((m) => {
                        const bDate = getMemberBaptismDate(m);
                        const formattedBDate = bDate
                          ? formatDisplayDate(bDate)
                          : "Data não informada";
                        return (
                          <SheetMemberRow
                            key={m.id}
                            name={m.fullName}
                            subtitle={getMemberAttendanceGroup(m)}
                            metricText={`Batizado em ${formattedBDate}`}
                            metricColor="text-warning-deep"
                            phone={m.phone}
                            onClick={() => setSelectedMemberForProfile(m)}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {(aaronicSheetFilter === "all" || aaronicSheetFilter === "with") && (
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                    <MaterialSymbol
                      name="how_to_reg"
                      size={18}
                      className="text-success"
                    />
                    <h4 className="text-sm font-bold text-on-surface">
                      Receberam o Sacerdócio Aarônico ({aaronicPriesthoodData.withPriesthoodCount})
                    </h4>
                  </div>

                  {aaronicPriesthoodData.withPriesthoodList.length === 0 ? (
                    <p className="text-xs text-on-surface-variant italic py-4 text-center">
                      Nenhum homem novo membro recebeu o Sacerdócio Aarônico ainda no período.
                    </p>
                  ) : (
                  <div className="divide-y divide-surface-container/40">
                    {aaronicPriesthoodData.withPriesthoodList.map((m) => {
                      const bDate = getMemberBaptismDate(m);
                      const formattedBDate = bDate ? formatDisplayDate(bDate) : null;
                      const formattedOrdDate = m.aaronicPriesthoodDate
                        ? formatDisplayDate(m.aaronicPriesthoodDate)
                        : null;

                      const ordText = formattedOrdDate
                        ? `Ordenado em ${formattedOrdDate}${
                            formattedBDate ? ` • Batismo: ${formattedBDate}` : ""
                          }`
                        : `Sacerdócio Aarônico recebido${
                            formattedBDate ? ` • Batismo: ${formattedBDate}` : ""
                          }`;

                      return (
                        <SheetMemberRow
                          key={m.id}
                          name={m.fullName}
                          subtitle={getMemberAttendanceGroup(m)}
                          metricText={ordText}
                          metricColor="text-success"
                          phone={m.phone}
                          onClick={() => setSelectedMemberForProfile(m)}
                        />
                      );
                    })}
                  </div>
                )}
                </div>
              )}
            </div>
          </div>
        </AppBottomSheet>
      )}

      {isCallingsSheetOpen && (
        <AppBottomSheet
          title={`Chamados da Unidade (${callingsAnalytics.occupiedCallings}/${callingsAnalytics.totalCallings})`}
          isOpen={isCallingsSheetOpen}
          onClose={() => setIsCallingsSheetOpen(false)}
        >
          <div className="space-y-4">
            <div className="space-y-2.5 pb-2.5 border-b border-surface-container/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs sm:text-sm text-on-surface-variant font-medium tabular-nums">
                  {callingsAnalytics.membersWithCallingCount}{" "}
                  {callingsAnalytics.membersWithCallingCount === 1
                    ? "membro com chamado"
                    : "membros com chamado"}{" "}
                  &middot; {callingsAnalytics.occupancyRate}% de ocupação
                </p>
                <button
                  type="button"
                  onClick={openCallingsInfo}
                  className="min-h-11 text-xs text-primary font-medium flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <MaterialSymbol name="info" size={15} />
                  Critérios e ordenação
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pb-1.5 pt-0.5">
                <FilterChip
                  label="Todos"
                  isSelected={callingsSheetFilter === "all"}
                  onClick={() => setCallingsSheetFilter("all")}
                />
                <FilterChip
                  label={`Sem chamado (${callingsAnalytics.presentWithoutCallingCount})`}
                  isSelected={callingsSheetFilter === "without_calling"}
                  onClick={() => setCallingsSheetFilter("without_calling")}
                />
                <FilterChip
                  label={`Em aberto (${callingsAnalytics.vacantCallings})`}
                  isSelected={callingsSheetFilter === "vacant"}
                  onClick={() => setCallingsSheetFilter("vacant")}
                />
                <FilterChip
                  label={`Com chamado (${callingsAnalytics.membersWithCallingList.length})`}
                  isSelected={callingsSheetFilter === "with_calling"}
                  onClick={() => setCallingsSheetFilter("with_calling")}
                />
                <FilterChip
                  label={`+1 chamado (${callingsAnalytics.membersWithMultipleCallingsList.length})`}
                  isSelected={callingsSheetFilter === "multiple"}
                  onClick={() => setCallingsSheetFilter("multiple")}
                />
              </div>
            </div>

            <div className="space-y-6">
              {(callingsSheetFilter === "all" || callingsSheetFilter === "vacant") && (
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                    <MaterialSymbol
                      name="work_outline"
                      size={18}
                      className="text-warning-deep"
                    />
                    <h4 className="text-sm font-bold text-on-surface">
                      Chamados em aberto ({callingsAnalytics.vacantCallings})
                    </h4>
                  </div>

                  {callingsAnalytics.vacantCallingsList.length === 0 ? (
                    <p className="text-xs text-on-surface-variant italic py-3 text-center">
                      Nenhuma vaga em aberto cadastrada no momento.
                    </p>
                  ) : (
                    <ul className="divide-y divide-surface-container/40">
                      {callingsAnalytics.vacantCallingsList.map((c) => (
                        <li
                          key={c.id}
                          className="py-2.5 px-1 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-on-surface break-words">
                              {c.title}
                            </p>
                            <p className="text-xs text-on-surface-variant">{c.organization}</p>
                          </div>
                          <StatusChip label="Em aberto" variant="warning" size="sm" />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {(callingsSheetFilter === "all" ||
                callingsSheetFilter === "without_calling") && (
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                    <MaterialSymbol
                      name="person_search"
                      size={18}
                      className="text-warning-deep"
                    />
                    <h4 className="text-sm font-bold text-on-surface">
                      Membros presentes sem chamado designado ({callingsAnalytics.presentWithoutCallingCount})
                    </h4>
                  </div>

                  {callingsAnalytics.presentWithoutCallingList.length === 0 ? (
                    <p className="text-xs text-on-surface-variant italic py-3 text-center">
                      Nenhum membro presente no período sem chamado atribuído.
                    </p>
                  ) : (
                    <div className="divide-y divide-surface-container/40">
                      {callingsAnalytics.presentWithoutCallingList.map((m) => (
                        <SheetMemberRow
                          key={m.id}
                          name={m.fullName}
                          subtitle={getMemberAttendanceGroup(m)}
                          metricText="Sem chamado designado"
                          metricColor="text-warning-deep"
                          phone={m.phone}
                          onClick={() => setSelectedMemberForProfile(m)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(callingsSheetFilter === "all" ||
                callingsSheetFilter === "with_calling") && (
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                    <MaterialSymbol
                      name="assignment_ind"
                      size={18}
                      className="text-primary"
                    />
                    <h4 className="text-sm font-bold text-on-surface">
                      Membros com chamado ({callingsAnalytics.membersWithCallingList.length})
                    </h4>
                  </div>

                  {callingsAnalytics.membersWithCallingList.length === 0 ? (
                    <p className="text-xs text-on-surface-variant italic py-3 text-center">
                      Nenhum chamado atribuído a membros vinculados no momento.
                    </p>
                  ) : (
                    <div className="divide-y divide-surface-container/40">
                      {callingsAnalytics.membersWithCallingList.map(
                        ({ member, callings }) => {
                          const callingsStr = callings
                            .map((c) => `${c.organization} — ${c.title}`)
                            .join(" • ");
                          return (
                            <SheetMemberRow
                              key={member.id}
                              name={member.fullName}
                              subtitle={getMemberAttendanceGroup(member)}
                              metricText={callingsStr}
                              metricColor="text-on-surface-variant"
                              phone={member.phone}
                              onClick={() => setSelectedMemberForProfile(member)}
                            />
                          );
                        }
                      )}
                    </div>
                  )}

                  {callingsAnalytics.unmatchedOccupiedCallingsList.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-outline-variant/40">
                      <p className="text-xs font-semibold text-on-surface-variant mb-2">
                        Chamados preenchidos sem vínculo nominal ({callingsAnalytics.unmatchedOccupiedCallingsList.length})
                      </p>
                      <ul className="divide-y divide-surface-container/40">
                        {callingsAnalytics.unmatchedOccupiedCallingsList.map((c) => (
                          <li
                            key={c.id}
                            className="py-2 px-1 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-on-surface truncate">
                                {c.memberName || "Nome não informado"}
                              </p>
                              <p className="text-xs text-on-surface-variant truncate">
                                {c.organization} — {c.title}
                              </p>
                            </div>
                            <StatusChip size="sm" variant="neutral" label="Sem vínculo" />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {(callingsSheetFilter === "all" || callingsSheetFilter === "multiple") && (
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                    <MaterialSymbol name="layers" size={18} className="text-primary" />
                    <h4 className="text-sm font-bold text-on-surface">
                      Membros com mais de 1 chamado ({callingsAnalytics.membersWithMultipleCallingsList.length})
                    </h4>
                  </div>

                  {callingsAnalytics.membersWithMultipleCallingsList.length === 0 ? (
                    <p className="text-xs text-on-surface-variant italic py-3 text-center">
                      Nenhum membro possui mais de um chamado atribuído (além de vínculos automáticos do bispado).
                    </p>
                  ) : (
                    <div className="divide-y divide-surface-container/40">
                      {callingsAnalytics.membersWithMultipleCallingsList.map(
                        ({ member, callings }) => {
                          const callingsStr = callings
                            .map((c) => `${c.organization} — ${c.title}`)
                            .join(" • ");
                          return (
                            <SheetMemberRow
                              key={member.id}
                              name={member.fullName}
                              subtitle={getMemberAttendanceGroup(member)}
                              badge={
                                <StatusChip
                                  label={`${callings.length} chamados`}
                                  variant="info"
                                />
                              }
                              metricText={callingsStr}
                              metricColor="text-on-surface-variant"
                              phone={member.phone}
                              onClick={() => setSelectedMemberForProfile(member)}
                            />
                          );
                        }
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </AppBottomSheet>
      )}

      {isFamilySheetOpen && (
        <AppBottomSheet
          title="Presença por Grupos Familiares"
          isOpen={isFamilySheetOpen}
          onClose={() => setIsFamilySheetOpen(false)}
        >
          <div className="space-y-4">
            <div className="space-y-2.5 pb-2.5 border-b border-surface-container/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs sm:text-sm text-on-surface-variant font-medium tabular-nums">
                  {familySummary?.totalFamilies || 0}{" "}
                  {familySummary?.totalFamilies === 1
                    ? "grupo familiar cadastrado"
                    : "grupos familiares cadastrados"}{" "}
                  &middot; {familySummary?.plenasPercentage || 0}% todos participaram
                </p>
                <button
                  type="button"
                  onClick={openFamilyInfo}
                  className="min-h-11 text-xs text-primary font-medium flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <MaterialSymbol name="info" size={15} />
                  Critérios
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pb-1.5 pt-0.5">
                <FilterChip
                  label={`Todas (${familySummary?.totalFamilies || 0})`}
                  isSelected={selectedFamilyCategory === "all"}
                  onClick={() => setSelectedFamilyCategory("all")}
                />
                <FilterChip
                  label={`Plenas (${familySummary?.plenasCount || 0})`}
                  isSelected={selectedFamilyCategory === "plena"}
                  onClick={() => setSelectedFamilyCategory("plena")}
                />
                <FilterChip
                  label={`Parciais (${familySummary?.parciaisCount || 0})`}
                  isSelected={selectedFamilyCategory === "parcial"}
                  onClick={() => setSelectedFamilyCategory("parcial")}
                />
                <FilterChip
                  label={`Ausentes (${familySummary?.ausentesCount || 0})`}
                  isSelected={selectedFamilyCategory === "ausente"}
                  onClick={() => setSelectedFamilyCategory("ausente")}
                />
              </div>
            </div>

            <div className="space-y-3">
              {filteredFamiliesList.length === 0 ? (
                <p className="text-on-surface-variant text-center py-8 text-sm">
                  Nenhuma família nesta categoria.
                </p>
              ) : (
                filteredFamiliesList.map((fam) => (
                  <div
                    key={fam.familyId}
                    className="p-3.5 rounded-xl border border-surface-container bg-surface-container-low/30 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-on-surface">
                          {fam.familyName}
                        </h4>
                        <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                          {fam.presentCount} de {fam.totalFamilyMembers}{" "}
                          {fam.totalFamilyMembers === 1
                            ? "membro participou"
                            : "membros participaram"}
                          {fam.averageAttendanceRate !== null &&
                            ` · constância média ${fam.averageAttendanceRate}%`}
                        </p>
                      </div>
                      <StatusChip
                        label={
                          fam.status === "plena"
                            ? "Todos participaram"
                            : fam.status === "parcial"
                              ? "Parcial"
                              : "Ausente"
                        }
                        variant={
                          fam.status === "plena"
                            ? "success"
                            : fam.status === "parcial"
                              ? "info"
                              : "attention"
                        }
                      />
                    </div>

                    <div className="space-y-1 pt-1.5 border-t border-outline-variant/20">
                      {fam.members.map((m) => {
                        const fullMember = memberById.get(m.memberId);
                        const rowBody = (
                          <>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={cn(
                                  "size-2 rounded-full shrink-0",
                                  m.presentCount > 0 ? "bg-success" : "bg-outline-variant/60"
                                )}
                                aria-hidden="true"
                              />
                              <span className="font-medium text-on-surface truncate">
                                {m.fullName}
                              </span>
                              <span className="text-xs text-on-surface-variant shrink-0 bg-surface-container px-1.5 py-0.5 rounded font-normal">
                                {formatFamilyRole(m.role)}
                              </span>
                            </div>
                            <span
                              className={cn(
                                "font-medium shrink-0 ml-2 tabular-nums",
                                m.presentCount > 0
                                  ? "text-on-surface"
                                  : "text-on-surface-variant"
                              )}
                            >
                              {m.presentCount}{" "}
                              {m.presentCount === 1 ? "presença" : "presenças"}
                            </span>
                          </>
                        );

                        return fullMember ? (
                          <button
                            key={m.memberId}
                            type="button"
                            onClick={() => setSelectedMemberForProfile(fullMember)}
                            className="w-full min-h-[44px] flex items-center justify-between text-xs py-1.5 px-2 rounded-lg hover:bg-surface-container-low transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            {rowBody}
                          </button>
                        ) : (
                          <div
                            key={m.memberId}
                            className="min-h-[36px] flex items-center justify-between text-xs py-1 px-2"
                          >
                            {rowBody}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </AppBottomSheet>
      )}

      {!!infoModalData && (
        <AppBottomSheet
          title={infoModalData.title || "Informações"}
          isOpen={!!infoModalData}
          onClose={() => setInfoModalData(null)}
          actions={<PrimaryButton onClick={() => setInfoModalData(null)}>Entendi</PrimaryButton>}
        >
          <p className="text-on-surface-variant whitespace-pre-wrap text-sm leading-relaxed">
            {infoModalData.description}
          </p>

          {infoModalData.link && (
            <a
              href={infoModalData.link}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 text-primary font-medium hover:underline"
            >
              <MaterialSymbol name="open_in_new" className="text-[18px]" />
              {infoModalData.linkLabel || "Acessar link"}
            </a>
          )}
        </AppBottomSheet>
      )}

      {(hasOpenedExportMenu || isExportMenuOpen) && (
        <ExportUnitIndicatorsSheet
          isOpen={isExportMenuOpen}
          onClose={() => !isAnyExporting && setIsExportMenuOpen(false)}
          periodLabel={exportPeriodLabel}
          unitName={exportUnitName}
          organizations={ORGANIZATION_OPTIONS}
          isExportingExecutivePdf={isExportingExecutivePdf}
          isExportingPdf={isExportingPdf}
          isExportingExcel={isExportingExcel}
          onExportExecutivePdf={handleExportExecutivePdf}
          onExportUnitPdf={handleExportPdf}
          onExportUnitExcel={handleExportExcel}
          onExportOrgPdf={handleExportOrgPdf}
          onExportOrgExcel={handleExportOrgExcel}
        />
      )}

      {selectedMemberForProfile && (
        <MemberProfileSheet
          member={selectedMemberForProfile}
          onClose={() => setSelectedMemberForProfile(null)}
          user={user}
        />
      )}
    </div>
  );
}
