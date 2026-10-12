"use client";
import { useAuth } from "@/components/auth-provider";
import { db } from "@/lib/storage";
import {
  isNoMeeting,
  isCompleted,
  calculateManualComparison,
  getCompletedSessions,
} from "@/lib/analytics/core";
import { getPastSundaysInRange, formatLocalDate } from "@/lib/attendance-utils";
import { cn, getMemberAttendanceGroup } from "@/lib/utils";
import { useEffect, useState, useMemo, useCallback } from "react";
import React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  format,
  parseISO,
  isSameMonth,
  subMonths,
  getYear,
  getMonth,
  differenceInDays,
  differenceInCalendarMonths,
} from "date-fns";
import {
  MaterialSymbol,
  Card,
  InsightCard,
  SectionCard,
  PrimaryButton,
  SecondaryButton,
  TextButton,
  MemberListItem,
  SheetMemberRow,
  AppBottomSheet,
  AppDialog,
  StatusChip,
  FilterChip,
  ContactActionButton,
  PageHeader,
  SectionHeader,
  FadeIn,
  SlideUp,
  EmptyState,
  SkeletonPage,
  Select,
  IconButton,
  MetricCard,
  toast,
} from "@/components/design-system";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  animate,
} from "motion/react";
import dynamic from "next/dynamic";

const AttendanceTrendChart = dynamic(
  () => import("@/components/unit/AttendanceTrendChart"),
  {
    ssr: false,
    loading: () => (
      <div className="h-64 sm:h-72 w-full flex items-center justify-center bg-surface-container-low/30 rounded-xl animate-pulse">
        <div className="flex flex-col items-center gap-2 text-on-surface-variant/60">
          <span className="material-symbols-outlined text-3xl animate-spin text-primary">progress_activity</span>
          <span className="text-xs font-medium">Carregando gráfico...</span>
        </div>
      </div>
    ),
  }
);

const MemberProfileSheet = dynamic(
  () => import("@/components/MemberProfileSheet").then((m) => m.MemberProfileSheet),
  { ssr: false }
);

import { getUnitAnalytics } from "@/lib/analytics/unit-metrics";
import {
  getUnitNewMemberRetention,
  getMemberBaptismDate,
} from "@/lib/analytics/new-member-retention";
import type { Member, UnitCalling, UnitFamily } from "@/lib/types";
import {
  calculateFamilyAttendanceSummary,
  formatFamilyRole,
  type FamilyAttendanceStatus,
} from "@/lib/analytics/family-attendance";
import type { SundayStatusItem } from "@/lib/analytics/unit-metrics";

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
  { label: "Quórum de Élderes", value: "Quórum de élderes" }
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
type ChartSeries = "Total" | "Membros" | "Visitantes" | "Transmissão";

function formatDate(dateStr: string) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  return parts.length >= 3 ? `${parts[2]}/${parts[1]}` : dateStr;
}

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

function AnimatedNumber({
  value,
  suffix = "",
  className,
  disable = false,
}: {
  value: number | string;
  suffix?: string;
  className?: string;
  disable?: boolean;
}) {
  const numValue = typeof value === "string" ? parseFloat(value) || 0 : value;
  const isString = typeof value === "string" && isNaN(parseFloat(value));

  const count = useMotionValue(0);
  const rounded = useTransform(count, (latest) => Math.round(latest) + suffix);

  useEffect(() => {
    const animation = animate(count, numValue, {
      duration: 1.2,
      ease: "easeOut",
    });
    return animation.stop;
  }, [numValue, count]);

  if (disable || isString) {
    return (
      <span className={className}>
        {value}
        {suffix}
      </span>
    );
  }

  return <motion.span className={className}>{rounded}</motion.span>;
}

export default function DadosUnidadeClient() {
  const router = useRouter();
  const { user } = useAuth();

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const currentQuarter = Math.floor(currentMonth / 3) + 1;

  const [year, setYear] = useState<number>(currentYear);
  const [periodType, setPeriodType] = useState<PeriodType>("quarter");
  const [quarter, setQuarter] = useState<number>(currentQuarter);
  const [month, setMonth] = useState<number>(currentMonth);
  const [activeSeries, setActiveSeries] = useState<ChartSeries>("Total");
  const [showQuarterInfo, setShowQuarterInfo] = useState(false);
  const [showQualityInfo, setShowQualityInfo] = useState(false);
  const [infoModalData, setInfoModalData] = useState<{
    title: string;
    description: string;
    link?: string;
    linkLabel?: string;
  } | null>(null);
  const [isHealthSheetOpen, setIsHealthSheetOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isOrgSelectionMenuOpen, setIsOrgSelectionMenuOpen] = useState(false);
  const [isOrgFormatMenuOpen, setIsOrgFormatMenuOpen] = useState(false);
  const [selectedOrgForExport, setSelectedOrgForExport] = useState<{label: string, value: string} | null>(null);
  const [isExportingExecutivePdf, setIsExportingExecutivePdf] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const isAnyExporting = isExportingExecutivePdf || isExportingPdf || isExportingExcel;
  type AttentionCategory = "contact_recent" | "drop" | "returned" | null;
  const [attentionCategory, setAttentionCategory] =
    useState<AttentionCategory>(null);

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
    absentIds: string[];
    frequentIds: string[];
    attentionIds: string[];
  } | null>(null);
  const [orgSheetTab, setOrgSheetTab] = useState<"reducao" | "constancia">(
    "reducao",
  );
  const [selectedMemberForProfile, setSelectedMemberForProfile] = useState<Member | null>(null);

  const unitId = user?.unitId;

  const availableYears = useMemo(() => {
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
  }, [unitId, currentYear]);

  // Retenção de membros novos
  const [isRetentionSheetOpen, setIsRetentionSheetOpen] = useState(false);
  const [retentionFilter, setRetentionFilter] = useState<string>("last-12-months");
  const [retentionStatusFilter, setRetentionStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Membros novos com Sacerdócio Aarônico
  const [isAaronicSheetOpen, setIsAaronicSheetOpen] = useState(false);

  // Chamados da Unidade
  const [isCallingsSheetOpen, setIsCallingsSheetOpen] = useState(false);
  const [callingsSheetFilter, setCallingsSheetFilter] = useState<"all" | "without_calling" | "with_calling" | "multiple">("all");

  // Presença por Núcleos Familiares
  const [isFamilySheetOpen, setIsFamilySheetOpen] = useState(false);
  const [selectedFamilyCategory, setSelectedFamilyCategory] = useState<FamilyAttendanceStatus | "all">("all");

  // Distribuição de presença - expandir faixas
  const [isPresencesExpanded, setIsPresencesExpanded] = useState(false);

  // O filtro próprio de retenção só aparece quando existir mais de 12 meses completos de registros
  const { hasMoreThan12MonthsOfRecords, retentionFilterOptions } = useMemo(() => {
    if (!unitId) return { hasMoreThan12MonthsOfRecords: false, retentionFilterOptions: [] };

    const allSessions = db.getAllSessionsForUnit(unitId);
    const completed = allSessions.filter(isCompleted);
    const dates = completed
      .map((s) => s.sessionDate)
      .filter(Boolean)
      .sort();

    if (dates.length === 0) {
      return { hasMoreThan12MonthsOfRecords: false, retentionFilterOptions: [] };
    }

    const distinctMonths = new Set(dates.map((d) => d.substring(0, 7)));
    const earliest = parseISO(dates[0]);
    const latest = parseISO(dates[dates.length - 1]);
    const monthsDiff = Math.abs(differenceInCalendarMonths(latest, earliest));

    // Mais de 12 meses completos de registros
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
  }, [unitId]);

  const selectedRetentionOption = useMemo(() => {
    return (
      retentionFilterOptions.find((opt) => opt.value === retentionFilter) ||
      retentionFilterOptions[0]
    );
  }, [retentionFilterOptions, retentionFilter]);

  const retentionPeriod = useMemo(() => {
    if (!hasMoreThan12MonthsOfRecords || retentionFilter === "last-12-months") {
      return undefined;
    }
    if (retentionFilter === "prev-12-months") {
      const today = new Date();
      const endD = subMonths(today, 12);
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
    if (!unitId) return null;
    return getUnitNewMemberRetention(unitId, {
      period: retentionPeriod,
    });
  }, [unitId, retentionPeriod]);

  const filteredRetentionList = useMemo(() => {
    if (!retentionData) return [];
    if (retentionStatusFilter === "active") {
      return retentionData.nominalList.filter((m) => m.isActive);
    }
    if (retentionStatusFilter === "inactive") {
      return retentionData.nominalList.filter((m) => !m.isActive);
    }
    return retentionData.nominalList;
  }, [retentionData, retentionStatusFilter]);

  const openRetentionInfo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!retentionData) return;

    const startFormatted = formatFullDate(retentionData.period.startDate);
    const endFormatted = formatFullDate(retentionData.period.endDate);

    setInfoModalData({
      title: "Retenção de membros novos",
      description: `Acompanha a participação sacramental de membros batizados nos últimos 12 meses:\n\n• Ativos: Membro novo com pelo menos 1 presença registrada nas reuniões recentes realizadas após o batismo.\n• Inativos: Membro novo sem presença registrada nas reuniões recentes pós-batismo.\n\nPeríodo analisado: ${startFormatted} a ${endFormatted} (${retentionData.consideredMeetings.count} ${retentionData.consideredMeetings.count === 1 ? "reunião considerada" : "reuniões consideradas"}).`,
    });
  };

  const openAaronicInfo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setInfoModalData({
      title: "Sacerdócio de membros novos",
      description: `Acompanha o avanço no Sacerdócio Aarônico dos homens recém-conversos batizados no último ano:\n\n• Com sacerdócio: Homens ordenados ao Sacerdócio Aarônico.\n• Aguardando sacerdócio: Homens que ainda necessitam receber a ordenação ao sacerdócio.\n\nAtualizado diretamente no cadastro individual do membro (aba Membros).`,
    });
  };

  const openCallingsInfo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setInfoModalData({
      title: "Indicadores de Chamados",
      description: `Apresenta o panorama geral e a ocupação dos chamados em relação à participação dos membros no período:\n\n• Taxa de Ocupação: Proporção entre chamados preenchidos e o total de chamados da unidade.\n• Presentes sem chamado: Membros participantes na sacramental que não possuem nenhum chamado designado.\n• Mais de 1 chamado: Membros que acumulam duas ou mais designações ativas na unidade.\n\nA lista é ordenada por frequência e organização para apoiar as decisões do bispado.`,
    });
  };

  const openFamilyInfo = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setInfoModalData({
      title: "Presença por grupos familiares",
      description: `Acompanha a frequência na sacramental dos grupos familiares cadastrados na unidade:\n\n• Plenas (100%): Todos os integrantes da família participaram de reuniões no período.\n• Parciais: Apenas parte da família compareceu — foco prioritário para ministração da liderança.\n• Ausentes (0%): Nenhum integrante do lar esteve presente nas reuniões do período.\n\nConsidera os núcleos configurados na aba Famílias com 2 ou mais integrantes.`,
    });
  };

  // Derive base data
  const { periodSessions, filteredSessions, records, allMembers } = useMemo(() => {
    if (!unitId)
      return {
        periodSessions: [],
        filteredSessions: [],
        records: [],
        allMembers: [],
      };

    let allSessions = db.getAllSessionsForUnit(unitId);
    allSessions.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));

    // Filter by period
    const filteredByPeriod = allSessions.filter((s) => {
      const d = parseISO(s.sessionDate);
      if (getYear(d) !== year) return false;

      const m = getMonth(d); // 0-11
      if (periodType === "month") {
        return m === month;
      } else if (periodType === "quarter") {
        const q = Math.floor(m / 3) + 1;
        return q === quarter;
      }
      return true; // 'year'
    });

    const completed = getCompletedSessions(filteredByPeriod);
    const completedIds = new Set(completed.map((s) => s.id));
    const allRecords = completed.flatMap((s) => db.getRecordsForSession(s.id));
    const members = db.getMembers(unitId);

    return {
      periodSessions: filteredByPeriod,
      filteredSessions: completed,
      records: allRecords,
      allMembers: members,
    };
  }, [unitId, year, periodType, quarter, month]);

  const unitFamilies = useMemo(() => {
    if (!unitId) return [];
    return db.getVisibleFamilies(unitId);
  }, [unitId]);

  const analytics = useMemo(() => {
    if (!unitId) return null;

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
      if (periodType === "quarter")
        return Math.floor(m / 3) + 1 === prevQuarter;
      return true;
    });

    let startD, endD;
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

    const unit = unitId ? db.getUnit(unitId) : null;
    const unitGroups = unitId ? db.getGroupsForUnit(unitId, true) : [];

    return getUnitAnalytics(
      filteredSessions,
      prevFiltered,
      allSessions,
      unitId,
      startD,
      endD,
      (id) => db.getRecordsForSession(id),
      allMembers,
      unitGroups,
      unit?.name
    );
  }, [allMembers, filteredSessions, unitId, year, periodType, quarter, month]);

  const meetingBreakdown = analytics?.meetingBreakdown || [];
  const hasMeetingBreakdown = meetingBreakdown.length > 0;

  const stats = analytics?.summary || {
    avg: 0,
    unique: 0,
    count: 0,
    prevAvg: 0,
    avgDiff: null,
  };
  let insightsStats = analytics?.insights
    ? { ...analytics.insights, firstPeriodLabel: "", secondPeriodLabel: "" }
    : null;
  if (insightsStats && analytics) {
    const sorted = [...filteredSessions].sort(
      (a, b) =>
        new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime(),
    );
    const half = Math.floor(sorted.length / 2);
    const firstHalf = sorted.slice(0, half);
    const secondHalf = sorted.slice(half);
    insightsStats.firstPeriodLabel =
      firstHalf.length > 0
        ? formatDate(firstHalf[0].sessionDate) +
          " a " +
          formatDate(firstHalf[firstHalf.length - 1].sessionDate)
        : "";
    insightsStats.secondPeriodLabel =
      secondHalf.length > 0
        ? formatDate(secondHalf[0].sessionDate) +
          " a " +
          formatDate(secondHalf[secondHalf.length - 1].sessionDate)
        : "";
  }

  const rawChartData = analytics?.evolutionChart || [];
  const chartData = rawChartData.map((d: any) => ({
    ...d,
    dateStr: d.label,
    Total: d.total,
    Membros: d.membros,
    Visitantes: d.amigos,
    Transmissão: d.transmissao,
  }));

  const participationStats = analytics?.retention.participationStats || {
    "Alta constância": [],
    "Constância variável": [],
    "Baixa constância": [],
    "Sem participação recente": [],
  };
  const membersWithoutBase = analytics?.retention.membersWithoutBase || 0;

  const presencesCountArr = analytics?.distribution.presencesCountArr || [];
  const continuityPairs = analytics?.flowPairs || [];
  const naoDefinidoCount = analytics?.groupAttendance.naoDefinidoCount || 0;
  const orgAverages = analytics?.groupAttendance.orgAverages || [];
  const qualityStats = analytics?.quality || {
    completed: 0,
    noMeeting: 0,
    notRecorded: 0,
    avgDifference: "0.0",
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

  // reset pair index to the latest possible pair when period changes
  useEffect(() => {
    setCurrentPairIndex(Math.max(0, continuityPairs.length - 1));
  }, [continuityPairs.length, year, periodType, quarter, month]);

  const totalClassified =
    participationStats["Alta constância"].length +
    participationStats["Constância variável"].length +
    participationStats["Baixa constância"].length +
    participationStats["Sem participação recente"].length;
  const maxPresencesMembers =
    presencesCountArr.length > 0
      ? Math.max(...presencesCountArr.map((p) => p.members))
      : 0;
  const activePair = continuityPairs[currentPairIndex];

  const aaronicPriesthoodData = useMemo(() => {
    if (!retentionData) {
      return {
        totalMen: 0,
        withPriesthoodCount: 0,
        withoutPriesthoodCount: 0,
        percentage: 0,
        withoutPriesthoodList: [] as Member[],
        withPriesthoodList: [] as Member[],
      };
    }

    const maleNewMembers = retentionData.nominalList
      .map((item) => item.member)
      .filter((m) => m && m.gender === "M" && !m.isFriendOfChurch);

    const withPriesthood = maleNewMembers.filter((m) => Boolean(m.hasAaronicPriesthood));
    const withoutPriesthood = maleNewMembers.filter((m) => !m.hasAaronicPriesthood);

    // Ordem de data de batismo mais recente primeiro para quem não recebeu o sacerdócio
    withoutPriesthood.sort((a, b) => {
      const dateA = getMemberBaptismDate(a) || "";
      const dateB = getMemberBaptismDate(b) || "";
      return dateB.localeCompare(dateA);
    });

    // Ordem de ordenação ou batismo mais recente primeiro para quem recebeu
    withPriesthood.sort((a, b) => {
      const dateA = a.aaronicPriesthoodDate || getMemberBaptismDate(a) || "";
      const dateB = b.aaronicPriesthoodDate || getMemberBaptismDate(b) || "";
      return dateB.localeCompare(dateA);
    });

    const totalMen = maleNewMembers.length;
    const withPriesthoodCount = withPriesthood.length;
    const withoutPriesthoodCount = withoutPriesthood.length;
    const percentage =
      totalMen > 0 ? Math.round((withPriesthoodCount / totalMen) * 100) : 0;

    return {
      totalMen,
      withPriesthoodCount,
      withoutPriesthoodCount,
      percentage,
      withoutPriesthoodList: withoutPriesthood,
      withPriesthoodList: withPriesthood,
    };
  }, [retentionData]);

  const callingsAnalytics = useMemo(() => {
    if (!unitId) {
      return {
        totalCallings: 0,
        occupiedCallings: 0,
        vacantCallings: 0,
        occupancyRate: 0,
        uniquePresentMembers: 0,
        membersWithCallingCount: 0,
        membersWithMultipleCallingsCount: 0,
        presentWithoutCallingCount: 0,
        membersWithCallingList: [] as { member: Member; callings: UnitCalling[] }[],
        membersWithMultipleCallingsList: [] as { member: Member; callings: UnitCalling[] }[],
        presentWithoutCallingList: [] as Member[],
      };
    }

    const rawCallings = db.getUnitCallings(unitId);

    const bispoCalling = rawCallings.find((c) =>
      c.title.toLowerCase() === "bispo" ||
      c.title.toLowerCase() === "presidente do ramo" ||
      (c.organization.toLowerCase().includes("bispado") && c.title.toLowerCase().includes("bispo"))
    );

    const callings = rawCallings.map((c) => {
      if (c.sameAsBispo || c.title.toLowerCase().includes("presidente do quórum de sacerdotes")) {
        return {
          ...c,
          memberId: bispoCalling?.memberId || c.memberId,
          memberName: bispoCalling?.memberName || c.memberName,
        };
      }
      return c;
    });

    const totalCallings = callings.length;
    const occupiedCallingsList = callings.filter(
      (c) => Boolean(c.memberId || (c.memberName && c.memberName.trim().length > 0))
    );
    const occupiedCallings = occupiedCallingsList.length;
    const vacantCallings = Math.max(0, totalCallings - occupiedCallings);
    const occupancyRate =
      totalCallings > 0 ? Math.round((occupiedCallings / totalCallings) * 100) : 0;

    const uniquePresentMembers = stats.unique;

    const memberMap = new Map<string, { member: Member; callings: UnitCalling[] }>();

    for (const c of occupiedCallingsList) {
      let matchedMember: Member | undefined;
      if (c.memberId) {
        matchedMember = allMembers.find((m) => m.id === c.memberId);
      }
      if (!matchedMember && c.memberName) {
        const cleanName = c.memberName.trim().toLowerCase();
        matchedMember = allMembers.find((m) => m.fullName.trim().toLowerCase() === cleanName);
      }

      if (matchedMember) {
        const existing = memberMap.get(matchedMember.id);
        if (existing) {
          existing.callings.push(c);
        } else {
          memberMap.set(matchedMember.id, {
            member: matchedMember,
            callings: [c],
          });
        }
      }
    }

    const membersWithCalling = Array.from(memberMap.values());
    const membersWithCallingCount = membersWithCalling.length;

    const membersWithMultipleCallings = membersWithCalling.filter((item) => item.callings.length > 1);
    const membersWithMultipleCallingsCount = membersWithMultipleCallings.length;

    // Ordenação da primeira lista:
    // Maior frequência registrada no período selecionado, desempate em ordem alfabética
    const sortedMembersWithCalling = [...membersWithCalling].sort((a, b) => {
      const freqA = analytics?.retention.memberStats?.[a.member.id]?.presentCount ?? 0;
      const freqB = analytics?.retention.memberStats?.[b.member.id]?.presentCount ?? 0;
      if (freqB !== freqA) {
        return freqB - freqA;
      }
      return a.member.fullName.localeCompare(b.member.fullName, "pt-BR");
    });

    // Ordenação da lista de múltiplos chamados
    const sortedMultipleCallings = [...membersWithMultipleCallings].sort((a, b) => {
      const freqA = analytics?.retention.memberStats?.[a.member.id]?.presentCount ?? 0;
      const freqB = analytics?.retention.memberStats?.[b.member.id]?.presentCount ?? 0;
      if (freqB !== freqA) {
        return freqB - freqA;
      }
      return a.member.fullName.localeCompare(b.member.fullName, "pt-BR");
    });

    // Membros presentes sem chamado designado:
    // - Membros da unidade (allMembers)
    // - Não são visitantes/amigos da igreja (!m.isFriendOfChurch)
    // - Não possuem chamado cadastrado na unidade (!memberMap.has(m.id))
    // - Estiveram presentes em ao menos 1 reunião no período (presentCount > 0)
    // - Ordenação: Maior presença no período selecionado primeiro; em empate, ordem alfabética
    const presentWithoutCallingList = allMembers
      .filter((m) => !m.isFriendOfChurch && !memberMap.has(m.id))
      .filter((m) => (analytics?.retention.memberStats?.[m.id]?.presentCount ?? 0) > 0)
      .sort((a, b) => {
        const freqA = analytics?.retention.memberStats?.[a.id]?.presentCount ?? 0;
        const freqB = analytics?.retention.memberStats?.[b.id]?.presentCount ?? 0;
        if (freqB !== freqA) {
          return freqB - freqA;
        }
        return a.fullName.localeCompare(b.fullName, "pt-BR");
      });

    return {
      totalCallings,
      occupiedCallings,
      vacantCallings,
      occupancyRate,
      uniquePresentMembers,
      membersWithCallingCount,
      membersWithMultipleCallingsCount,
      presentWithoutCallingCount: presentWithoutCallingList.length,
      membersWithCallingList: sortedMembersWithCalling,
      membersWithMultipleCallingsList: sortedMultipleCallings,
      presentWithoutCallingList,
    };
  }, [unitId, allMembers, stats.unique, analytics]);

  const handleOrgClick = (data: any) => {
    const org = data.originalName || data.payload?.originalName;
    if (!org) return;

    const memberIds: string[] = data.memberIds || data.payload?.memberIds || [];
    const orgMembers = allMembers.filter((m) => memberIds.includes(m.id));
    const frequentIds = participationStats["Alta constância"].filter((id) =>
      memberIds.includes(id),
    );

    // Todos que não são frequentes e estão participando, ou que estão ausentes
    const attentionIds = memberIds.filter(
      (id: string) =>
        participationStats["Constância variável"].includes(id) ||
        participationStats["Baixa constância"].includes(id) ||
        participationStats["Sem participação recente"].includes(id) ||
        absent4PlusMembers.some((m) => m.id === id) ||
        dropMembers.some((m) => m.id === id),
    );

    // Excluir duplicados se houver
    const uniqueAttentionIds = Array.from(new Set(attentionIds));

    const absentIds = memberIds.filter((id: string) =>
      absent4PlusMembers.some((m) => m.id === id),
    );

    setOrgSheetTab("reducao");
    setOrgSheetData({
      orgName: org,
      totalMembers: orgMembers.length,
      avg: data.avg || data.payload?.avg || 0,
      absentIds,
      frequentIds,
      attentionIds: uniqueAttentionIds,
    });
  };

  const handleExportExecutivePdf = async () => {
    if (!analytics || !unitId || !allMembers.length) return;
    
    try {
      setIsExportingExecutivePdf(true);
      
      const unit = db.getUnit(unitId);
      const unitName = unit?.name || "Unidade";
      
      let periodLabel = `${year}`;
      if (periodType === "month") {
        periodLabel = `${format(new Date(year, month), "MMMM", { locale: require("date-fns/locale").ptBR })} de ${year}`;
      } else if (periodType === "quarter") {
        periodLabel = `${quarter}º Trimestre de ${year}`;
      }
      
      const { downloadExecutiveReportPdf } = await import("@/lib/export/pdf");
      const { getExecutiveReportData } = await import("@/lib/export/reports/executive-report");
      
      const reportData = getExecutiveReportData(
        unitName,
        periodLabel,
        analytics,
        allMembers,
        { retention: retentionData }
      );
      
      const fileName = `Relatorio_Executivo_${unitName.replace(/\s+/g, '_')}_${periodLabel.replace(/\s+/g, '_')}.pdf`;
      
      await downloadExecutiveReportPdf(reportData, fileName);
      
      setIsExportMenuOpen(false);
      toast.success("Relatório gerado com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar o relatório. Tente novamente.");
    } finally {
      setIsExportingExecutivePdf(false);
    }
  };

  const handleExportPdf = async () => {
    if (!analytics || !unitId || !allMembers.length) return;
    
    try {
      setIsExportingPdf(true);
      
      const unit = db.getUnit(unitId);
      const unitName = unit?.name || "Unidade";
      
      let periodLabel = `${year}`;
      if (periodType === "month") {
        periodLabel = `${format(new Date(year, month), "MMMM", { locale: require("date-fns/locale").ptBR })} de ${year}`;
      } else if (periodType === "quarter") {
        periodLabel = `${quarter}º Trimestre de ${year}`;
      }
      
      const { downloadUnitReportPdf } = await import("@/lib/export/pdf");
      const { getUnitReportData } = await import("@/lib/export/reports/unit-report");
      
      const reportData = getUnitReportData(
        unitName,
        periodLabel,
        analytics,
        allMembers,
        { includeContactInfo: true, retention: retentionData }
      );
      
      const fileName = `Relatorio_Analitico_${unitName.replace(/\s+/g, '_')}_${periodLabel.replace(/\s+/g, '_')}.pdf`;
      
      await downloadUnitReportPdf(reportData, fileName);
      
      setIsExportMenuOpen(false);
      toast.success("Relatório gerado com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar o relatório. Tente novamente.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (!analytics || !unitId || !allMembers.length || !periodSessions.length) return;
    
    try {
      setIsExportingExcel(true);
      
      const unit = db.getUnit(unitId);
      const unitName = unit?.name || "Unidade";
      
      let periodLabel = `${year}`;
      if (periodType === "month") {
        periodLabel = `${format(new Date(year, month), "MMMM", { locale: require("date-fns/locale").ptBR })} de ${year}`;
      } else if (periodType === "quarter") {
        periodLabel = `${quarter}º Trimestre de ${year}`;
      }
      
      const { downloadUnitReportExcel, getExcelUnitReportData } = await import("@/lib/export/excel");
      
      const reportData = getExcelUnitReportData(
        unitName,
        periodLabel,
        analytics,
        allMembers,
        periodSessions,
        records,
        retentionData
      );
      
      const fileName = `Relatorio_Analitico_${unitName.replace(/\s+/g, '_')}_${periodLabel.replace(/\s+/g, '_')}.xlsx`;
      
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

  const handleExportOrgPdf = async () => {
    if (!analytics || !unitId || !allMembers.length || !selectedOrgForExport) return;
    
    try {
      setIsExportingPdf(true);
      
      let periodLabel = `${year}`;
      if (periodType === "month") {
        periodLabel = `${format(new Date(year, month), "MMMM", { locale: require("date-fns/locale").ptBR })} de ${year}`;
      } else if (periodType === "quarter") {
        periodLabel = `${quarter}º Trimestre de ${year}`;
      }
      
      const { downloadOrganizationReportPdf } = await import("@/lib/export/pdf");
      const { getOrganizationReportData } = await import("@/lib/export/reports/unit-report");
      
      const reportData = getOrganizationReportData(
        selectedOrgForExport.value,
        periodLabel,
        analytics,
        allMembers,
        periodSessions,
        records,
        { includeContactInfo: true }
      );
      
      if (!reportData) {
        toast.error("Não foram encontrados dados para esta organização no período selecionado.");
        return;
      }
      
      const fileName = `Relatorio_${selectedOrgForExport.value.replace(/\s+/g, '_')}_${periodLabel.replace(/\s+/g, '_')}.pdf`;
      await downloadOrganizationReportPdf(reportData, fileName);
      
      setIsOrgFormatMenuOpen(false);
      setIsExportMenuOpen(false);
      setSelectedOrgForExport(null);
      toast.success("Relatório gerado com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar o relatório. Tente novamente.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportOrgExcel = async () => {
    if (!analytics || !unitId || !allMembers.length || !periodSessions.length || !selectedOrgForExport) return;
    
    try {
      setIsExportingExcel(true);
      
      let periodLabel = `${year}`;
      if (periodType === "month") {
        periodLabel = `${format(new Date(year, month), "MMMM", { locale: require("date-fns/locale").ptBR })} de ${year}`;
      } else if (periodType === "quarter") {
        periodLabel = `${quarter}º Trimestre de ${year}`;
      }
      
      const { downloadOrganizationReportExcel } = await import("@/lib/export/excel");
      const { getOrganizationReportData } = await import("@/lib/export/reports/unit-report");
      
      const reportData = getOrganizationReportData(
        selectedOrgForExport.value,
        periodLabel,
        analytics,
        allMembers,
        periodSessions,
        records,
        { includeContactInfo: true }
      );
      
      if (!reportData) {
        toast.error("Não foram encontrados dados para esta organização no período selecionado.");
        return;
      }
      
      const fileName = `Relatorio_${selectedOrgForExport.value.replace(/\s+/g, '_')}_${periodLabel.replace(/\s+/g, '_')}.xlsx`;
      await downloadOrganizationReportExcel(reportData, fileName);
      
      setIsOrgFormatMenuOpen(false);
      setIsExportMenuOpen(false);
      setSelectedOrgForExport(null);
      toast.success("Planilha gerada com sucesso.");
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Ocorreu um erro ao gerar a planilha. Tente novamente.");
    } finally {
      setIsExportingExcel(false);
    }
  };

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
            value={year}
            onChange={(e: any) => setYear(parseInt(e.target.value))}
            className="w-auto text-sm font-semibold h-10 pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>

          <Select
            value={periodType}
            onChange={(e: any) => setPeriodType(e.target.value as PeriodType)}
            className="w-auto text-sm font-semibold h-10 pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
          >
            <option value="year">Ano Inteiro</option>
            <option value="quarter">Trimestre</option>
            <option value="month">Mês</option>
          </Select>

          {periodType === "quarter" && (
            <div className="flex items-center gap-1 shrink-0">
              <Select
                value={quarter}
                onChange={(e: any) => setQuarter(parseInt(e.target.value))}
                className="w-auto text-sm font-semibold h-10 pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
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
                className="h-10 w-10 shrink-0"
              />
            </div>
          )}

          {periodType === "month" && (
            <Select
              value={month}
              onChange={(e: any) => setMonth(parseInt(e.target.value))}
              className="w-auto text-sm font-semibold h-10 pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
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
          onClick={() => setIsExportMenuOpen(true)}
          className="text-xs sm:text-sm h-10 min-h-0 px-3.5 font-medium shrink-0"
        >
          Exportar
        </SecondaryButton>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={transitionKey}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25 }}
          className="space-y-3.5"
        >
          {/* Summary Card */}
          <div>
            <div className="bg-surface rounded-xl border border-surface-container p-4 sm:p-5 shadow-sm">
              <h3 className="text-base font-bold text-on-surface mb-3">
                Resumo do período
              </h3>
              <div className="grid grid-cols-3 divide-x divide-outline-variant/30 text-center py-1">
                {/* Coluna 1: Média */}
                <div className="flex flex-col items-center justify-center text-center px-1 sm:px-2">
                  <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider block text-center">
                    Média
                  </span>
                  <span className="text-xl sm:text-2xl font-bold text-on-surface my-0.5 block text-center">
                    <AnimatedNumber value={stats.avg} />
                  </span>
                  <span className="text-[11px] sm:text-xs text-on-surface-variant font-medium block text-center leading-tight">
                    {stats.avg === 1 ? "participante" : "participantes"}
                  </span>
                  {stats.count > 0 && stats.avgDiff !== null && (
                    <div className="mt-1 flex items-center justify-center gap-0.5">
                      <MaterialSymbol
                        name={
                          stats.avgDiff > 0
                            ? "trending_up"
                            : stats.avgDiff < 0
                              ? "trending_down"
                              : "remove"
                        }
                        size={13}
                        className={
                          stats.avgDiff > 0
                            ? "text-success"
                            : stats.avgDiff < 0
                              ? "text-error"
                              : "text-on-surface-variant"
                        }
                      />
                      <span
                        className={cn(
                          "text-[10px] sm:text-[11px] font-semibold",
                          stats.avgDiff > 0
                            ? "text-success"
                            : stats.avgDiff < 0
                              ? "text-error"
                              : "text-on-surface-variant",
                        )}
                      >
                        {stats.avgDiff > 0 ? "+" : ""}
                        {stats.avgDiff}%
                      </span>
                      {stats.prevAvg != null && stats.prevAvg > 0 && (
                        <span className="text-[10px] text-on-surface-variant/80 ml-0.5 font-normal">
                          (ant. {stats.prevAvg})
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Coluna 2: Distintos */}
                <div className="flex flex-col items-center justify-center text-center px-1 sm:px-2">
                  <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider block text-center">
                    Distintos
                  </span>
                  <span className="text-xl sm:text-2xl font-bold text-on-surface my-0.5 block text-center">
                    <AnimatedNumber value={stats.unique} />
                  </span>
                  <span className="text-[11px] sm:text-xs text-on-surface-variant font-medium block text-center leading-tight">
                    {stats.unique === 1 ? "membro" : "membros"}
                  </span>
                </div>

                {/* Coluna 3: Reuniões */}
                <div className="flex flex-col items-center justify-center text-center px-1 sm:px-2">
                  <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider block text-center">
                    Reuniões
                  </span>
                  <span className="text-xl sm:text-2xl font-bold text-on-surface my-0.5 block text-center">
                    <AnimatedNumber value={stats.count} />
                  </span>
                  <span className="text-[11px] sm:text-xs text-on-surface-variant font-medium block text-center leading-tight">
                    {stats.count === 1 ? "realizada" : "realizadas"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Detalhamento por reunião (quando a unidade possuir grupos vinculados) */}
          {hasMeetingBreakdown && (
            <div className="bg-surface rounded-xl border border-surface-container p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-on-surface">
                  Locais de reunião
                </h3>
                <span className="text-xs text-on-surface-variant font-medium">
                  Sede e grupos vinculados
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {meetingBreakdown.map((item) => (
                  <div
                    key={item.id}
                    className="bg-surface-container-low/40 rounded-xl border border-surface-container p-3.5 shadow-sm flex flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-bold text-on-surface truncate">
                          {item.name}
                        </span>
                        <span className="text-[11px] font-medium text-on-surface-variant">
                          {item.isMainMeeting ? "Sede da Unidade" : "Grupo Vinculado"}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "px-2 py-0.5 text-[10px] font-semibold rounded-full shrink-0",
                          item.isMainMeeting
                            ? "bg-primary/10 text-primary"
                            : "bg-tertiary/10 text-tertiary"
                        )}
                      >
                        {item.meetingsCount}{" "}
                        {item.meetingsCount === 1 ? "reunião" : "reuniões"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-outline-variant/20">
                      <div>
                        <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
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
                        <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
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
            </div>
          )}



            {/* Para acompanhar agora */}
            {(absent4PlusMembers.length > 0 ||
              dropMembers.length > 0 ||
              returnedMembers.length > 0) && (
              <div className="bg-surface rounded-xl border border-surface-container p-4 sm:p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-on-surface">
                    Para acompanhar agora
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <InsightCard
                    icon="person_off"
                    title="Sem presença recente"
                    description={`${absent4PlusMembers.length} ${absent4PlusMembers.length === 1 ? "membro" : "membros"}`}
                    intent="warning"
                    isClickable={true}
                    onClick={() => setAttentionCategory("contact_recent")}
                    className="cursor-pointer hover:bg-surface-container-low transition-colors"
                  />
                  <InsightCard
                    icon="trending_down"
                    title="Queda recente de presença"
                    description={`${dropMembers.length} ${dropMembers.length === 1 ? "membro" : "membros"}`}
                    intent="info"
                    isClickable={true}
                    onClick={() => setAttentionCategory("drop")}
                    className="cursor-pointer hover:bg-surface-container-low transition-colors"
                  />
                  <InsightCard
                    icon="waving_hand"
                    title="Membros que retornaram"
                    description={`${returnedMembers.length} ${returnedMembers.length === 1 ? "membro" : "membros"}`}
                    intent="success"
                    isClickable={true}
                    onClick={() => setAttentionCategory("returned")}
                    className="cursor-pointer hover:bg-surface-container-low transition-colors"
                  />
                </div>
              </div>
            )}

            {/* Evolution Chart */}
            <div className="flex flex-col bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                <h3 className="text-base font-bold text-on-surface">
                  Evolução no período
                </h3>
                {stats.count > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        "Total",
                        "Membros",
                        "Visitantes",
                        "Transmissão",
                      ] as ChartSeries[]
                    ).map((series) => (
                      <button
                        key={series}
                        onClick={() => setActiveSeries(series)}
                        className={cn(
                          "px-3 py-1 text-[11px] sm:text-xs font-semibold rounded-full transition-colors border cursor-pointer",
                          activeSeries === series
                            ? "bg-primary text-on-primary border-primary shadow-sm"
                            : "bg-surface-container-low text-on-surface-variant border-surface-container hover:bg-surface-container hover:text-on-surface",
                        )}
                      >
                        {series}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {stats.count === 0 ? (
                <div className="py-7 px-4 flex flex-col items-center justify-center text-center rounded-xl bg-surface-container-low/40 border border-surface-container/60">
                  <div className="w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center mb-3">
                    <MaterialSymbol name="analytics" size={26} className="text-on-surface-variant" />
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-on-surface mb-1">
                    Nenhuma frequência registrada
                  </h4>
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-sm mb-4 leading-relaxed">
                    Não há registros sacramentais lançados para o período selecionado.
                  </p>
                  <Link href="/unidade/frequencia">
                    <PrimaryButton iconLeft="add">Registrar Frequência</PrimaryButton>
                  </Link>
                </div>
              ) : (
                <div className="pb-1">
                  <div className="h-64 sm:h-72 w-full focus:outline-none outline-none select-none [&_*]:focus:outline-none [&_*]:focus-visible:outline-none">
                    <AttendanceTrendChart
                      chartData={chartData}
                      activeSeries={activeSeries}
                      statsCount={stats.count}
                      formatFullDate={formatFullDate}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {/* Fluxo entre reuniões */}
              {continuityPairs.length > 0 && (
                <div className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl flex flex-col justify-between">
                  <div>
                    <div className="flex flex-col mb-3">
                      <h3 className="text-base font-bold text-on-surface">
                        Fluxo entre reuniões
                      </h3>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        Compare a permanência e rotatividade entre dois domingos consecutivos.
                      </p>
                    </div>

                    <div className="flex justify-center mb-3">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() =>
                            setCurrentPairIndex((i) => Math.max(0, i - 1))
                          }
                          disabled={currentPairIndex === 0}
                          className="w-9 h-9 rounded-full bg-surface-container border border-surface-container hover:bg-surface-container-high transition-colors text-on-surface flex items-center justify-center disabled:opacity-30 disabled:hover:bg-surface-container shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:cursor-not-allowed"
                          aria-label="Reunião anterior"
                        >
                          <MaterialSymbol name="arrow_back" size={18} />
                        </button>

                        <div className="flex items-center justify-center bg-surface-container-low border border-surface-container rounded-full px-4 h-9 shadow-sm">
                          <span className="font-semibold text-xs sm:text-[13px] text-on-surface whitespace-nowrap">
                            {activePair
                              ? `${formatDate(activePair.sessionA.sessionDate)} → ${formatDate(activePair.sessionB.sessionDate)}`
                              : ""}
                          </span>
                        </div>

                        <button
                          onClick={() =>
                            setCurrentPairIndex((i) =>
                              Math.min(continuityPairs.length - 1, i + 1),
                            )
                          }
                          disabled={
                            currentPairIndex === continuityPairs.length - 1
                          }
                          className="w-9 h-9 rounded-full bg-surface-container border border-surface-container hover:bg-surface-container-high transition-colors text-on-surface flex items-center justify-center disabled:opacity-30 disabled:hover:bg-surface-container shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:cursor-not-allowed"
                          aria-label="Próxima reunião"
                        >
                          <MaterialSymbol name="arrow_forward" size={18} />
                        </button>
                      </div>
                    </div>

                    {activePair && (
                      <div className="flex flex-col gap-2 mt-1">
                        <MetricCard
                          label="Participantes nas duas reuniões"
                          isClickable={true}
                          value={
                            <AnimatedNumber
                              value={activePair.both.length}
                              suffix={
                                activePair.both.length === 1
                                  ? " pessoa"
                                  : " pessoas"
                              }
                            />
                          }
                          description="Presentes nas duas datas consecutivas"
                          onClick={() =>
                            setSheetData({
                              title: "Participantes nas duas reuniões",
                              memberIds: activePair.both,
                            })
                          }
                          className="cursor-pointer hover:bg-surface-container-low transition-colors"
                        />
                        <div className="grid grid-cols-2 gap-2.5">
                          <MetricCard
                            label={activePair ? `Apenas em ${formatDate(activePair.sessionA.sessionDate)}` : "Somente na 1ª"}
                            isClickable={true}
                            value={
                              <AnimatedNumber
                                value={activePair.onlyA.length}
                                suffix={
                                  activePair.onlyA.length === 1
                                      ? " pessoa"
                                    : " pessoas"
                                }
                              />
                            }
                            description="Presentes só na 1ª data"
                            onClick={() =>
                              setSheetData({
                                title: `Somente na primeira (${formatDate(activePair.sessionA.sessionDate)})`,
                                memberIds: activePair.onlyA,
                              })
                            }
                            className="cursor-pointer hover:bg-surface-container-low transition-colors"
                          />
                          <MetricCard
                            label={activePair ? `Apenas em ${formatDate(activePair.sessionB.sessionDate)}` : "Somente na 2ª"}
                            isClickable={true}
                            value={
                              <AnimatedNumber
                                value={activePair.onlyB.length}
                                suffix={
                                  activePair.onlyB.length === 1
                                    ? " pessoa"
                                    : " pessoas"
                                }
                              />
                            }
                            description="Presentes só na 2ª data"
                            onClick={() =>
                              setSheetData({
                                title: `Somente na segunda (${formatDate(activePair.sessionB.sessionDate)})`,
                                memberIds: activePair.onlyB,
                              })
                            }
                            className="cursor-pointer hover:bg-surface-container-low transition-colors"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {/* Participação no Período */}
              <div className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="text-base font-bold text-on-surface">
                        Constância no período
                      </h3>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        Regularidade de presença nas reuniões registradas
                      </p>
                    </div>
                    <IconButton
                      icon="info"
                      onClick={() =>
                        setInfoModalData({
                          title: "Constância no período",
                          description: `Classifica a regularidade de frequência dos membros nas reuniões registradas do período:\n\n• Alta constância: Presença em 75% ou mais das reuniões.\n• Constância variável: Presença entre 40% e 74% das reuniões.\n• Baixa constância: Presença entre 1% e 39% das reuniões.\n• Sem presença recente: Membros da unidade sem registros no período.`,
                        })
                      }
                      aria-label="Mais informações"
                      title="Mais informações"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      {
                        label: "Alta constância",
                        desc: "Presença em 75%+ das reuniões",
                        accentClass: "border-t-2 border-t-success",
                        memberIds: participationStats["Alta constância"],
                        count: participationStats["Alta constância"].length,
                      },
                      {
                        label: "Constância variável",
                        desc: "Presença em 40% a 74%",
                        accentClass: "border-t-2 border-t-primary",
                        memberIds: participationStats["Constância variável"],
                        count: participationStats["Constância variável"].length,
                      },
                      {
                        label: "Baixa constância",
                        desc: "Presença em 1% a 39%",
                        accentClass: "border-t-2 border-t-warning",
                        memberIds: participationStats["Baixa constância"],
                        count: participationStats["Baixa constância"].length,
                      },
                      {
                        label: "Sem participação recente",
                        desc: "Sem presença no período",
                        accentClass: "border-t-2 border-t-error/60",
                        memberIds: participationStats["Sem participação recente"],
                        count:
                          participationStats["Sem participação recente"].length,
                      },
                    ].map((item) => (
                      <MetricCard
                        key={item.label}
                        label={item.label}
                        isClickable={true}
                        value={`${item.count} ${item.count === 1 ? "pessoa" : "pessoas"}`}
                        description={item.desc}
                        onClick={() =>
                          setSheetData({
                            title: item.label,
                            memberIds: item.memberIds,
                          })
                        }
                        className={cn("cursor-pointer hover:bg-surface-container-low transition-colors h-full", item.accentClass)}
                      />
                    ))}
                  </div>
                </div>
                {membersWithoutBase > 0 && (
                  <p className="text-xs text-on-surface-variant text-center mt-3 pt-2 border-t border-outline-variant/20">
                    {membersWithoutBase}{" "}
                    {membersWithoutBase === 1 ? "membro" : "membros"} sem base
                    neste período.
                  </p>
                )}
              </div>
            </div>

            {/* Retenção de membros novos */}
            <div
              id="retention-card"
              className="bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5 cursor-pointer hover:border-primary/40 hover:bg-surface-container-lowest transition-all group"
              onClick={() => setIsRetentionSheetOpen(true)}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors truncate">
                    Retenção de membros novos
                  </h3>
                  <MaterialSymbol
                    name="open_in_new"
                    size={16}
                    className="text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                  />
                </div>

                <div
                  className="flex items-center gap-1.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {hasMoreThan12MonthsOfRecords && (
                    <Select
                      id="retention-period-filter"
                      value={retentionFilter}
                      onChange={(e: any) => setRetentionFilter(e.target.value)}
                      className="w-auto text-xs py-1 px-2.5 h-8 font-medium bg-surface-container-low border-surface-container"
                    >
                      {retentionFilterOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  )}

                  <IconButton
                    icon="info"
                    onClick={openRetentionInfo}
                    aria-label="Informações sobre retenção"
                    title="Informações sobre retenção"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-on-surface tracking-tight">
                      {retentionData && retentionData.totalBaptized > 0
                        ? `${retentionData.retentionRate}%`
                        : "—"}
                    </span>
                    <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
                      taxa de retenção
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-on-surface">
                    {retentionData && retentionData.totalBaptized > 0
                      ? `${retentionData.activeCount} de ${retentionData.totalBaptized} ${
                          retentionData.totalBaptized === 1
                            ? "permanece ativo"
                            : "permanecem ativos"
                        }`
                      : "Nenhum novo membro batizado no período"}
                  </p>
                </div>

                {/* Barra horizontal de retenção unificada (h-2 / 8px) */}
                <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-700",
                      !retentionData || retentionData.totalBaptized === 0
                        ? "bg-outline-variant/30"
                        : retentionData.retentionRate >= 70
                          ? "bg-success"
                          : retentionData.retentionRate >= 40
                            ? "bg-primary"
                            : "bg-warning"
                    )}
                    style={{
                      width: `${
                        retentionData && retentionData.totalBaptized > 0
                          ? retentionData.retentionRate
                          : 0
                      }%`,
                    }}
                  />
                </div>

                {/* Ativos / Inativos */}
                <div className="flex items-center gap-4 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-success shrink-0" />
                    <span className="text-xs font-semibold text-on-surface">
                      {retentionData?.activeCount ?? 0}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      {retentionData?.activeCount === 1 ? "ativo" : "ativos"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-warning shrink-0" />
                    <span className="text-xs font-semibold text-on-surface">
                      {retentionData?.inactiveCount ?? 0}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      {retentionData?.inactiveCount === 1 ? "inativo" : "inativos"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Sacerdócio de novos membros */}
            <div
              id="aaronic-priesthood-card"
              className="bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5 cursor-pointer hover:border-primary/40 hover:bg-surface-container-lowest transition-all group"
              onClick={() => setIsAaronicSheetOpen(true)}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors truncate">
                    Sacerdócio de novos membros
                  </h3>
                  <MaterialSymbol
                    name="open_in_new"
                    size={16}
                    className="text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                  />
                </div>

                <div
                  className="flex items-center gap-1.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <IconButton
                    icon="info"
                    onClick={openAaronicInfo}
                    aria-label="Informações sobre o sacerdócio de novos membros"
                    title="Informações sobre o sacerdócio de novos membros"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-on-surface tracking-tight">
                      {aaronicPriesthoodData.totalMen > 0
                        ? `${aaronicPriesthoodData.percentage}%`
                        : "—"}
                    </span>
                    <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
                      com Sacerdócio Aarônico
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-on-surface">
                    {aaronicPriesthoodData.totalMen > 0
                      ? `${aaronicPriesthoodData.withPriesthoodCount} de ${aaronicPriesthoodData.totalMen} ${
                          aaronicPriesthoodData.totalMen === 1
                            ? "homem recebeu o sacerdócio"
                            : "homens receberam o sacerdócio"
                        }`
                      : "Nenhum homem novo membro batizado no período"}
                  </p>
                </div>

                {/* Barra horizontal de ordenação unificada (h-2 / 8px) */}
                <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-700",
                      aaronicPriesthoodData.totalMen === 0
                        ? "bg-outline-variant/30"
                        : aaronicPriesthoodData.percentage >= 70
                          ? "bg-success"
                          : aaronicPriesthoodData.percentage >= 40
                            ? "bg-primary"
                            : "bg-warning"
                    )}
                    style={{
                      width: `${
                        aaronicPriesthoodData.totalMen > 0
                          ? aaronicPriesthoodData.percentage
                          : 0
                      }%`,
                    }}
                  />
                </div>

                {/* Indicadores numéricos */}
                <div className="flex items-center gap-4 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-success shrink-0" />
                    <span className="text-xs font-semibold text-on-surface">
                      {aaronicPriesthoodData.withPriesthoodCount}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      com sacerdócio
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-warning shrink-0" />
                    <span className="text-xs font-semibold text-on-surface">
                      {aaronicPriesthoodData.withoutPriesthoodCount}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      aguardando sacerdócio
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Presença por núcleos familiares */}
            <div
              id="family-attendance-card"
              className="bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5 cursor-pointer hover:border-primary/40 hover:bg-surface-container-lowest transition-all group"
              onClick={() => {
                if (unitFamilies.length > 0) {
                  setSelectedFamilyCategory("all");
                  setIsFamilySheetOpen(true);
                }
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors truncate">
                    Presença por grupos familiares
                  </h3>
                  {unitFamilies.length > 0 && (
                    <MaterialSymbol
                      name="open_in_new"
                      size={16}
                      className="text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                    />
                  )}
                </div>

                <div
                  className="flex items-center gap-1.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <IconButton
                    icon="info"
                    onClick={openFamilyInfo}
                    aria-label="Informações sobre presença por grupos familiares"
                    title="Informações sobre presença por grupos familiares"
                  />
                </div>
              </div>

              {unitFamilies.length === 0 ? (
                <div className="py-5 px-4 text-center rounded-xl bg-surface-container-low/40 border border-surface-container flex flex-col items-center">
                  <MaterialSymbol name="family_restroom" size={28} className="text-on-surface-variant/60 mb-1.5" />
                  <p className="text-sm font-semibold text-on-surface">
                    Nenhum grupo familiar cadastrado na unidade
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1 max-w-sm">
                    Cadastre e organize as famílias na aba Famílias para acompanhar a frequência em conjunto dos lares.
                  </p>
                  <Link
                    href="/unidade/familias"
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <span>Ir para Gestão de Famílias</span>
                    <MaterialSymbol name="arrow_forward" size={14} />
                  </Link>
                </div>
              ) : !familySummary || familySummary.totalFamilies === 0 ? (
                <div className="py-5 px-4 text-center rounded-xl bg-surface-container-low/40 border border-surface-container">
                  <MaterialSymbol name="event_busy" size={28} className="mx-auto text-on-surface-variant/60 mb-1.5" />
                  <p className="text-sm font-semibold text-on-surface">
                    Sem registros de reuniões no período
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    A presença das famílias será calculada assim que reuniões forem registradas.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-bold text-on-surface tracking-tight">
                        {familySummary.plenasPercentage}%
                      </span>
                      <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
                        de lares com presença plena
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm font-semibold text-on-surface">
                      {familySummary.totalFamilies}{" "}
                      {familySummary.totalFamilies === 1 ? "família cadastrada" : "famílias cadastradas"} ({totalMembersInFamilies} pessoas)
                    </p>
                  </div>

                  {/* Barra horizontal proporcional segmentada */}
                  <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden flex">
                    {familySummary.plenasCount > 0 && (
                      <div
                        className="h-full bg-success transition-all duration-700"
                        style={{
                          width: `${(familySummary.plenasCount / familySummary.totalFamilies) * 100}%`,
                        }}
                        title={`Plenas: ${familySummary.plenasCount}`}
                      />
                    )}
                    {familySummary.parciaisCount > 0 && (
                      <div
                        className="h-full bg-primary transition-all duration-700"
                        style={{
                          width: `${(familySummary.parciaisCount / familySummary.totalFamilies) * 100}%`,
                        }}
                        title={`Parciais: ${familySummary.parciaisCount}`}
                      />
                    )}
                    {familySummary.ausentesCount > 0 && (
                      <div
                        className="h-full bg-warning transition-all duration-700"
                        style={{
                          width: `${(familySummary.ausentesCount / familySummary.totalFamilies) * 100}%`,
                        }}
                        title={`Ausentes: ${familySummary.ausentesCount}`}
                      />
                    )}
                  </div>

                  {/* Grid de 3 categorias clicáveis com foco pastoral */}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFamilyCategory("plena");
                        setIsFamilySheetOpen(true);
                      }}
                      className="p-2.5 rounded-lg border border-surface-container bg-surface-container-low/40 hover:bg-surface-container-low transition-colors text-center cursor-pointer border-t-2 border-t-success"
                    >
                      <span className="text-[10px] sm:text-[11px] font-semibold text-on-surface-variant block uppercase tracking-wider truncate">
                        Plenas (100%)
                      </span>
                      <span className="text-base sm:text-lg font-bold text-on-surface block mt-0.5">
                        {familySummary.plenasCount}
                      </span>
                      <span className="text-[10px] text-on-surface-variant truncate block">
                        {familySummary.plenasCount === 1 ? "família" : "famílias"}
                      </span>
                    </div>

                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFamilyCategory("parcial");
                        setIsFamilySheetOpen(true);
                      }}
                      className="p-2.5 rounded-lg border border-surface-container bg-surface-container-low/40 hover:bg-surface-container-low transition-colors text-center cursor-pointer border-t-2 border-t-primary"
                    >
                      <span className="text-[10px] sm:text-[11px] font-semibold text-on-surface-variant block uppercase tracking-wider truncate">
                        Parciais
                      </span>
                      <span className="text-base sm:text-lg font-bold text-on-surface block mt-0.5">
                        {familySummary.parciaisCount}
                      </span>
                      <span className="text-[10px] text-on-surface-variant truncate block">
                        {familySummary.parciaisCount === 1 ? "família" : "famílias"}
                      </span>
                    </div>

                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFamilyCategory("ausente");
                        setIsFamilySheetOpen(true);
                      }}
                      className="p-2.5 rounded-lg border border-surface-container bg-surface-container-low/40 hover:bg-surface-container-low transition-colors text-center cursor-pointer border-t-2 border-t-warning"
                    >
                      <span className="text-[10px] sm:text-[11px] font-semibold text-on-surface-variant block uppercase tracking-wider truncate">
                        Ausentes (0%)
                      </span>
                      <span className="text-base sm:text-lg font-bold text-on-surface block mt-0.5">
                        {familySummary.ausentesCount}
                      </span>
                      <span className="text-[10px] text-on-surface-variant truncate block">
                        {familySummary.ausentesCount === 1 ? "família" : "famílias"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Quantidade de Presenças */}
            <div className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h3 className="text-base font-bold text-on-surface">
                    Distribuição de presença
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Quantidade de reuniões frequentadas por membro
                  </p>
                </div>
                <IconButton
                  icon="info"
                  onClick={() =>
                    setInfoModalData({
                      title: "Distribuição de presença",
                      description: `Mostra em quantas reuniões elegíveis da unidade cada membro teve presença registrada no período selecionado.`,
                    })
                  }
                  aria-label="Mais informações"
                  title="Mais informações"
                />
              </div>
              <div className="flex flex-col gap-2.5">
                {presencesCountArr.length === 0 ? (
                  <div className="py-6 px-4 text-center rounded-xl bg-surface-container-low/40 border border-surface-container">
                    <MaterialSymbol name="event_busy" size={28} className="mx-auto text-on-surface-variant/60 mb-1.5" />
                    <p className="text-sm font-medium text-on-surface">
                      Nenhum registro de presença para o período
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Os dados aparecerão assim que as frequências forem registradas.
                    </p>
                  </div>
                ) : (
                  (isPresencesExpanded ? presencesCountArr : presencesCountArr.slice(0, 4)).map((item) => (
                    <div key={item.count}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-on-surface-variant font-medium">
                          {item.count}{" "}
                          {item.count === 1 ? "reunião" : "reuniões"}
                        </span>
                        <span className="font-bold text-on-surface">
                          {item.members}{" "}
                          {item.members === 1 ? "membro" : "membros"}
                        </span>
                      </div>
                      <div className="h-2 bg-surface-container-highest rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all duration-500"
                          style={{
                            width: `${(item.members / maxPresencesMembers) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
                {presencesCountArr.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setIsPresencesExpanded(!isPresencesExpanded)}
                    className="mt-1 flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold text-primary hover:bg-primary/5 rounded-lg transition-colors w-full border border-dashed border-outline-variant/50 cursor-pointer"
                  >
                    <span>
                      {isPresencesExpanded
                        ? "Mostrar menos faixas"
                        : `Ver todas (${presencesCountArr.length} faixas de reuniões)`}
                    </span>
                    <MaterialSymbol
                      name={isPresencesExpanded ? "keyboard_arrow_up" : "keyboard_arrow_down"}
                      size={16}
                    />
                  </button>
                )}
              </div>
            </div>

            {/* Participação por Organização (Barras) */}
            <div className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl">
              <div className="flex justify-between items-start mb-2">
                <div className="flex flex-col">
                  <h3 className="text-base font-bold text-on-surface">
                    Participação na sacramental por organização
                  </h3>
                </div>
                <IconButton
                  icon="info"
                  onClick={() =>
                    setInfoModalData({
                      title: "Participação na sacramental por organização",
                      description: `Mostra a proporção média de participação dos membros de cada organização nas reuniões sacramentais registradas. Não representa a frequência das classes da segunda hora separadamente.`,
                    })
                  }
                  aria-label="Mais informações"
                  title="Mais informações"
                />
              </div>
              <div className="flex flex-col gap-3 mt-3">
                {orgAverages.filter((o) => o.hasBase).length === 0 ? (
                  <div className="py-6 px-4 text-center rounded-xl bg-surface-container-low/40 border border-surface-container">
                    <MaterialSymbol name="analytics" size={26} className="mx-auto text-on-surface-variant/70 mb-1.5" />
                    <p className="text-sm font-semibold text-on-surface">
                      Nenhum dado para o período
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Não há dados registrados para os grupos no período selecionado.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    {orgAverages
                      .filter((o) => o.hasBase)
                      .sort(
                        (a, b) =>
                          TARGET_ORGS.indexOf(a.originalName) -
                          TARGET_ORGS.indexOf(b.originalName),
                      )
                      .map((org, idx) => {
                        const totalMembers = org.memberIds.length;
                        const avg = org.avg || 0;
                        const percent =
                          totalMembers > 0
                            ? Math.round((avg / totalMembers) * 100)
                            : 0;

                        return (
                          <div
                            key={idx}
                            onClick={() => handleOrgClick(org)}
                            className="flex flex-col gap-2 p-3.5 sm:p-4 rounded-xl border border-surface-container bg-surface-container-low/30 hover:bg-surface-container-low transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-sm text-on-surface line-clamp-1">
                                {ORG_LABELS[org.originalName] ||
                                  org.originalName}
                              </span>
                              <span className="text-xl font-bold text-on-surface">
                                {percent}%
                              </span>
                            </div>

                            <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full transition-all duration-500"
                                style={{ width: `${percent}%` }}
                              />
                            </div>

                            <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                              {Math.round(avg)} de {totalMembers}{" "}
                              {totalMembers === 1
                                ? "membro participou"
                                : "membros participaram"}
                            </p>
                          </div>
                        );
                      })}
                  </div>
                )}
                {naoDefinidoCount > 0 && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-on-surface-variant text-center mt-2 bg-surface-container-low/40 py-2 px-3 rounded-lg border border-surface-container/60">
                    <MaterialSymbol name="info" size={14} className="text-on-surface-variant/80 shrink-0" />
                    <span>
                      {naoDefinidoCount}{" "}
                      {naoDefinidoCount === 1
                        ? "presença não pôde ser classificada"
                        : "presenças não puderam ser classificadas"}{" "}
                      por falta de idade ou gênero no cadastro.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Card Chamados da Unidade */}
            <div
              id="unit-callings-card"
              className="bg-surface border border-surface-container shadow-sm rounded-xl p-4 sm:p-5 cursor-pointer hover:border-primary/40 hover:bg-surface-container-lowest transition-all group"
              onClick={() => setIsCallingsSheetOpen(true)}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="text-base font-bold text-on-surface group-hover:text-primary transition-colors truncate">
                    Chamados da Unidade
                  </h3>
                  <MaterialSymbol
                    name="open_in_new"
                    size={16}
                    className="text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                  />
                </div>

                <div
                  className="flex items-center gap-1.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <IconButton
                    icon="info"
                    onClick={openCallingsInfo}
                    aria-label="Informações sobre chamados"
                    title="Informações sobre chamados"
                  />
                </div>
              </div>

              {/* Taxa de ocupação principal */}
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-on-surface tracking-tight">
                      {callingsAnalytics.occupancyRate}%
                    </span>
                    <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
                      taxa de ocupação de chamados
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-on-surface">
                    {callingsAnalytics.totalCallings > 0
                      ? `${callingsAnalytics.occupiedCallings} de ${callingsAnalytics.totalCallings} chamados ocupados`
                      : "Nenhum chamado cadastrado"}
                  </p>
                </div>

                {/* Barra horizontal de ocupação unificada (h-2 / 8px) */}
                <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-700",
                      callingsAnalytics.totalCallings === 0
                        ? "bg-outline-variant/30"
                        : callingsAnalytics.occupancyRate >= 85
                          ? "bg-success"
                          : callingsAnalytics.occupancyRate >= 60
                            ? "bg-primary"
                            : "bg-warning"
                    )}
                    style={{
                      width: `${callingsAnalytics.totalCallings > 0 ? callingsAnalytics.occupancyRate : 0}%`,
                    }}
                  />
                </div>

                {/* Submétricas detalhadas com comparativo de presentes */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-outline-variant/20 mt-3">
                  <div>
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                      Presentes no Período
                    </span>
                    <span className="text-base font-bold text-on-surface">
                      {callingsAnalytics.uniquePresentMembers}
                      <span className="text-xs font-normal text-on-surface-variant ml-1">
                        {callingsAnalytics.uniquePresentMembers === 1 ? "membro" : "membros"}
                      </span>
                    </span>
                    {callingsAnalytics.presentWithoutCallingCount > 0 && (
                      <span className="text-[11px] font-semibold text-warning-deep dark:text-warning block mt-0.5">
                        {callingsAnalytics.presentWithoutCallingCount} sem chamado
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                      Com Chamado
                    </span>
                    <span className="text-base font-bold text-on-surface">
                      {callingsAnalytics.membersWithCallingCount}
                      <span className="text-xs font-normal text-on-surface-variant ml-1">
                        {callingsAnalytics.membersWithCallingCount === 1 ? "membro" : "membros"}
                      </span>
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                      Disponíveis / Em Aberto
                    </span>
                    <span className="text-base font-bold text-on-surface">
                      {callingsAnalytics.vacantCallings}
                      <span className="text-xs font-normal text-on-surface-variant ml-1">
                        {callingsAnalytics.vacantCallings === 1 ? "vaga" : "vagas"}
                      </span>
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-on-surface-variant block">
                      Mais de 1 Chamado
                    </span>
                    <span className="text-base font-bold text-on-surface">
                      {callingsAnalytics.membersWithMultipleCallingsCount}
                      <span className="text-xs font-normal text-on-surface-variant ml-1">
                        {callingsAnalytics.membersWithMultipleCallingsCount === 1 ? "pessoa" : "pessoas"}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Qualidade dos Registros */}
            <div
              id="qualidade-registros"
              className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl"
            >
              <div className="flex justify-between items-start mb-2">
                <div className="flex flex-col">
                  <h3 className="text-base font-bold text-on-surface">
                    Qualidade dos registros
                  </h3>
                </div>
                <IconButton
                  icon="info"
                  onClick={() => setShowQualityInfo(true)}
                  aria-label="Mais informações"
                  title="Mais informações"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-2">
                <MetricCard
                  label="Registradas"
                  value={`${qualityStats.completed} ${qualityStats.completed === 1 ? "reunião" : "reuniões"}`}
                  valueClassName="text-sm sm:text-base font-semibold"
                />
                <MetricCard
                  label="Sem reunião"
                  value={`${qualityStats.noMeeting} ${qualityStats.noMeeting === 1 ? "domingo" : "domingos"}`}
                  valueClassName="text-sm sm:text-base font-semibold"
                />
                <MetricCard
                  label="Não registradas"
                  value={`${qualityStats.notRecorded} ${qualityStats.notRecorded === 1 ? "domingo" : "domingos"}`}
                  valueClassName={cn(
                    "text-sm sm:text-base font-semibold",
                    qualityStats.notRecorded > 0 ? "text-warning-deep dark:text-warning" : "text-on-surface"
                  )}
                />
                <MetricCard
                  label="Diferença na contagem"
                  value={
                    qualityStats.avgDifference && qualityStats.avgDifference !== "0.0"
                      ? qualityStats.avgDifference.replace(".", ",")
                      : "0"
                  }
                  description="pessoas por reunião"
                  valueClassName="text-sm sm:text-base font-semibold"
                />
              </div>

              {/* Mini Calendar Strip de Domingos */}
              {qualityStats.sundaysDetail && qualityStats.sundaysDetail.length > 0 && (
                <div className="mt-3.5 pt-3 border-t border-outline-variant/20">
                  <div className="mb-2">
                    <span className="text-xs font-semibold text-on-surface">
                      Calendário de domingos no período
                    </span>
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                    {qualityStats.sundaysDetail.map((sun: SundayStatusItem) => {
                      const isComplete = sun.status === "completed";
                      const isNoMeet = sun.status === "no_meeting";
                      const isMissing = sun.status === "not_recorded";

                      return (
                        <div
                          key={sun.date}
                          className={cn(
                            "flex flex-col items-center justify-center min-w-[56px] px-2 py-1.5 rounded-lg border text-center shrink-0 transition-all",
                            isComplete && "bg-success/5 border-success/30 text-success",
                            isNoMeet && "bg-surface-container-low border-surface-container text-on-surface-variant",
                            isMissing && "bg-warning/10 border-warning/40 text-warning-deep dark:text-warning"
                          )}
                          title={
                            isComplete
                              ? `Domingo ${formatDate(sun.date)}: Frequência registrada`
                              : isNoMeet
                                ? `Domingo ${formatDate(sun.date)}: Sem reunião`
                                : `Domingo ${formatDate(sun.date)}: Frequência não registrada`
                          }
                        >
                          <span className="text-[11px] font-bold block">
                            {formatDate(sun.date)}
                          </span>
                          <span className="text-[9px] font-medium block truncate max-w-[52px]">
                            {isComplete ? "Registrada" : isNoMeet ? "Sem reunião" : "Pendente"}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 mt-2 text-[10px] text-on-surface-variant">
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-success shrink-0" />
                      <span>Registrada</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-surface-container-highest shrink-0" />
                      <span>Sem reunião</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-warning shrink-0" />
                      <span>Pendente</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
        {showQuarterInfo && (
          <AppBottomSheet
            title="Trimestres"
            isOpen={showQuarterInfo}
            onClose={() => setShowQuarterInfo(false)}
            actions={
              <PrimaryButton onClick={() => setShowQuarterInfo(false)}>
                Entendi
              </PrimaryButton>
            }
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
        )}

        {showQualityInfo && (
          <AppBottomSheet
            title="Qualidade dos Registros"
            isOpen={showQualityInfo}
            onClose={() => setShowQualityInfo(false)}
            actions={
              <PrimaryButton onClick={() => setShowQualityInfo(false)}>
                Entendi
              </PrimaryButton>
            }
          >
            <div className="space-y-4">
              <div className="py-2 border-b border-surface-container">
                <span className="font-medium text-on-surface block mb-1">
                  Domingos sem reunião
                </span>
                <span className="text-on-surface-variant text-sm">
                  Domingos no período em que as reuniões foram canceladas (ex:
                  Conferência de Estaca).
                </span>
              </div>
              <div className="py-2 border-b border-surface-container">
                <span className="font-medium text-on-surface block mb-1">
                  Frequências não registradas
                </span>
                <span className="text-on-surface-variant text-sm">
                  Domingos esperados sem lançamento de frequência e sem registro
                  de &apos;sem reunião&apos;.
                </span>
              </div>
            </div>
          </AppBottomSheet>
        )}

        {!!orgSheetData && (
          <AppBottomSheet
            title={orgSheetData ? (ORG_LABELS[orgSheetData.orgName] || orgSheetData.orgName) : "Detalhes da Organização"}
            isOpen={!!orgSheetData}
            onClose={() => setOrgSheetData(null)}
          >
            <div className="space-y-4">
              <div className="pb-3 border-b border-surface-container/60">
                <p className="text-sm text-on-surface-variant font-medium">
                  {orgSheetData?.totalMembers}{" "}
                  {orgSheetData?.totalMembers === 1 ? "membro" : "membros"}{" "}
                  &middot; Média de {Math.round(orgSheetData?.avg || 0)}{" "}
                  {Math.round(orgSheetData?.avg || 0) === 1 ? "participante" : "participantes"} por reunião
                </p>
              </div>

              {orgSheetData && orgSheetData.absentIds.length > 0 && (
                <div className="bg-error-container/20 border border-error-container/50 p-3.5 rounded-xl flex items-start gap-3">
                  <MaterialSymbol
                    name="error"
                    className="text-error mt-0.5 shrink-0"
                    size={20}
                  />
                  <div>
                    <h4 className="text-sm font-bold text-on-error-container">
                      Sem presença recente
                    </h4>
                    <p className="text-xs text-on-error-container/90 mt-0.5 leading-relaxed">
                      {orgSheetData.absentIds.length}{" "}
                      {orgSheetData.absentIds.length === 1
                        ? "membro"
                        : "membros"}{" "}
                      desta organização{" "}
                      {orgSheetData.absentIds.length === 1 ? "está" : "estão"}{" "}
                      sem presença registrada nas reuniões sacramentais mais recentes.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                <FilterChip
                  label="Redução recente"
                  isSelected={orgSheetTab === "reducao"}
                  onClick={() => setOrgSheetTab("reducao")}
                />
                <FilterChip
                  label="Alta constância"
                  isSelected={orgSheetTab === "constancia"}
                  onClick={() => setOrgSheetTab("constancia")}
                />
              </div>

              {orgSheetTab === "reducao" && (
                <div>
                  {orgSheetData?.attentionIds.length === 0 ? (
                    <p className="text-sm text-on-surface-variant italic py-6 text-center">
                      Nenhum membro nesta situação no momento.
                    </p>
                  ) : (
                    <div className="divide-y divide-surface-container/40">
                      {orgSheetData?.attentionIds.map((id) => {
                        const m = allMembers.find((mem) => mem.id === id);
                        if (!m) return null;
                        let statusText = "Atenção necessária";
                        let statusColor = "text-warning-deep";
                        if (dropMembers.some((mem) => mem.id === id)) {
                          statusText = "↓ Redução recente";
                          statusColor = "text-warning-deep";
                        } else if (
                          participationStats[
                            "Sem participação recente"
                          ]?.includes(id) ||
                          absent4PlusMembers.some((mem) => mem.id === id)
                        ) {
                          statusText = "Sem participação recente";
                          statusColor = "text-error";
                        } else if (
                          participationStats["Baixa constância"]?.includes(id)
                        ) {
                          statusText = "Baixa constância";
                          statusColor = "text-warning-deep";
                        } else if (
                          participationStats["Constância variável"]?.includes(id)
                        ) {
                          statusText = "Constância variável";
                          statusColor = "text-primary";
                        }
                        
                        const stats = analytics?.retention.memberStats?.[m.id];
                        const presencesStr = stats
                          ? `${stats.presentCount} de ${stats.totalEligible} domingos`
                          : null;

                        const metricSummary = presencesStr
                          ? `${statusText} · ${presencesStr}`
                          : statusText;

                        return (
                          <SheetMemberRow
                            key={m.id}
                            name={m.fullName}
                            subtitle={getMemberAttendanceGroup(m)}
                            metricText={metricSummary}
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
                  {orgSheetData?.frequentIds.length === 0 ? (
                    <p className="text-sm text-on-surface-variant italic py-6 text-center">
                      Nenhum membro classificado nesta categoria.
                    </p>
                  ) : (
                    <div className="divide-y divide-surface-container/40">
                      {orgSheetData?.frequentIds.map((id) => {
                        const m = allMembers.find((mem) => mem.id === id);
                        if (!m) return null;
                        const stats = analytics?.retention.memberStats?.[m.id];
                        const presencesStr = stats
                          ? `${stats.presentCount} de ${stats.totalEligible} domingos`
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
            title={sheetData?.title || "Detalhes"}
            isOpen={!!sheetData}
            onClose={() => setSheetData(null)}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-surface-container/60">
                <p className="text-xs sm:text-sm text-on-surface-variant font-medium">
                  {sheetData?.memberIds?.length || 0}{" "}
                  {sheetData?.memberIds?.length === 1 ? "membro" : "membros"}
                </p>
                {sheetData?.infoDescription && (
                  <button
                    type="button"
                    onClick={() =>
                      setInfoModalData({
                        title: sheetData.title,
                        description: sheetData.infoDescription!,
                      })
                    }
                    className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
                  >
                    <MaterialSymbol name="info" size={15} />
                    Regras e critérios
                  </button>
                )}
              </div>

              <div className="divide-y divide-surface-container/40">
                {(!sheetData?.memberIds || sheetData.memberIds.length === 0) ? (
                  <p className="text-on-surface-variant text-center py-8">
                    Nenhum membro nesta lista.
                  </p>
                ) : (
                  sheetData.memberIds.map((id) => {
                    const member = allMembers.find((m) => m.id === id);
                    if (!member) return null;
                    const subtitle = sheetData?.subtitleMap?.[id];
                    
                    let statsText = subtitle?.text;
                    let statsColor = subtitle?.isGreen ? "text-success" : "text-error";

                    if (sheetData?.title && ["Alta constância", "Constância variável", "Baixa constância", "Sem participação recente"].includes(sheetData.title)) {
                      const stats = analytics?.retention.memberStats?.[member.id];
                      if (stats) {
                        statsText = `${stats.presentCount} de ${stats.totalEligible} domingos`;
                        if (sheetData.title === "Alta constância") statsColor = "text-success";
                        else if (sheetData.title === "Constância variável") statsColor = "text-primary";
                        else if (sheetData.title === "Baixa constância") statsColor = "text-warning-deep";
                        else if (sheetData.title === "Sem participação recente") statsColor = "text-error";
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

        {/* Modal Para acompanhar agora */}
        {attentionCategory !== null && (
          <AppBottomSheet
            title={
              attentionCategory === "contact_recent"
                ? `Sem presença recente (${absent4PlusMembers.length})`
                : attentionCategory === "drop"
                  ? `Redução recente (${dropMembers.length})`
                  : attentionCategory === "returned"
                    ? `Retornos observados (${returnedMembers.length})`
                    : "Para acompanhar agora"
            }
            isOpen={attentionCategory !== null}
            onClose={() => setAttentionCategory(null)}
          >
            <div>
              {/* Sem presença recente */}
              {attentionCategory === "contact_recent" && (
                <div className="divide-y divide-surface-container/40">
                  {absent4PlusMembers.length === 0 ? (
                    <p className="text-on-surface-variant text-center py-8">
                      Nenhum membro nesta categoria.
                    </p>
                  ) : (
                    absent4PlusMembers.map((m) => (
                      <SheetMemberRow
                        key={m.id}
                        name={m.fullName}
                        subtitle={getMemberAttendanceGroup(m)}
                        metricText={`${m.consecutiveAbsences} reuniões sem presença`}
                        metricColor="text-error"
                        phone={m.phone}
                        onClick={() => setSelectedMemberForProfile(m)}
                      />
                    ))
                  )}
                </div>
              )}

              {/* Sinal de queda recente */}
              {attentionCategory === "drop" && (
                <div className="divide-y divide-surface-container/40">
                  {dropMembers.length === 0 ? (
                    <p className="text-on-surface-variant text-center py-8">
                      Nenhum membro nesta categoria.
                    </p>
                  ) : (
                    dropMembers.map((m) => (
                      <SheetMemberRow
                        key={m.id}
                        name={m.fullName}
                        subtitle={getMemberAttendanceGroup(m)}
                        metricText={`Antes: ${m.antesPresentes} presenças → Agora: ${m.agoraFaltas} ausências`}
                        metricColor="text-warning-deep"
                        phone={m.phone}
                        onClick={() => setSelectedMemberForProfile(m)}
                      />
                    ))
                  )}
                </div>
              )}

              {/* Retornaram recentemente */}
              {attentionCategory === "returned" && (
                <div className="divide-y divide-surface-container/40">
                  {returnedMembers.length === 0 ? (
                    <p className="text-on-surface-variant text-center py-8">
                      Nenhum membro nesta categoria.
                    </p>
                  ) : (
                    returnedMembers.map((m) => (
                      <SheetMemberRow
                        key={m.id}
                        name={m.fullName}
                        subtitle={getMemberAttendanceGroup(m)}
                        metricText={`Retornou após ${m.priorAbsences} ausências`}
                        metricColor="text-success"
                        phone={m.phone}
                        onClick={() => setSelectedMemberForProfile(m)}
                      />
                    ))
                  )}
                </div>
              )}
            </div>
          </AppBottomSheet>
        )}

        {/* Bottom Sheet de Retenção de Membros Novos */}
        {isRetentionSheetOpen && (
          <AppBottomSheet
            title="Retenção de membros novos"
            isOpen={isRetentionSheetOpen}
            onClose={() => setIsRetentionSheetOpen(false)}
          >
            <div className="space-y-3">
              <div className="space-y-2.5 pb-2.5 border-b border-surface-container/60">
                <div className="flex items-center justify-between">
                  <p className="text-xs sm:text-sm text-on-surface-variant font-medium">
                    {retentionData?.totalBaptized || 0}{" "}
                    {retentionData?.totalBaptized === 1
                      ? "membro batizado"
                      : "membros batizados"}{" "}
                    &middot; {retentionData?.activeCount || 0} ativos (
                    {retentionData?.retentionRate || 0}%)
                  </p>
                  <button
                    type="button"
                    onClick={openRetentionInfo}
                    className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
                  >
                    <MaterialSymbol name="info" size={15} />
                    Critério da Estaca
                  </button>
                </div>

                {retentionData && retentionData.totalBaptized > 0 && (
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    <FilterChip
                      label={`Todos (${retentionData.totalBaptized})`}
                      isSelected={retentionStatusFilter === "all"}
                      onClick={() => setRetentionStatusFilter("all")}
                    />
                    <FilterChip
                      label={`Ativos (${retentionData.activeCount})`}
                      isSelected={retentionStatusFilter === "active"}
                      onClick={() => setRetentionStatusFilter("active")}
                    />
                    <FilterChip
                      label={`Inativos (${retentionData.inactiveCount})`}
                      isSelected={retentionStatusFilter === "inactive"}
                      onClick={() => setRetentionStatusFilter("inactive")}
                    />
                  </div>
                )}
              </div>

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
                      Não há membros novos{" "}
                      {retentionStatusFilter !== "all"
                        ? "nesta categoria "
                        : ""}
                      no período analisado.
                    </p>
                  </div>
                ) : (
                  filteredRetentionList.map((item) => {
                    const baptismFormatted = formatFullDate(item.baptismDate);
                    const lastPresenceFormatted = item.lastPresenceDate
                      ? formatFullDate(item.lastPresenceDate)
                      : "Sem presença registrada";
                    const mem = allMembers.find((m) => m.id === item.memberId) || item.member;
                    const memPhone = mem?.phone;

                    return (
                      <SheetMemberRow
                        key={item.memberId}
                        name={item.fullName}
                        subtitle={`Batismo: ${baptismFormatted} • Última presença: ${lastPresenceFormatted}`}
                        badge={
                          <StatusChip
                            label={item.isActive ? "Ativo" : "Inativo"}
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
            </div>
          </AppBottomSheet>
        )}

        {/* Bottom Sheet de Membros Novos com Sacerdócio */}
        {isAaronicSheetOpen && (
          <AppBottomSheet
            title="Sacerdócio membros novos"
            isOpen={isAaronicSheetOpen}
            onClose={() => setIsAaronicSheetOpen(false)}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-surface-container/60">
                <p className="text-xs sm:text-sm text-on-surface-variant font-medium">
                  {aaronicPriesthoodData.totalMen}{" "}
                  {aaronicPriesthoodData.totalMen === 1 ? "homem batizado" : "homens batizados"}{" "}
                  &middot; {aaronicPriesthoodData.withPriesthoodCount} com Sacerdócio (
                  {aaronicPriesthoodData.percentage}%)
                </p>
                <button
                  type="button"
                  onClick={openAaronicInfo}
                  className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
                >
                  <MaterialSymbol name="info" size={15} />
                  Orientações
                </button>
              </div>

              <div className="space-y-5">
                {/* Seção 1: Não receberam o sacerdócio */}
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                    <MaterialSymbol name="schedule" size={18} className="text-warning-deep" />
                    <h4 className="text-sm font-bold text-on-surface">
                      Aguardando Sacerdócio Aarônico ({aaronicPriesthoodData.withoutPriesthoodCount})
                    </h4>
                  </div>

                  {aaronicPriesthoodData.withoutPriesthoodList.length === 0 ? (
                    <p className="text-xs text-on-surface-variant italic py-3 text-center">
                      Nenhum homem novo membro aguardando ordenação no período.
                    </p>
                  ) : (
                    <div className="divide-y divide-surface-container/40">
                      {aaronicPriesthoodData.withoutPriesthoodList.map((m) => {
                        const bDate = getMemberBaptismDate(m);
                        const formattedBDate = bDate ? formatDisplayDate(bDate) : "Data não informada";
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

                {/* Seção 2: Receberam o sacerdócio */}
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                    <MaterialSymbol name="military_tech" size={18} className="text-success" />
                    <h4 className="text-sm font-bold text-on-surface">
                      Receberam o Sacerdócio Aarônico ({aaronicPriesthoodData.withPriesthoodCount})
                    </h4>
                  </div>

                  {aaronicPriesthoodData.withPriesthoodList.length === 0 ? (
                    <p className="text-xs text-on-surface-variant italic py-3 text-center">
                      Nenhum homem novo membro com ordenação registrada no período.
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
                          ? `Ordenado em ${formattedOrdDate}${formattedBDate ? ` • Batismo: ${formattedBDate}` : ''}`
                          : `Sacerdócio Aarônico recebido${formattedBDate ? ` • Batismo: ${formattedBDate}` : ''}`;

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
              </div>
            </div>
          </AppBottomSheet>
        )}

        {/* Bottom Sheet de Chamados da Unidade */}
        {isCallingsSheetOpen && (
          <AppBottomSheet
            title={`Chamados da Unidade (${callingsAnalytics.occupiedCallings}/${callingsAnalytics.totalCallings})`}
            isOpen={isCallingsSheetOpen}
            onClose={() => setIsCallingsSheetOpen(false)}
          >
            <div className="space-y-4">
              <div className="space-y-2.5 pb-2.5 border-b border-surface-container/60">
                <div className="flex items-center justify-between">
                  <p className="text-xs sm:text-sm text-on-surface-variant font-medium">
                    {callingsAnalytics.membersWithCallingCount}{" "}
                    {callingsAnalytics.membersWithCallingCount === 1 ? "membro com chamado" : "membros com chamado"}{" "}
                    &middot; {callingsAnalytics.occupancyRate}% de ocupação
                  </p>
                  <button
                    type="button"
                    onClick={openCallingsInfo}
                    className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
                  >
                    <MaterialSymbol name="info" size={15} />
                    Critérios e ordenação
                  </button>
                </div>

                {/* Filtro em pílulas */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5 no-scrollbar flex-nowrap">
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
                    label={`Com chamado (${callingsAnalytics.membersWithCallingList.length})`}
                    isSelected={callingsSheetFilter === "with_calling"}
                    onClick={() => setCallingsSheetFilter("with_calling")}
                  />
                  <FilterChip
                    label={`Mais de 1 chamado (${callingsAnalytics.membersWithMultipleCallingsList.length})`}
                    isSelected={callingsSheetFilter === "multiple"}
                    onClick={() => setCallingsSheetFilter("multiple")}
                  />
                </div>
              </div>

              <div className="space-y-6">
                {/* Seção 1: Membros presentes sem chamado designado */}
                {(callingsSheetFilter === "all" || callingsSheetFilter === "without_calling") && (
                  <div>
                    <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                      <MaterialSymbol name="person_search" size={18} className="text-warning-deep" />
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

                {/* Seção 2: Membros com chamado */}
                {(callingsSheetFilter === "all" || callingsSheetFilter === "with_calling") && (
                  <div>
                    <div className="flex items-center gap-2 mb-2 pb-1 border-b border-surface-container/60">
                      <MaterialSymbol name="assignment_ind" size={18} className="text-primary" />
                      <h4 className="text-sm font-bold text-on-surface">
                        Membros com chamado ({callingsAnalytics.membersWithCallingList.length})
                      </h4>
                    </div>

                    {callingsAnalytics.membersWithCallingList.length === 0 ? (
                      <p className="text-xs text-on-surface-variant italic py-3 text-center">
                        Nenhum chamado atribuído a membros no momento.
                      </p>
                    ) : (
                      <div className="divide-y divide-surface-container/40">
                        {callingsAnalytics.membersWithCallingList.map(({ member, callings }) => {
                          const callingsStr = callings.map((c) => `${c.organization} — ${c.title}`).join(" • ");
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
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Seção 3: Membros com mais de 1 chamado */}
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
                        Nenhum membro possui mais de um chamado atribuído.
                      </p>
                    ) : (
                      <div className="divide-y divide-surface-container/40">
                        {callingsAnalytics.membersWithMultipleCallingsList.map(({ member, callings }) => {
                          const callingsStr = callings.map((c) => `${c.organization} — ${c.title}`).join(" • ");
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
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </AppBottomSheet>
        )}

        {/* Bottom Sheet: Presença por Grupos Familiares */}
        {isFamilySheetOpen && (
          <AppBottomSheet
            title="Presença por Grupos Familiares"
            isOpen={isFamilySheetOpen}
            onClose={() => setIsFamilySheetOpen(false)}
          >
            <div className="space-y-4">
              <div className="space-y-2.5 pb-2.5 border-b border-surface-container/60">
                <div className="flex items-center justify-between">
                  <p className="text-xs sm:text-sm text-on-surface-variant font-medium">
                    {familySummary?.totalFamilies || 0}{" "}
                    {familySummary?.totalFamilies === 1 ? "grupo familiar cadastrado" : "grupos familiares cadastrados"}{" "}
                    &middot; {familySummary?.plenasPercentage || 0}% presença plena
                  </p>
                  <button
                    type="button"
                    onClick={openFamilyInfo}
                    className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
                  >
                    <MaterialSymbol name="info" size={15} />
                    Critérios
                  </button>
                </div>

                {/* Filtro em pílulas */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5 no-scrollbar flex-nowrap">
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

              {/* Lista de famílias */}
              <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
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
                          <p className="text-xs text-on-surface-variant mt-0.5">
                            {fam.presentCount} de {fam.totalFamilyMembers}{" "}
                            {fam.totalFamilyMembers === 1 ? "membro participou" : "membros participaram"}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0",
                            fam.status === "plena"
                              ? "bg-success/15 text-success"
                              : fam.status === "parcial"
                                ? "bg-primary/15 text-primary"
                                : "bg-warning/15 text-warning-deep dark:text-warning"
                          )}
                        >
                          {fam.status === "plena"
                            ? "Plena"
                            : fam.status === "parcial"
                              ? "Parcial"
                              : "Ausente"}
                        </span>
                      </div>

                      {/* Lista dos integrantes */}
                      <div className="space-y-1.5 pt-1.5 border-t border-outline-variant/20">
                        {fam.members.map((m) => {
                          const fullMember = allMembers.find((mem) => mem.id === m.memberId);
                          return (
                            <div
                              key={m.memberId}
                              onClick={() => fullMember && setSelectedMemberForProfile(fullMember)}
                              className={cn(
                                "flex items-center justify-between text-xs py-1 px-1 rounded-lg transition-colors",
                                fullMember ? "hover:bg-surface-container-low cursor-pointer" : ""
                              )}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={cn(
                                    "w-2 h-2 rounded-full shrink-0",
                                    m.presentCount > 0 ? "bg-success" : "bg-outline-variant/40"
                                  )}
                                />
                                <span className="font-medium text-on-surface truncate">
                                  {m.fullName}
                                </span>
                                <span className="text-[10px] text-on-surface-variant shrink-0 bg-surface-container-high px-1.5 py-0.2 rounded font-normal">
                                  {formatFamilyRole(m.role)}
                                </span>
                              </div>
                              <span
                                className={cn(
                                  "font-medium shrink-0 ml-2",
                                  m.presentCount > 0 ? "text-on-surface" : "text-on-surface-variant/70"
                                )}
                              >
                                {m.presentCount} {m.presentCount === 1 ? "presença" : "presenças"}
                              </span>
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
            title={infoModalData?.title || "Informações"}
            isOpen={!!infoModalData}
            onClose={() => setInfoModalData(null)}
            actions={
              <PrimaryButton onClick={() => setInfoModalData(null)}>
                Entendi
              </PrimaryButton>
            }
          >
            <p className="text-on-surface-variant whitespace-pre-wrap">
              {infoModalData?.description}
            </p>

            {infoModalData?.link && (
              <a
                href={infoModalData.link}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 text-primary font-medium hover:underline"
              >
                <MaterialSymbol name="open_in_new" className=" text-[18px]" />
                {infoModalData.linkLabel || "Acessar link"}
              </a>
            )}
          </AppBottomSheet>
        )}

        {/* Menu de Exportação */}
        {isExportMenuOpen && (
          <AppBottomSheet
            title="Exportar dados"
            isOpen={isExportMenuOpen}
            onClose={() => !isAnyExporting && setIsExportMenuOpen(false)}
          >
          <div className="flex flex-col gap-3">
            {/* 1. Botão Relatório Executivo */}
            <div
              className={cn(
                "flex items-start gap-4 p-4 rounded-xl border transition-colors",
                isAnyExporting ? "opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container" : "cursor-pointer bg-surface border-surface-container hover:bg-surface-container-low hover:border-primary/30"
              )}
              onClick={() => !isAnyExporting && handleExportExecutivePdf()}
            >
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                {isExportingExecutivePdf ? (
                  <MaterialSymbol name="progress_activity" className="animate-spin text-xl" />
                ) : (
                  <MaterialSymbol name="summarize" className="text-xl" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-on-surface text-[15px]">
                  Relatório Executivo de Reunião
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] font-bold tracking-wider uppercase bg-primary/10 text-primary px-1.5 py-0.5 rounded">
                    PDF
                  </span>
                  <p className="text-[13px] text-on-surface-variant line-clamp-2 leading-snug">
                    {isExportingExecutivePdf 
                      ? "Gerando relatório executivo..." 
                      : "Documento conciso de 3 páginas com indicadores, acompanhamento e espaço para deliberações da reunião."}
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Botão Relatório Analítico */}
            <div
              className={cn(
                "flex items-start gap-4 p-4 rounded-xl border transition-colors",
                isAnyExporting ? "opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container" : "cursor-pointer bg-surface border-surface-container hover:bg-surface-container-low hover:border-primary/30"
              )}
              onClick={() => !isAnyExporting && handleExportPdf()}
            >
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                {isExportingPdf ? (
                  <MaterialSymbol name="progress_activity" className="animate-spin text-xl" />
                ) : (
                  <MaterialSymbol name="description" className="text-xl" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-on-surface text-[15px]">
                  Relatório Analítico da Unidade
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] font-bold tracking-wider uppercase bg-primary/10 text-primary px-1.5 py-0.5 rounded">
                    PDF
                  </span>
                  <p className="text-[13px] text-on-surface-variant line-clamp-2 leading-snug">
                    {isExportingPdf 
                      ? "Gerando relatório..." 
                      : "Relatório detalhado com evolução, constância, organizações e listas nominais completas."}
                  </p>
                </div>
              </div>
            </div>

            {/* 3. Botão Excel */}
            <div
              className={cn(
                "flex items-start gap-4 p-4 rounded-xl border transition-colors",
                isAnyExporting ? "opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container" : "cursor-pointer bg-surface border-surface-container hover:bg-surface-container-low hover:border-primary/30"
              )}
              onClick={() => !isAnyExporting && handleExportExcel()}
            >
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-success/10 flex items-center justify-center text-success">
                {isExportingExcel ? (
                  <MaterialSymbol name="progress_activity" className="animate-spin text-xl" />
                ) : (
                  <MaterialSymbol name="table" className="text-xl" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-on-surface text-[15px]">
                  Dados completos da unidade
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] font-bold tracking-wider uppercase bg-success/10 text-success px-1.5 py-0.5 rounded">
                    Excel
                  </span>
                  <p className="text-[13px] text-on-surface-variant line-clamp-2 leading-snug">
                    {isExportingExcel
                      ? "Gerando planilha..."
                      : "Planilha detalhada com participantes, histórico, organizações e acompanhamento."}
                  </p>
                </div>
              </div>
            </div>

            {/* 4. Botão Organização */}
            <div
              className={cn(
                "flex items-start gap-4 p-4 rounded-xl border transition-colors",
                isAnyExporting ? "opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container" : "cursor-pointer bg-surface border-surface-container hover:bg-surface-container-low hover:border-primary/30"
              )}
              onClick={() => {
                if (!isAnyExporting) {
                  setIsExportMenuOpen(false);
                  setTimeout(() => setIsOrgSelectionMenuOpen(true), 300);
                }
              }}
            >
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-secondary/10 flex items-center justify-center text-secondary">
                <MaterialSymbol name="group" className="text-xl" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-on-surface text-[15px]">
                  Relatório por organização
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-[13px] text-on-surface-variant line-clamp-2 leading-snug">
                    Gerar relatório específico para uma organização.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </AppBottomSheet>
        )}

        {/* Menu de Escolha de Organização */}
        {isOrgSelectionMenuOpen && (
          <AppBottomSheet
            title="Escolha a organização"
            isOpen={isOrgSelectionMenuOpen}
            onClose={() => setIsOrgSelectionMenuOpen(false)}
          >
            <div className="flex flex-col gap-2">
              {ORGANIZATION_OPTIONS.map((org) => (
                <div
                  key={org.value}
                  className="flex items-center justify-between p-4 rounded-xl border border-surface-container bg-surface cursor-pointer hover:bg-surface-container-low hover:border-primary/30 transition-colors"
                  onClick={() => {
                    setSelectedOrgForExport(org);
                    setIsOrgSelectionMenuOpen(false);
                    setTimeout(() => setIsOrgFormatMenuOpen(true), 300);
                  }}
                >
                  <p className="font-medium text-on-surface">{org.label}</p>
                  <MaterialSymbol name="chevron_right" className="text-on-surface-variant" />
                </div>
              ))}
            </div>
          </AppBottomSheet>
        )}

        {/* Menu de Escolha de Formato (Organização) */}
        {isOrgFormatMenuOpen && (
          <AppBottomSheet
            title={selectedOrgForExport?.label || "Exportar dados"}
            isOpen={isOrgFormatMenuOpen}
            onClose={() => !isAnyExporting && setIsOrgFormatMenuOpen(false)}
          >
            <div className="flex flex-col gap-3">
              <div
                className={cn(
                  "flex items-start gap-4 p-4 rounded-xl border transition-colors",
                  isAnyExporting ? "opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container" : "cursor-pointer bg-surface border-surface-container hover:bg-surface-container-low hover:border-primary/30"
                )}
                onClick={() => !isAnyExporting && handleExportOrgPdf()}
              >
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                  {isExportingPdf ? (
                    <MaterialSymbol name="progress_activity" className="animate-spin text-xl" />
                  ) : (
                    <MaterialSymbol name="description" className="text-xl" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-on-surface text-[15px]">
                    PDF da organização
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] font-bold tracking-wider uppercase bg-primary/10 text-primary px-1.5 py-0.5 rounded">
                      PDF
                    </span>
                    <p className="text-[13px] text-on-surface-variant line-clamp-2 leading-snug">
                      {isExportingPdf
                        ? "Gerando relatório..."
                        : "Resumo da organização, constância e acompanhamento."}
                    </p>
                  </div>
                </div>
              </div>

              <div
                className={cn(
                  "flex items-start gap-4 p-4 rounded-xl border transition-colors",
                  isAnyExporting ? "opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container" : "cursor-pointer bg-surface border-surface-container hover:bg-surface-container-low hover:border-primary/30"
                )}
                onClick={() => !isAnyExporting && handleExportOrgExcel()}
              >
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-success/10 flex items-center justify-center text-success">
                  {isExportingExcel ? (
                    <MaterialSymbol name="progress_activity" className="animate-spin text-xl" />
                  ) : (
                    <MaterialSymbol name="table" className="text-xl" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-on-surface text-[15px]">
                    Excel da organização
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] font-bold tracking-wider uppercase bg-success/10 text-success px-1.5 py-0.5 rounded">
                      Excel
                    </span>
                    <p className="text-[13px] text-on-surface-variant line-clamp-2 leading-snug">
                      {isExportingExcel
                        ? "Gerando planilha..."
                        : "Lista de membros, histórico e acompanhamento."}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </AppBottomSheet>
        )}

        {/* Modal de Perfil do Membro (Abertura in-place sem descarregar a página de Indicadores) */}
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
