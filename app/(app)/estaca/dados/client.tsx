"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";

import { useAuth } from "@/components/auth-provider";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { db } from "@/lib/storage";
import { Policies } from "@/lib/auth/permissions";
import {
  canAccessAllStakeUnits,
  getUserResponsibleUnitIds,
} from "@/lib/services/account-permissions";
import { cn, getMemberAttendanceGroup } from "@/lib/utils";
import {
  getStakeAnalytics,
  type ConstancyBucketKey,
  type StakeOrgAttendanceItem,
  type StakePeriodType,
  type StakeUnitParticipationItem,
} from "@/lib/analytics/stake-metrics";
import { formatFamilyRole, type FamilyAttendanceStatus } from "@/lib/analytics/family-attendance";
import {
  generateStakeInsights,
  type InsightActionTarget,
} from "@/lib/analytics/insights-engine";
import type { MonthlyCohortSummary } from "@/lib/analytics/new-member-retention";
import type { Member } from "@/lib/types";
import { AttendanceOverview } from "@/components/indicators/AttendanceOverview";
import { StakeUnitsComparisonPanel } from "@/components/indicators/CompareStakeUnits";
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
import { AttendanceHistogramCard } from "@/components/indicators/AttendanceHistogramCard";
import { BarList, type BarListItem } from "@/components/design-system/charts";

import {
  AppBottomSheet,
  EmptyState,
  ErrorState,
  FilterChip,
  IconBadge,
  IconButton,
  MaterialSymbol,
  MetricCard,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  Select,
  SheetMemberRow,
  SkeletonPage,
  SlidingTabs,
  StatusChip,
  toast,
} from "@/components/design-system";
import type { StakePdfSectionOptions } from "@/components/stake/ExportStakeIndicatorsSheet";
import type { StakeReportMode } from "@/lib/export/reports/stake-report";

const AttentionMembersSheet = dynamic(
  () => import("@/components/indicators/AttentionMembersSheet").then((m) => m.AttentionMembersSheet),
  { ssr: false }
);

const ExportStakeIndicatorsSheet = dynamic(
  () => import("@/components/stake/ExportStakeIndicatorsSheet").then((m) => m.ExportStakeIndicatorsSheet),
  { ssr: false }
);

function toSafeExportSlug(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

const MemberProfileSheet = dynamic(
  () => import("@/components/MemberProfileSheet").then((m) => m.MemberProfileSheet),
  { ssr: false }
);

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

type StakeTabKey = "overview" | "frequency" | "care" | "quality";

function formatFullDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

export default function EstacaDadosClient() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { stake, units: scopeUnits } = useStakeScope();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [retrySeed, setRetrySeed] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const currentQuarter = Math.floor(currentMonth / 3) + 1;

  const [year, setYear] = useState<number>(currentYear);
  const [periodType, setPeriodType] = useState<StakePeriodType>("quarter");
  const [quarter, setQuarter] = useState<number>(currentQuarter);
  const [month, setMonth] = useState<number>(currentMonth);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("all");
  const [retentionFilter, setRetentionFilter] = useState<string>("last-12-months");
  const [activeTab, setActiveTab] = useState<StakeTabKey>("overview");

  // Modais e BottomSheets
  const [showQuarterInfo, setShowQuarterInfo] = useState(false);
  const [infoModalData, setInfoModalData] = useState<{
    title: string;
    description: string;
  } | null>(null);
  const [selectedUnitAction, setSelectedUnitAction] =
    useState<StakeUnitParticipationItem | null>(null);
  const [attentionCategory, setAttentionCategory] = useState<
    "contact_recent" | "drop" | "returned" | null
  >(null);
  const [selectedConstancyBucket, setSelectedConstancyBucket] =
    useState<ConstancyBucketKey | null>(null);
  const [isRetentionSheetOpen, setIsRetentionSheetOpen] = useState(false);
  const [retentionSheetTab, setRetentionSheetTab] = useState<
    "units" | "active" | "inactive" | "cohorts" | "cohort_members"
  >("units");
  const [selectedCohort, setSelectedCohort] = useState<MonthlyCohortSummary | null>(null);
  const [isAaronicSheetOpen, setIsAaronicSheetOpen] = useState(false);
  const [aaronicSheetFilter, setAaronicSheetFilter] = useState<"all" | "with" | "awaiting">("all");
  const [selectedOrg, setSelectedOrg] = useState<StakeOrgAttendanceItem | null>(null);
  const [isFamilySheetOpen, setIsFamilySheetOpen] = useState(false);
  const [selectedFamilyCategory, setSelectedFamilyCategory] = useState<
    FamilyAttendanceStatus | "all"
  >("all");
  const [isCallingsSheetOpen, setIsCallingsSheetOpen] = useState(false);
  const [memberListSheet, setMemberListSheet] = useState<{
    title: string;
    subtitle?: string;
    memberIds: string[];
  } | null>(null);
  const [selectedMemberForProfile, setSelectedMemberForProfile] = useState<Member | null>(null);
  const [isExportSheetOpen, setIsExportSheetOpen] = useState(false);
  const [hasOpenedExportSheet, setHasOpenedExportSheet] = useState(false);
  const [isExportingAnalyticalPdf, setIsExportingAnalyticalPdf] = useState(false);
  const [isExportingCompactPdf, setIsExportingCompactPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const canView = Policies.canViewStakeReports(user);
  const hasFullUnitAccess = !user || canAccessAllStakeUnits(user, stake?.id);
  const responsibleUnitIds = useMemo(() => {
    void dbTick;
    if (!user || !stake?.id) return [];
    return getUserResponsibleUnitIds(user, stake.id);
  }, [user, stake?.id, dbTick]);

  const effectiveSelectedUnitId =
    hasFullUnitAccess ||
    selectedUnitId === "all" ||
    responsibleUnitIds.includes(selectedUnitId)
      ? selectedUnitId
      : "all";

  useEffect(() => {
    if (
      !hasFullUnitAccess &&
      selectedUnitId !== "all" &&
      !responsibleUnitIds.includes(selectedUnitId)
    ) {
      setSelectedUnitId("all");
    }
  }, [hasFullUnitAccess, selectedUnitId, responsibleUnitIds]);

  const { analytics, analyticsError } = useMemo(() => {
    void retrySeed;
    if (!mounted || !canView || !stake?.id) {
      return { analytics: null, analyticsError: null as string | null };
    }
    try {
      const result = getStakeAnalytics(stake.id, {
        year,
        periodType,
        quarter,
        month,
        selectedUnitId: effectiveSelectedUnitId,
        retentionFilter,
      });
      return { analytics: result, analyticsError: null };
    } catch (err) {
      console.error("Stake analytics error:", err);
      return {
        analytics: null,
        analyticsError: "Não foi possível consolidar os indicadores da Estaca neste momento.",
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mounted,
    canView,
    stake?.id,
    year,
    periodType,
    quarter,
    month,
    effectiveSelectedUnitId,
    retentionFilter,
    dbTick,
    retrySeed,
  ]);

  const unitOptions = useMemo(() => {
    const list = [...scopeUnits].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    return list.filter((u) => {
      const isActiveMatch = u.active !== false || u.id === effectiveSelectedUnitId;
      if (!isActiveMatch) return false;
      return hasFullUnitAccess || responsibleUnitIds.includes(u.id);
    });
  }, [scopeUnits, effectiveSelectedUnitId, hasFullUnitAccess, responsibleUnitIds]);

  const exportPeriodLabel = useMemo(() => {
    if (periodType === "month") {
      return `${MONTHS[month] || ""} de ${year}`.trim();
    }
    if (periodType === "quarter") {
      return `${quarter}º Trimestre de ${year}`;
    }
    return `${year}`;
  }, [periodType, year, quarter, month]);

  const memberById = useMemo(() => {
    void dbTick;
    const map = new Map<string, Member>();
    if (!analytics) return map;
    if (analytics.isSingleUnitFilter && analytics.selectedUnit) {
      db.getMembers(analytics.selectedUnit.id).forEach((m) => map.set(m.id, m));
    }
    analytics.newMemberRetention.nominalList.forEach((item) => {
      if (item.member) map.set(item.member.id, item.member);
    });
    analytics.aaronicPriesthood.byUnit.forEach((u) => {
      u.awaitingMembers.forEach((m) => map.set(m.id, m));
      u.withPriesthoodMembers.forEach((m) => map.set(m.id, m));
    });
    if (analytics.alerts.nominal) {
      analytics.alerts.nominal.absent4PlusMembers.forEach((m) => map.set(m.id, m));
      analytics.alerts.nominal.dropMembers.forEach((m) => map.set(m.id, m));
      analytics.alerts.nominal.returnedMembers.forEach((m) => map.set(m.id, m));
    }
    return map;
  }, [analytics, dbTick]);

  const autoInsights = useMemo(() => {
    if (!analytics) return [];
    const hasPendingBannerAbove =
      Math.max(0, analytics.quality.expectedLocations - analytics.quality.recordedLocations) > 0;
    return generateStakeInsights(analytics, { hasPendingBannerAbove });
  }, [analytics]);

  if (!mounted || isAuthLoading) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <PageHeader
          title="Indicadores da Estaca"
          description={`Métricas consolidadas para acompanhar participação, retenção e saúde das unidades da ${stake.name}.`}
          className="py-0"
        />
        <SkeletonPage />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <EmptyState
          icon="lock"
          title="Acesso restrito"
          description="Você não possui permissão para visualizar os indicadores consolidados da Estaca."
        />
      </div>
    );
  }

  if (analyticsError) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <PageHeader
          title="Indicadores da Estaca"
          description={`Métricas consolidadas da ${stake.name}.`}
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

  if (!analytics) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <SkeletonPage />
      </div>
    );
  }

  const {
    summary,
    unitBreakdown,
    comparison,
    alerts,
    constancy,
    distribution,
    periodInsights,
    organizationAttendance,
    newMemberRetention,
    aaronicPriesthood,
    familyAttendance,
    unitCallings,
    quality,
    isSingleUnitFilter,
    selectedUnit,
  } = analytics;

  const isUnitAllowed = (unitId: string) =>
    hasFullUnitAccess || responsibleUnitIds.includes(unitId);

  const visibleUnitBreakdown = unitBreakdown.filter((u) => isUnitAllowed(u.unitId));
  const visibleAlertsByUnit = alerts.byUnit.filter((u) => isUnitAllowed(u.unitId));
  const visibleConstancyByUnit = constancy.byUnit.filter((u) => isUnitAllowed(u.unitId));
  const visibleRetentionUnits = newMemberRetention.units.filter((u) =>
    isUnitAllowed(u.unitId)
  );
  const visibleAaronicByUnit = aaronicPriesthood.byUnit.filter((u) =>
    isUnitAllowed(u.unitId)
  );
  const visibleSelectedOrgByUnit = selectedOrg
    ? selectedOrg.byUnit.filter((u) => isUnitAllowed(u.unitId))
    : [];
  const visibleFamilyByUnit = familyAttendance.byUnit.filter((u) =>
    isUnitAllowed(u.unitId)
  );
  const visibleCallingsByUnit = unitCallings.byUnit.filter((u) =>
    isUnitAllowed(u.unitId)
  );
  const visibleQualityByUnit = quality.byUnit.filter((u) => isUnitAllowed(u.unitId));

  const exportScopeLabel =
    isSingleUnitFilter && selectedUnit
      ? `Unidade: ${selectedUnit.name}`
      : hasFullUnitAccess
        ? `Todas as unidades (${visibleUnitBreakdown.length})`
        : `Escopo delegado (${visibleUnitBreakdown.length} ${visibleUnitBreakdown.length === 1 ? "unidade" : "unidades"})`;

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
      case "aaronic_awaiting":
        setAaronicSheetFilter("awaiting");
        setIsAaronicSheetOpen(true);
        break;
      case "callings_unassigned":
        setIsCallingsSheetOpen(true);
        break;
      case "retention":
        setRetentionSheetTab("units");
        setIsRetentionSheetOpen(true);
        break;
      case "quality_calendar":
        setActiveTab("quality");
        break;
      default:
        setActiveTab("frequency");
    }
  };

  const handleExportStakePdf = async (
    mode: StakeReportMode,
    sections: StakePdfSectionOptions
  ) => {
    try {
      if (mode === "compact") {
        setIsExportingCompactPdf(true);
      } else {
        setIsExportingAnalyticalPdf(true);
      }

      const [{ downloadStakeReportPdf }, { getStakeReportData }] = await Promise.all([
        import("@/lib/export/pdf"),
        import("@/lib/export/reports/stake-report"),
      ]);

      const exportAnalytics = hasFullUnitAccess
        ? analytics
        : getStakeAnalytics(stake.id, {
            year,
            periodType,
            quarter,
            month,
            selectedUnitId: effectiveSelectedUnitId,
            retentionFilter,
            allowedUnitIds: responsibleUnitIds,
          });

      const reportData = getStakeReportData(stake.name, exportPeriodLabel, exportAnalytics, {
        mode,
        includeRetention: sections.includeRetention,
        includeOrgFamiliesCallings: sections.includeOrgFamiliesCallings,
        includeQuality: sections.includeQuality,
        allowedUnitIds: hasFullUnitAccess ? undefined : responsibleUnitIds,
        scopeLabel: exportScopeLabel,
      });

      const prefix =
        mode === "compact" ? "Resumo_Executivo_Estaca" : "Indicadores_Estaca";
      const fileName = `${prefix}_${toSafeExportSlug(stake.name)}_${toSafeExportSlug(exportPeriodLabel)}.pdf`;

      await downloadStakeReportPdf(reportData, fileName);
      setIsExportSheetOpen(false);
      toast.success("Relatório da Estaca gerado com sucesso.");
    } catch (err) {
      console.error("Stake PDF export error:", err);
      toast.error("Não foi possível gerar o PDF da Estaca. Tente novamente.");
    } finally {
      setIsExportingAnalyticalPdf(false);
      setIsExportingCompactPdf(false);
    }
  };

  const handleExportStakeExcel = async () => {
    try {
      setIsExportingExcel(true);

      const [{ downloadStakeReportExcel }, { getStakeReportData }] = await Promise.all([
        import("@/lib/export/excel"),
        import("@/lib/export/reports/stake-report"),
      ]);

      const exportAnalytics = hasFullUnitAccess
        ? analytics
        : getStakeAnalytics(stake.id, {
            year,
            periodType,
            quarter,
            month,
            selectedUnitId: effectiveSelectedUnitId,
            retentionFilter,
            allowedUnitIds: responsibleUnitIds,
          });

      const reportData = getStakeReportData(stake.name, exportPeriodLabel, exportAnalytics, {
        mode: "analytical",
        includeRetention: true,
        includeOrgFamiliesCallings: true,
        includeQuality: true,
        allowedUnitIds: hasFullUnitAccess ? undefined : responsibleUnitIds,
        scopeLabel: exportScopeLabel,
      });

      const fileName = `Painel_Analitico_Estaca_${toSafeExportSlug(stake.name)}_${toSafeExportSlug(exportPeriodLabel)}.xlsx`;

      await downloadStakeReportExcel(reportData, fileName);
      setIsExportSheetOpen(false);
      toast.success("Planilha analítica da Estaca gerada com sucesso.");
    } catch (err) {
      console.error("Stake Excel export error:", err);
      toast.error("Não foi possível gerar a planilha da Estaca. Tente novamente.");
    } finally {
      setIsExportingExcel(false);
    }
  };

  const orgBarItems: BarListItem[] = organizationAttendance.items.map((org) => ({
    key: org.originalName,
    label: org.name,
    value: org.percent,
    displayValue: `${org.percent}%`,
    sublabel: (
      <span>
        {org.totalPresent}/{org.opportunityCount} presenças por oportunidade · média{" "}
        {org.avg.toLocaleString("pt-BR")}/dom.
      </span>
    ),
    trailing: (
      <MaterialSymbol name="chevron_right" size={18} className="text-on-surface-variant" />
    ),
    onClick: () => setSelectedOrg(org),
    ariaLabel: `Ver ${org.name} por unidade`,
  }));

  const pendingQualityCount = Math.max(0, quality.expectedLocations - quality.recordedLocations);
  const nominalCoveragePct =
    quality.completedSessions > 0
      ? Math.round((quality.sessionsWithNominalList / quality.completedSessions) * 100)
      : null;
  const manualCoveragePct =
    quality.completedSessions > 0
      ? Math.round((quality.sessionsWithManualCount / quality.completedSessions) * 100)
      : null;

  const transitionKey = `${year}-${periodType}-${quarter}-${month}-${effectiveSelectedUnitId}`;

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <PageHeader
        title="Indicadores da Estaca"
        description={
          isSingleUnitFilter && selectedUnit
            ? `Visualizando indicadores filtrados para ${selectedUnit.name} (${stake.name}).`
            : `Métricas consolidadas para acompanhar participação, retenção e saúde das unidades da ${stake.name}.`
        }
        action={
          isSingleUnitFilter ? (
            <SecondaryButton
              iconLeft="filter_alt_off"
              onClick={() => startTransition(() => setSelectedUnitId("all"))}
              className="text-xs min-h-11 px-3.5"
            >
              Ver toda a Estaca
            </SecondaryButton>
          ) : undefined
        }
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
            className="w-auto font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
          >
            {analytics.availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Tipo de período"
            value={periodType}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
              const next = e.target.value as StakePeriodType;
              startTransition(() => setPeriodType(next));
            }}
            className="w-auto font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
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
                className="w-auto font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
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
              className="w-auto font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
            >
              {MONTHS.map((m, i) => (
                <option key={i} value={i}>
                  {m}
                </option>
              ))}
            </Select>
          )}

          <Select
            aria-label="Filtrar por unidade"
            value={effectiveSelectedUnitId}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
              const next = e.target.value;
              startTransition(() => setSelectedUnitId(next));
            }}
            className="w-full sm:w-auto font-semibold min-h-11 max-w-full pl-3.5 pr-9 bg-surface-container-low border-surface-container shrink-0 cursor-pointer"
          >
            <option value="all">
              {hasFullUnitAccess
                ? `Todas as unidades (${analytics.activeUnitsCount})`
                : `Visão geral da Estaca (${analytics.activeUnitsCount} unidades)`}
            </option>
            {unitOptions.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
                {u.active === false ? " (Encerrada)" : ""}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-center justify-end w-full sm:w-auto shrink-0">
          <SecondaryButton
            iconLeft="download"
            onClick={() => {
              setHasOpenedExportSheet(true);
              setIsExportSheetOpen(true);
            }}
            className="w-full sm:w-auto min-h-11 px-4 text-sm font-semibold"
          >
            Exportar
          </SecondaryButton>
        </div>
      </div>

      {/* Navegação por domínios analíticos */}
      <div className="w-full overflow-x-auto hide-scrollbar">
        <SlidingTabs
          ariaLabel="Seções dos indicadores da Estaca"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as StakeTabKey)}
          items={[
            { id: "overview", label: "Visão geral" },
            { id: "frequency", label: "Frequência" },
            { id: "care", label: "Retenção e vínculos" },
            {
              id: "quality",
              label: "Qualidade",
              badge:
                pendingQualityCount > 0 ? (
                  <StatusChip size="sm" variant="warning" label={String(pendingQualityCount)} />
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
              average={summary.avg}
              completeAverage={summary.completeAvg}
              distinctMembers={summary.unique}
              observedSundays={summary.sundaysCount}
              recorded={quality.recordedLocations}
              expected={quality.expectedLocations}
              pending={pendingQualityCount}
              coverageUnit="locais esperados"
              comparison={comparison}
              qualitySection="#stake-qualidade-registros"
              onOpenQuality={() => setActiveTab("quality")}
            >
              <StakeUnitsComparisonPanel
                units={visibleUnitBreakdown}
                constancyByUnit={visibleConstancyByUnit}
                retentionUnits={visibleRetentionUnits}
                callingsByUnit={visibleCallingsByUnit}
                onSelectUnit={(unit) => setSelectedUnitAction(unit)}
              />
            </AttendanceOverview>

            <AutoInsightsBanner insights={autoInsights} onAction={handleInsightAction} />

            <FollowUpNowCard
              subtitle={
                isSingleUnitFilter
                  ? "Pessoas da unidade em destaque para ministração e apoio."
                  : "Resumo consolidado das unidades para orientar o apoio do Conselho."
              }
              absentCount={alerts.noRecentPresence}
              dropCount={alerts.dropRecent}
              returnedCount={alerts.returnedRecent}
              aaronicAwaitingCount={aaronicPriesthood.withoutPriesthoodCount}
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
            <ConstancyCard
              subtitle="Regularidade de presença deduplicada entre todas as unidades no período"
              sundaysCount={summary.sundaysCount}
              counts={constancy.counts}
              percentages={constancy.percentages}
              membersWithoutBase={constancy.membersWithoutBase}
              neverAttendedCount={constancy.neverAttendedCount}
              onSelectBucket={(bucket) => setSelectedConstancyBucket(bucket)}
              onOpenInfo={() =>
                setInfoModalData({
                  title: "Constância no período",
                  description:
                    "Classifica a regularidade de frequência dos membros nas reuniões registradas do período:\n\n• Alta constância: Presença em 75% ou mais das reuniões.\n• Constância variável: Presença entre 40% e 74%.\n• Baixa constância: Presença entre 1% e 39%.\n• Sem participação recente: Membros sem presença no período que possuíam histórico anterior.",
                })
              }
            />

            {periodInsights && (
              <PeriodHalvesCard
                both={periodInsights.both}
                onlyFirst={periodInsights.onlyFirst}
                onlySecond={periodInsights.onlySecond}
                firstDates={periodInsights.firstDates}
                secondDates={periodInsights.secondDates}
                continuityPercent={periodInsights.continuityPercent}
                clickable={isSingleUnitFilter}
                onSelectBucket={
                  isSingleUnitFilter
                    ? (bucket: PeriodHalfBucket) => {
                        const title =
                          bucket === "both"
                            ? "Presentes em ambas as metades"
                            : bucket === "onlyFirst"
                              ? "Presentes apenas na 1ª metade"
                              : "Presentes apenas na 2ª metade";
                        const ids =
                          bucket === "both"
                            ? periodInsights.bothIds
                            : bucket === "onlyFirst"
                              ? periodInsights.onlyFirstIds
                              : periodInsights.onlySecondIds;
                        setMemberListSheet({
                          title,
                          subtitle: `${ids.length} ${ids.length === 1 ? "membro" : "membros"}`,
                          memberIds: ids,
                        });
                      }
                    : undefined
                }
              />
            )}

            <AttendanceHistogramCard
              activeBuckets={distribution.activePresencesCountArr}
              zeroPresenceCount={distribution.zeroPresenceCount}
              memberIdsByCount={isSingleUnitFilter ? distribution.memberIdsByCount : undefined}
              onSelectBucket={
                isSingleUnitFilter
                  ? (count, ids) =>
                      setMemberListSheet({
                        title:
                          count === 0
                            ? "0 reuniões no período"
                            : `${count} ${count === 1 ? "reunião" : "reuniões"} no período`,
                        subtitle: `${ids.length} ${ids.length === 1 ? "membro" : "membros"}`,
                        memberIds: ids,
                      })
                  : undefined
              }
              subtitle={
                isSingleUnitFilter
                  ? "Quantidade de domingos frequentados por membro elegível (toque para listar)"
                  : "Quantidade de domingos frequentados por membro elegível na Estaca"
              }
              onOpenInfo={() =>
                setInfoModalData({
                  title: "Distribuição de presença",
                  description:
                    "Mostra em quantos domingos elegíveis do período cada membro teve presença nominal registrada. Membros sem presença no período ficam separados na faixa 0× para preservar a escala dos participantes.",
                })
              }
            />

            <section className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl space-y-3">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h2 className="text-base font-bold text-on-surface">
                    Participação na sacramental por organização
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Proporção média nas reuniões sacramentais — toque em uma organização para ver por unidade.
                  </p>
                </div>
                <IconButton
                  icon="info"
                  onClick={() =>
                    setInfoModalData({
                      title: "Participação por organização",
                      description:
                        "A taxa divide as presenças nominais pelas oportunidades elegíveis em cada domingo da sacramental, por organização. A média mostra o número de presenças por domingo com base observada.",
                    })
                  }
                  aria-label="Informações sobre participação por organização"
                />
              </div>

              {organizationAttendance.items.length === 0 ? (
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

              {organizationAttendance.classifiedPresent + organizationAttendance.naoDefinidoCount > 0 && (
                <div className="flex items-center justify-center gap-1.5 text-xs text-on-surface-variant text-center bg-surface-container-low/40 py-2 px-3 rounded-lg border border-surface-container/60 tabular-nums">
                  <MaterialSymbol
                    name="info"
                    size={14}
                    className="text-on-surface-variant/80 shrink-0"
                  />
                  <span>
                    Organização identificada em {organizationAttendance.classifiedPresent}/
                    {organizationAttendance.classifiedPresent + organizationAttendance.naoDefinidoCount}{" "}
                    presenças nominais.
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
                id="stake-retention-card"
                totalBaptized={newMemberRetention.totalBaptized}
                activeCount={newMemberRetention.activeCount}
                inactiveCount={newMemberRetention.inactiveCount}
                retentionRate={newMemberRetention.retentionRate}
                cohortsCount={newMemberRetention.monthlyCohorts.length}
                scopeLabel={
                  newMemberRetention.filterOptions.find((o) => o.value === retentionFilter)
                    ?.label || "Últimos 12 meses"
                }
                hasFilter={newMemberRetention.hasMoreThan12MonthsOfRecords}
                filterValue={retentionFilter}
                filterOptions={newMemberRetention.filterOptions}
                onFilterChange={(next) => startTransition(() => setRetentionFilter(next))}
                onOpenInfo={() => {
                  const windowCount = newMemberRetention.activityMeetingsWindow ?? 12;
                  const windowText =
                    windowCount === 1
                      ? "na última reunião sacramental"
                      : `nas últimas ${windowCount} reuniões sacramentais`;
                  setInfoModalData({
                    title: "Retenção de membros novos",
                    description: `Consolida a participação sacramental de membros batizados na janela selecionada (${formatFullDate(
                      newMemberRetention.period.startDate
                    )} a ${formatFullDate(
                      newMemberRetention.period.endDate
                    )}).\n\n• Ativos: Pelo menos 1 presença ${windowText} pós-batismo.\n• Inativos: Sem presença pós-batismo registrada na janela.`,
                  });
                }}
                onOpenDetails={() => {
                  setSelectedCohort(null);
                  setRetentionSheetTab("units");
                  setIsRetentionSheetOpen(true);
                }}
                onSelectBucket={(bucket) => {
                  setSelectedCohort(null);
                  if (bucket === "months") {
                    setRetentionSheetTab("cohorts");
                  } else {
                    setRetentionSheetTab(bucket);
                  }
                  setIsRetentionSheetOpen(true);
                }}
                detailsLabel="Ver por unidade"
              />

              <AaronicPriesthoodCard
                id="stake-aaronic-priesthood-card"
                totalMen={aaronicPriesthood.totalMen}
                withPriesthoodCount={aaronicPriesthood.withPriesthoodCount}
                withoutPriesthoodCount={aaronicPriesthood.withoutPriesthoodCount}
                percentage={aaronicPriesthood.percentage}
                scopeLabel={
                  newMemberRetention.filterOptions.find((o) => o.value === retentionFilter)
                    ?.label || "Últimos 12 meses"
                }
                onOpenInfo={() =>
                  setInfoModalData({
                    title: "Sacerdócio de novos membros",
                    description:
                      "Acompanha a ordenação ao Sacerdócio Aarônico dos homens recém-conversos batizados na janela de retenção em todas as unidades.",
                  })
                }
                onOpenDetails={() => {
                  setAaronicSheetFilter("all");
                  setIsAaronicSheetOpen(true);
                }}
                onSelectBucket={(bucket) => {
                  setAaronicSheetFilter(bucket);
                  setIsAaronicSheetOpen(true);
                }}
                detailsLabel="Ver por unidade"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <FamilyAttendanceCard
                id="stake-family-attendance-card"
                hasRegisteredFamilies={true}
                totalFamilies={familyAttendance.totalFamilies}
                totalMembersInFamilies={familyAttendance.totalMembersInFamilies}
                plenasCount={familyAttendance.plenasCount}
                parciaisCount={familyAttendance.parciaisCount}
                ausentesCount={familyAttendance.ausentesCount}
                plenasPercentage={familyAttendance.plenasPercentage}
                onOpenInfo={() =>
                  setInfoModalData({
                    title: "Presença por grupos familiares",
                    description:
                      "Consolida a frequência dos núcleos familiares cadastrados nas unidades (integrantes nominais elegíveis):\n\n• Todos participaram (Plena): Todos os integrantes compareceram ao menos uma vez no período, inclusive em domingos diferentes.\n• Parciais: Apenas parte da família participou.\n• Ausentes (0%): Nenhum integrante esteve presente no período.",
                  })
                }
                onOpenCategory={(category) => {
                  setSelectedFamilyCategory(category);
                  setIsFamilySheetOpen(true);
                }}
                detailsLabel="Ver por unidade"
              />

              <UnitCallingsCard
                id="stake-callings-card"
                title="Chamados nas unidades"
                totalCallings={unitCallings.totalCallings}
                occupiedCallings={unitCallings.occupiedCallings}
                vacantCallings={unitCallings.vacantCallings}
                occupancyRate={unitCallings.occupancyRate}
                presentWithoutCallingCount={unitCallings.presentWithoutCallingCount}
                membersWithCallingCount={unitCallings.membersWithCallingCount}
                membersWithMultipleCallingsCount={unitCallings.membersWithMultipleCallingsCount}
                unmatchedOccupiedCallingsCount={unitCallings.unmatchedOccupiedCallingsCount}
                onOpenInfo={() =>
                  setInfoModalData({
                    title: "Chamados nas unidades",
                    description:
                      "A ocupação usa os chamados cadastrados hoje. Presentes sem chamado cruza esse cadastro com a presença no período. Funções vinculadas automaticamente ao bispo/presidente de ramo contam na ocupação sem gerar falso alerta em '+1 chamado'.",
                  })
                }
                onOpenDetails={() => setIsCallingsSheetOpen(true)}
                detailsLabel="Ver por unidade"
                extraFooter={
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="text-on-surface-variant tabular-nums">
                      SUMO:{" "}
                      <strong className="text-on-surface">
                        {unitCallings.stakeActiveCallingsCount} ativos
                      </strong>
                    </span>
                    <Link
                      href="/estaca/sumo/indicadores-responsabilidades"
                      className="min-h-11 font-semibold text-primary hover:underline inline-flex items-center gap-1"
                    >
                      <span>Ver no Conselho</span>
                      <MaterialSymbol name="arrow_forward" size={14} />
                    </Link>
                  </div>
                }
              />
            </div>
          </>
        )}

        {activeTab === "quality" && (
          <section
            id="stake-qualidade-registros"
            className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl space-y-3.5"
          >
            <div className="flex justify-between items-start gap-2">
              <div>
                <h2 className="text-base font-bold text-on-surface">
                  Qualidade e cobertura dos registros
                </h2>
                <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                  {quality.completionRate !== null
                    ? `${quality.recordedLocations}/${quality.expectedLocations} locais-domingo resolvidos (${quality.completionRate}% das datas-unidade completas)`
                    : "Aderência dos lançamentos dominicais entre as unidades"}
                </p>
              </div>
              <IconButton
                icon="info"
                onClick={() =>
                  setInfoModalData({
                    title: "Qualidade dos registros da Estaca",
                    description:
                      "Mede a confiabilidade dos dados no período:\n\n• Registradas: Domingos concluídos pelas unidades.\n• Sem reunião: Domingos justificados sem sacramental.\n• Não registradas: Domingos esperados ainda pendentes de lançamento.\n• Diferença na contagem: Diferença entre contagem física (lista nominal e visitantes) e manual, em reuniões com ambas as medições.",
                  })
                }
                aria-label="Informações sobre qualidade dos registros"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <MetricCard
                label="Registradas"
                value={`${quality.completed}`}
                description={quality.completed === 1 ? "reunião" : "reuniões"}
                valueClassName="text-sm sm:text-base font-semibold tabular-nums"
              />
              <MetricCard
                label="Sem reunião"
                value={`${quality.noMeeting}`}
                description={quality.noMeeting === 1 ? "domingo" : "domingos"}
                valueClassName="text-sm sm:text-base font-semibold tabular-nums"
              />
              <MetricCard
                label="Não registradas"
                value={`${quality.notRecorded}`}
                description={quality.notRecorded === 1 ? "pendência" : "pendências"}
                valueClassName={cn(
                  "text-sm sm:text-base font-semibold tabular-nums",
                  quality.notRecorded > 0 ? "text-warning-deep" : "text-on-surface"
                )}
              />
              <MetricCard
                label="Diferença média"
                value={
                  quality.manualComparisons
                    ? `${quality.avgDifference.replace(".", ",")} (${quality.avgDifferencePercent.replace(".", ",")}%)`
                    : "—"
                }
                description="pessoas / reunião"
                valueClassName="text-sm sm:text-base font-semibold tabular-nums"
              />
            </div>

            {quality.completedSessions > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-surface-container bg-surface-container-low/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-on-surface tabular-nums">
                    <span>Cobertura de lista nominal</span>
                    <span>
                      {quality.sessionsWithNominalList}/{quality.completedSessions} ({nominalCoveragePct}%)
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
                      {quality.sessionsWithManualCount}/{quality.completedSessions} ({manualCoveragePct}%)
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

            {quality.partial > 0 && (
              <p className="text-xs font-medium text-warning-deep tabular-nums">
                Há {quality.partial}{" "}
                {quality.partial === 1
                  ? "domingo com lançamento parcial entre sede e grupo vinculado."
                  : "domingos com lançamento parcial entre sede e grupo vinculado."}
              </p>
            )}

            <CoverageCalendar
              units={visibleQualityByUnit.map((unit) => ({
                id: unit.unitId,
                name: unit.unitName,
                days: unit.sundaysDetail,
              }))}
            />
          </section>
        )}
      </div>

      {/* ============================================================== */}
      {/* BOTTOM SHEETS DE DETALHAMENTO (ESTACA -> UNIDADE)              */}
      {/* ============================================================== */}

      {/* Trimestres */}
      <AppBottomSheet
        title="Trimestres"
        isOpen={showQuarterInfo}
        onClose={() => setShowQuarterInfo(false)}
        actions={<PrimaryButton onClick={() => setShowQuarterInfo(false)}>Entendi</PrimaryButton>}
      >
        <div className="mb-4">
          <IconBadge icon="calendar_month" size="lg" variant="management" />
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

      {/* Ação rápida ao clicar em uma unidade */}
      <AppBottomSheet
        title={selectedUnitAction?.unitName || "Unidade"}
        subtitle={
          selectedUnitAction
            ? `${selectedUnitAction.meetingsCount} reuniões • Média ${selectedUnitAction.avg} • ${selectedUnitAction.unique} distintos`
            : undefined
        }
        isOpen={Boolean(selectedUnitAction)}
        onClose={() => setSelectedUnitAction(null)}
      >
        {selectedUnitAction && (
          <div className="space-y-2.5">
            <PrimaryButton
              className="w-full justify-center min-h-11"
              iconLeft="filter_alt"
              onClick={() => {
                startTransition(() => setSelectedUnitId(selectedUnitAction.unitId));
                setSelectedUnitAction(null);
              }}
            >
              Filtrar indicadores para esta unidade
            </PrimaryButton>
            <Link
              href={`/estaca/inicio/unidades/${selectedUnitAction.unitId}`}
              onClick={() => setSelectedUnitAction(null)}
              className="block w-full"
            >
              <SecondaryButton className="w-full justify-center min-h-11" iconLeft="open_in_new">
                Abrir visão administrativa da unidade
              </SecondaryButton>
            </Link>
          </div>
        )}
      </AppBottomSheet>

      {/* Alertas: Para acompanhar agora */}
      {attentionCategory !== null && (
        <AttentionMembersSheet
          mode={isSingleUnitFilter && alerts.nominal ? "nominal" : "by_unit"}
          category={attentionCategory}
          onChangeCategory={(cat) => setAttentionCategory(cat)}
          onClose={() => setAttentionCategory(null)}
          absentMembers={alerts.nominal?.absent4PlusMembers ?? []}
          dropMembers={alerts.nominal?.dropMembers ?? []}
          returnedMembers={alerts.nominal?.returnedMembers ?? []}
          unitsSummary={visibleAlertsByUnit}
          onSelectMember={(m) => setSelectedMemberForProfile(m)}
          onSelectUnit={(unitId) => {
            startTransition(() => setSelectedUnitId(unitId));
            setAttentionCategory(null);
          }}
        />
      )}

      {/* Constância por unidade */}
      <AppBottomSheet
        title={selectedConstancyBucket || "Constância"}
        subtitle={
          selectedConstancyBucket
            ? `${constancy.counts[selectedConstancyBucket]} membros (${constancy.percentages[selectedConstancyBucket]}%) na Estaca`
            : undefined
        }
        isOpen={selectedConstancyBucket !== null}
        onClose={() => setSelectedConstancyBucket(null)}
      >
        <div className="divide-y divide-surface-container/40">
          {visibleConstancyByUnit.map((u) => {
            const count =
              selectedConstancyBucket === "Alta constância"
                ? u.highCount
                : selectedConstancyBucket === "Constância variável"
                  ? u.variableCount
                  : selectedConstancyBucket === "Baixa constância"
                    ? u.lowCount
                    : u.noRecentCount;
            const pct =
              u.totalClassified > 0 ? Math.round((count / u.totalClassified) * 100) : 0;
            return (
              <button
                key={u.unitId}
                type="button"
                onClick={() => {
                  startTransition(() => setSelectedUnitId(u.unitId));
                  setSelectedConstancyBucket(null);
                }}
                className="w-full min-h-[48px] flex items-center justify-between py-3 px-2 rounded-lg hover:bg-surface-container-low text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-on-surface">{u.unitName}</p>
                  <p className="text-xs text-on-surface-variant tabular-nums">
                    Base classificada: {u.totalClassified}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span className="text-sm font-bold text-on-surface">
                    {count}{" "}
                    <span className="text-xs font-medium text-on-surface-variant">({pct}%)</span>
                  </span>
                  <MaterialSymbol
                    name="chevron_right"
                    size={18}
                    className="text-on-surface-variant"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </AppBottomSheet>

      {/* Retenção de Membros Novos */}
      <AppBottomSheet
        title="Retenção de membros novos"
        subtitle={`${newMemberRetention.totalBaptized} batizados • ${newMemberRetention.activeCount} ativos (${
          newMemberRetention.totalBaptized > 0 ? `${newMemberRetention.retentionRate}%` : "—"
        })`}
        isOpen={isRetentionSheetOpen}
        onClose={() => {
          setIsRetentionSheetOpen(false);
          setSelectedCohort(null);
        }}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 pb-1">
            <FilterChip
              label={`Por unidade (${visibleRetentionUnits.length})`}
              isSelected={retentionSheetTab === "units"}
              onClick={() => {
                setSelectedCohort(null);
                setRetentionSheetTab("units");
              }}
            />
            <FilterChip
              label={`Ativos (${newMemberRetention.activeCount})`}
              isSelected={retentionSheetTab === "active"}
              onClick={() => {
                setSelectedCohort(null);
                setRetentionSheetTab("active");
              }}
            />
            <FilterChip
              label={`Inativos (${newMemberRetention.inactiveCount})`}
              isSelected={retentionSheetTab === "inactive"}
              onClick={() => {
                setSelectedCohort(null);
                setRetentionSheetTab("inactive");
              }}
            />
            <FilterChip
              label={`Por mês de batismo (${newMemberRetention.monthlyCohorts.length})`}
              isSelected={retentionSheetTab === "cohorts"}
              onClick={() => {
                setSelectedCohort(null);
                setRetentionSheetTab("cohorts");
              }}
            />
            {selectedCohort && (
              <FilterChip
                label={selectedCohort.label}
                isSelected={retentionSheetTab === "cohort_members"}
                onClick={() => setRetentionSheetTab("cohort_members")}
              />
            )}
          </div>

          {retentionSheetTab === "units" && (
            <div className="divide-y divide-surface-container/40">
              {visibleRetentionUnits.map((u) => (
                <button
                  key={u.unitId}
                  type="button"
                  onClick={() => {
                    startTransition(() => setSelectedUnitId(u.unitId));
                    setIsRetentionSheetOpen(false);
                  }}
                  className="w-full min-h-[48px] flex items-center justify-between py-3 px-2 gap-3 rounded-lg hover:bg-surface-container-low text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-on-surface truncate">
                      {u.unitName}
                    </p>
                    <p className="text-xs text-on-surface-variant tabular-nums">
                      {u.baptized === 0
                        ? "Sem batizados no período"
                        : `${u.active} de ${u.baptized} ativos (${u.inactive} ${
                            u.inactive === 1 ? "inativo" : "inativos"
                          })`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusChip
                      label={u.baptized > 0 ? `${u.retentionRate}%` : "—"}
                      variant={
                        u.baptized === 0
                          ? "neutral"
                          : u.retentionRate >= 70
                            ? "success"
                            : u.retentionRate >= 40
                              ? "info"
                              : "attention"
                      }
                    />
                    <MaterialSymbol
                      name="chevron_right"
                      size={18}
                      className="text-on-surface-variant"
                    />
                  </div>
                </button>
              ))}
            </div>
          )}

          {(retentionSheetTab === "active" || retentionSheetTab === "inactive") && (() => {
            const wantActive = retentionSheetTab === "active";
            const unitNameById = new Map(visibleRetentionUnits.map((u) => [u.unitId, u.unitName]));
            const members = newMemberRetention.nominalList.filter(
              (item) =>
                item.isActive === wantActive &&
                (!item.member?.unitId || isUnitAllowed(item.member.unitId))
            );
            if (members.length === 0) {
              return (
                <div className="py-10 text-center text-on-surface-variant">
                  <MaterialSymbol
                    name="person_search"
                    size={38}
                    className="mx-auto text-outline-variant mb-2"
                  />
                  <p className="font-semibold text-sm text-on-surface">
                    Nenhum membro encontrado
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    {wantActive
                      ? "Não há membros novos ativos neste período."
                      : "Não há membros novos inativos neste período."}
                  </p>
                </div>
              );
            }
            return (
              <div className="divide-y divide-surface-container/40">
                {members.map((item) => {
                  const mem = memberById.get(item.memberId) || item.member;
                  const unitName = mem?.unitId ? unitNameById.get(mem.unitId) : undefined;
                  return (
                    <SheetMemberRow
                      key={item.memberId}
                      name={item.fullName}
                      subtitle={`${unitName ? `${unitName} • ` : ""}Batismo: ${formatFullDate(
                        item.baptismDate
                      )} • ${
                        item.lastPresenceDate
                          ? `Última presença: ${formatFullDate(item.lastPresenceDate)}`
                          : "Sem presença registrada"
                      }`}
                      badge={
                        <StatusChip
                          label={item.isActive ? "Ativo" : "Inativo"}
                          variant={item.isActive ? "success" : "neutral"}
                          size="sm"
                        />
                      }
                      phone={mem?.phone}
                      onClick={() => mem && setSelectedMemberForProfile(mem)}
                    />
                  );
                })}
              </div>
            );
          })()}

          {retentionSheetTab === "cohorts" && (
            <MonthlyCohorts
              cohorts={newMemberRetention.monthlyCohorts}
              defaultOpenMatrix={true}
              onSelectCohort={(cohort) => {
                setSelectedCohort(cohort);
                setRetentionSheetTab("cohort_members");
              }}
            />
          )}

          {retentionSheetTab === "cohort_members" && selectedCohort && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-on-surface-variant">
                  Batizados em {selectedCohort.monthName} ({selectedCohort.totalBaptized})
                </p>
                <SecondaryButton
                  onClick={() => {
                    setSelectedCohort(null);
                    setRetentionSheetTab("cohorts");
                  }}
                  className="min-h-11 text-xs"
                  iconLeft="arrow_back"
                >
                  Voltar aos meses
                </SecondaryButton>
              </div>
              <div className="divide-y divide-surface-container/40">
                {selectedCohort.members.map((item) => {
                  const mem = memberById.get(item.memberId) || item.member;
                  return (
                    <SheetMemberRow
                      key={item.memberId}
                      name={item.fullName}
                      subtitle={`Batismo: ${formatFullDate(item.baptismDate)} • ${
                        item.lastPresenceDate
                          ? `Última presença: ${formatFullDate(item.lastPresenceDate)}`
                          : "Sem presença registrada"
                      }`}
                      badge={
                        <StatusChip
                          label={item.isActive ? "Ativo" : "Inativo"}
                          variant={item.isActive ? "success" : "neutral"}
                          size="sm"
                        />
                      }
                      phone={mem?.phone}
                      onClick={() => mem && setSelectedMemberForProfile(mem)}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </AppBottomSheet>

      {/* Sacerdócio Aarônico de Novos Membros */}
      <AppBottomSheet
        title="Sacerdócio de novos membros"
        subtitle={`${aaronicPriesthood.withPriesthoodCount} de ${aaronicPriesthood.totalMen} homens ordenados (${
          aaronicPriesthood.totalMen > 0 ? `${aaronicPriesthood.percentage}%` : "—"
        })`}
        isOpen={isAaronicSheetOpen}
        onClose={() => setIsAaronicSheetOpen(false)}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 pb-1">
            <FilterChip
              label={`Todos (${aaronicPriesthood.totalMen})`}
              isSelected={aaronicSheetFilter === "all"}
              onClick={() => setAaronicSheetFilter("all")}
            />
            <FilterChip
              label={`Com sacerdócio (${aaronicPriesthood.withPriesthoodCount})`}
              isSelected={aaronicSheetFilter === "with"}
              onClick={() => setAaronicSheetFilter("with")}
            />
            <FilterChip
              label={`Aguardando (${aaronicPriesthood.withoutPriesthoodCount})`}
              isSelected={aaronicSheetFilter === "awaiting"}
              onClick={() => setAaronicSheetFilter("awaiting")}
            />
          </div>

          {aaronicSheetFilter === "with" && (() => {
            const orderedList = visibleAaronicByUnit.flatMap((u) =>
              u.withPriesthoodMembers.map((m) => ({ unitName: u.unitName, member: m }))
            );
            if (orderedList.length === 0) {
              return (
                <div className="py-10 text-center text-on-surface-variant">
                  <MaterialSymbol
                    name="how_to_reg"
                    size={36}
                    className="mx-auto text-outline-variant mb-2"
                  />
                  <p className="font-semibold text-sm text-on-surface">
                    Nenhum membro ordenado
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Nenhum homem novo membro recebeu o Sacerdócio Aarônico no período.
                  </p>
                </div>
              );
            }
            return (
              <div className="divide-y divide-surface-container/40">
                {orderedList.map(({ unitName, member: m }) => (
                  <SheetMemberRow
                    key={m.id}
                    name={m.fullName}
                    subtitle={unitName}
                    metricText={
                      m.aaronicPriesthoodDate
                        ? `Ordenado em ${formatFullDate(m.aaronicPriesthoodDate)}`
                        : "Sacerdócio Aarônico recebido"
                    }
                    metricColor="text-success"
                    phone={m.phone}
                    onClick={() => setSelectedMemberForProfile(m)}
                  />
                ))}
              </div>
            );
          })()}

          {aaronicSheetFilter === "awaiting" && (() => {
            const awaitingList = visibleAaronicByUnit.flatMap((u) =>
              u.awaitingMembers.map((m) => ({ unitName: u.unitName, member: m }))
            );
            if (awaitingList.length === 0) {
              return (
                <div className="py-10 text-center text-on-surface-variant">
                  <MaterialSymbol
                    name="how_to_reg"
                    size={36}
                    className="mx-auto text-outline-variant mb-2"
                  />
                  <p className="font-semibold text-sm text-on-surface">
                    Nenhum membro aguardando ordenação
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Nenhum homem novo membro aguardando ordenação no período.
                  </p>
                </div>
              );
            }
            return (
              <div className="divide-y divide-surface-container/40">
                {awaitingList.map(({ unitName, member: m }) => (
                  <SheetMemberRow
                    key={m.id}
                    name={m.fullName}
                    subtitle={unitName}
                    metricText={
                      m.baptismDate
                        ? `Batizado em ${formatFullDate(m.baptismDate)}`
                        : "Aguardando ordenação"
                    }
                    metricColor="text-warning-deep"
                    phone={m.phone}
                    onClick={() => setSelectedMemberForProfile(m)}
                  />
                ))}
              </div>
            );
          })()}

          {aaronicSheetFilter === "all" && (
            <div className="divide-y divide-surface-container/40">
              {visibleAaronicByUnit.map((u) => (
                <div key={u.unitId} className="py-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      startTransition(() => setSelectedUnitId(u.unitId));
                      setIsAaronicSheetOpen(false);
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between gap-2 rounded-lg px-1 hover:bg-surface-container-low text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    <div>
                      <span className="text-sm font-semibold text-on-surface block">{u.unitName}</span>
                      <span className="text-xs text-on-surface-variant tabular-nums">
                        {u.totalMen === 0
                          ? "Nenhum homem novo membro no período"
                          : `${u.withPriesthoodCount} com sacerdócio • ${u.withoutPriesthoodCount} aguardando`}
                      </span>
                    </div>
                    <StatusChip
                      label={u.totalMen > 0 ? `${u.percentage}%` : "—"}
                      variant={
                        u.totalMen === 0
                          ? "neutral"
                          : u.withoutPriesthoodCount === 0
                            ? "success"
                            : "attention"
                      }
                    />
                  </button>
                  {u.awaitingMembers.length > 0 && (
                    <div className="pl-2 border-l-2 border-warning/40 space-y-1">
                      {u.awaitingMembers.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMemberForProfile(m)}
                          className="w-full min-h-[44px] px-2 rounded-lg text-xs text-on-surface hover:bg-surface-container-low hover:text-primary cursor-pointer flex items-center justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <span className="font-medium">{m.fullName}</span>
                          <span className="text-xs text-warning-deep font-medium shrink-0">
                            Aguardando
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {u.withPriesthoodMembers.length > 0 && (
                    <div className="pl-2 border-l-2 border-success/40 space-y-1">
                      {u.withPriesthoodMembers.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMemberForProfile(m)}
                          className="w-full min-h-[44px] px-2 rounded-lg text-xs text-on-surface hover:bg-surface-container-low hover:text-primary cursor-pointer flex items-center justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <span className="font-medium">{m.fullName}</span>
                          <span className="text-xs text-success font-medium shrink-0">
                            Ordenado
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </AppBottomSheet>

      {/* Organização por Unidade */}
      <AppBottomSheet
        title={selectedOrg?.name || "Organização"}
        subtitle={
          selectedOrg
            ? `${selectedOrg.totalPresent}/${selectedOrg.opportunityCount} presenças elegíveis (${selectedOrg.percent}%)`
            : undefined
        }
        isOpen={Boolean(selectedOrg)}
        onClose={() => setSelectedOrg(null)}
      >
        {selectedOrg && (
          <div className="divide-y divide-surface-container/40">
            {visibleSelectedOrgByUnit.length === 0 ? (
              <p className="text-sm text-on-surface-variant text-center py-6">
                Sem registros por unidade para esta organização.
              </p>
            ) : (
              visibleSelectedOrgByUnit.map((u) => (
                <button
                  key={u.unitId}
                  type="button"
                  onClick={() => {
                    startTransition(() => setSelectedUnitId(u.unitId));
                    setSelectedOrg(null);
                  }}
                  className="w-full min-h-[48px] flex items-center justify-between py-3 px-2 gap-3 rounded-lg hover:bg-surface-container-low text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-on-surface">{u.unitName}</p>
                    <p className="text-xs text-on-surface-variant tabular-nums">
                      {u.totalPresent}/{u.opportunityCount} presenças elegíveis · média{" "}
                      {u.avg.toLocaleString("pt-BR")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-base font-bold text-on-surface tabular-nums">
                      {u.percent}%
                    </span>
                    <MaterialSymbol
                      name="chevron_right"
                      size={18}
                      className="text-on-surface-variant"
                    />
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </AppBottomSheet>

      {/* Presença por Grupos Familiares */}
      <AppBottomSheet
        title="Presença por grupos familiares"
        subtitle={`${familyAttendance.totalFamilies} famílias • ${familyAttendance.plenasPercentage}% todos participaram`}
        isOpen={isFamilySheetOpen}
        onClose={() => setIsFamilySheetOpen(false)}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 pb-1">
            <FilterChip
              label={`Todas (${familyAttendance.totalFamilies})`}
              isSelected={selectedFamilyCategory === "all"}
              onClick={() => setSelectedFamilyCategory("all")}
            />
            <FilterChip
              label={`Plenas (${familyAttendance.plenasCount})`}
              isSelected={selectedFamilyCategory === "plena"}
              onClick={() => setSelectedFamilyCategory("plena")}
            />
            <FilterChip
              label={`Parciais (${familyAttendance.parciaisCount})`}
              isSelected={selectedFamilyCategory === "parcial"}
              onClick={() => setSelectedFamilyCategory("parcial")}
            />
            <FilterChip
              label={`Ausentes (${familyAttendance.ausentesCount})`}
              isSelected={selectedFamilyCategory === "ausente"}
              onClick={() => setSelectedFamilyCategory("ausente")}
            />
          </div>

          {isSingleUnitFilter && familyAttendance.singleUnitSummary ? (
            (() => {
              const filteredSingleFamilies = familyAttendance.singleUnitSummary.families.filter(
                (f) => selectedFamilyCategory === "all" || f.status === selectedFamilyCategory
              );
              if (filteredSingleFamilies.length === 0) {
                return (
                  <p className="text-sm text-on-surface-variant text-center py-6">
                    Nenhuma família encontrada para este filtro no período.
                  </p>
                );
              }
              return (
                <div className="space-y-3">
                  {filteredSingleFamilies.map((fam) => (
                    <div
                      key={fam.familyId}
                      className="p-3.5 rounded-xl border border-surface-container bg-surface-container-low/30 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-on-surface">
                            {fam.familyName}
                          </h4>
                          <p className="text-xs text-on-surface-variant tabular-nums">
                            {fam.presentCount} de {fam.totalFamilyMembers} participaram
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
                        {fam.members.map((m) => (
                          <div
                            key={m.memberId}
                            className="flex items-center justify-between text-xs py-1"
                          >
                            <span className="text-on-surface">
                              {m.fullName}{" "}
                              <span className="text-xs text-on-surface-variant">
                                ({formatFamilyRole(m.role)})
                              </span>
                            </span>
                            <span className="font-medium text-on-surface-variant tabular-nums">
                              {m.presentCount} {m.presentCount === 1 ? "presença" : "presenças"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()
          ) : (
            <div className="divide-y divide-surface-container/40">
              {visibleFamilyByUnit.map((u) => {
                const count =
                  selectedFamilyCategory === "plena"
                    ? u.plenasCount
                    : selectedFamilyCategory === "parcial"
                      ? u.parciaisCount
                      : selectedFamilyCategory === "ausente"
                        ? u.ausentesCount
                        : u.totalFamilies;
                return (
                  <button
                    key={u.unitId}
                    type="button"
                    onClick={() => {
                      startTransition(() => setSelectedUnitId(u.unitId));
                      setIsFamilySheetOpen(false);
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between py-3 px-2 gap-3 rounded-lg hover:bg-surface-container-low text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-semibold text-on-surface">{u.unitName}</p>
                      <p className="text-xs text-on-surface-variant tabular-nums">
                        {u.registeredFamiliesCount === 0
                          ? "Sem famílias cadastradas"
                          : !u.hasSessionsInPeriod
                            ? "Sem reuniões registradas no período"
                            : `${u.plenasCount} plenas • ${u.parciaisCount} parciais • ${u.ausentesCount} ausentes`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                      <span className="text-sm font-bold text-on-surface">
                        {count} {count === 1 ? "família" : "famílias"}
                      </span>
                      <MaterialSymbol
                        name="chevron_right"
                        size={18}
                        className="text-on-surface-variant"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </AppBottomSheet>

      {/* Chamados por unidade */}
      <AppBottomSheet
        title={`Chamados nas unidades (${unitCallings.occupiedCallings}/${unitCallings.totalCallings})`}
        subtitle={
          unitCallings.totalCallings > 0
            ? `${unitCallings.occupancyRate}% de ocupação geral`
            : "Nenhum chamado cadastrado"
        }
        isOpen={isCallingsSheetOpen}
        onClose={() => setIsCallingsSheetOpen(false)}
      >
        <div className="divide-y divide-surface-container/40">
          {visibleCallingsByUnit.map((u) => (
            <button
              key={u.unitId}
              type="button"
              onClick={() => {
                startTransition(() => setSelectedUnitId(u.unitId));
                setIsCallingsSheetOpen(false);
              }}
              className="w-full min-h-[48px] py-3 px-2 space-y-1 rounded-lg hover:bg-surface-container-low text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-on-surface">{u.unitName}</span>
                <StatusChip
                  label={`${u.occupancyRate}% ocupação`}
                  variant={
                    u.totalCallings === 0
                      ? "neutral"
                      : u.occupancyRate >= 85
                        ? "success"
                        : u.occupancyRate >= 60
                          ? "info"
                          : "attention"
                  }
                />
              </div>
              <p className="text-xs text-on-surface-variant tabular-nums">
                {u.occupiedCallings}/{u.totalCallings} ocupados • {u.vacantCallings} em aberto •{" "}
                {u.presentWithoutCallingCount} presentes sem chamado •{" "}
                {u.membersWithMultipleCallingsCount} com +1 chamado
              </p>
            </button>
          ))}
        </div>
      </AppBottomSheet>

      {/* Lista nominal genérica (ex: Metades ou Faixas do Histograma quando filtrado para 1 unidade) */}
      <AppBottomSheet
        title={memberListSheet?.title || "Membros"}
        subtitle={memberListSheet?.subtitle}
        isOpen={Boolean(memberListSheet)}
        onClose={() => setMemberListSheet(null)}
      >
        {memberListSheet && (
          <div className="divide-y divide-surface-container/40">
            {memberListSheet.memberIds.length === 0 ? (
              <p className="text-sm text-on-surface-variant text-center py-8">
                Nenhum membro nesta seleção.
              </p>
            ) : (
              memberListSheet.memberIds.map((id) => {
                const m = memberById.get(id);
                if (!m) {
                  return (
                    <div key={id} className="py-3 px-1 text-sm text-on-surface-variant">
                      Membro #{id}
                    </div>
                  );
                }
                return (
                  <SheetMemberRow
                    key={id}
                    name={m.fullName}
                    subtitle={getMemberAttendanceGroup(m)}
                    phone={m.phone}
                    onClick={() => setSelectedMemberForProfile(m)}
                  />
                );
              })
            )}
          </div>
        )}
      </AppBottomSheet>

      {/* Info Modal genérico */}
      <AppBottomSheet
        title={infoModalData?.title || "Informações"}
        isOpen={Boolean(infoModalData)}
        onClose={() => setInfoModalData(null)}
        actions={<PrimaryButton onClick={() => setInfoModalData(null)}>Entendi</PrimaryButton>}
      >
        <p className="text-on-surface-variant whitespace-pre-wrap text-sm leading-relaxed">
          {infoModalData?.description}
        </p>
      </AppBottomSheet>

      {/* Perfil do membro in-place */}
      {selectedMemberForProfile && (
        <MemberProfileSheet
          member={selectedMemberForProfile}
          onClose={() => setSelectedMemberForProfile(null)}
          user={user}
        />
      )}

      {/* Exportação Analítica da Estaca (PDF e Excel) */}
      {(hasOpenedExportSheet || isExportSheetOpen) && (
        <ExportStakeIndicatorsSheet
          isOpen={isExportSheetOpen}
          onClose={() => setIsExportSheetOpen(false)}
          stakeName={stake.name}
          periodLabel={exportPeriodLabel}
          scopeLabel={exportScopeLabel}
          unitsCount={visibleUnitBreakdown.length}
          isExportingAnalyticalPdf={isExportingAnalyticalPdf}
          isExportingCompactPdf={isExportingCompactPdf}
          isExportingExcel={isExportingExcel}
          onExportPdf={handleExportStakePdf}
          onExportExcel={handleExportStakeExcel}
        />
      )}
    </div>
  );
}
