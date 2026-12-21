"use client";

import React from "react";
import Link from "next/link";
import {
  IconButton,
  MaterialSymbol,
  Select,
  StatusChip,
  type StatusChipVariant,
} from "@/components/design-system";
import { CategoryBar } from "@/components/design-system/charts";
import { ScopeBadge } from "./ScopeBadge";

interface CareCardShellProps {
  id?: string;
  icon: string;
  iconBgClass: string;
  iconColorClass: string;
  title: string;
  scopeLabel: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

function CareCardShell({
  id,
  icon,
  iconBgClass,
  iconColorClass,
  title,
  scopeLabel,
  headerRight,
  children,
  footer,
}: CareCardShellProps) {
  return (
    <article
      id={id}
      className="bg-surface rounded-xl border border-surface-container shadow-card p-4 sm:p-5 flex flex-col justify-between gap-3.5 h-full"
    >
      <div className="space-y-3 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${iconBgClass}`}
              aria-hidden="true"
            >
              <MaterialSymbol name={icon} size={19} className={iconColorClass} />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-on-surface leading-snug">
                {title}
              </h2>
              <ScopeBadge label={scopeLabel} />
            </div>
          </div>

          {headerRight && (
            <div className="flex items-center gap-1 shrink-0">{headerRight}</div>
          )}
        </div>

        {children}
      </div>

      {footer && (
        <div className="pt-2 border-t border-outline-variant/30 flex flex-wrap items-center justify-between gap-2">
          {footer}
        </div>
      )}
    </article>
  );
}

function HeroMetricRow({
  value,
  label,
  chipLabel,
  chipVariant,
}: {
  value: string;
  label: string;
  chipLabel: string;
  chipVariant: StatusChipVariant;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
      <div className="flex items-baseline gap-2 min-w-0">
        <span className="text-3xl font-bold text-on-surface tracking-tight leading-none">
          {value}
        </span>
        <span className="text-xs sm:text-sm text-on-surface-variant font-medium">
          {label}
        </span>
      </div>
      <StatusChip size="sm" variant={chipVariant} label={chipLabel} />
    </div>
  );
}

/* ==================================================
 * 1. RETENÇÃO DE MEMBROS NOVOS
 * ================================================== */
export type RetentionBucketKey = "active" | "inactive" | "months";
export type AaronicBucketKey = "with" | "awaiting";

export interface RetentionIndicatorCardProps {
  id?: string;
  totalBaptized: number;
  activeCount: number;
  inactiveCount: number;
  retentionRate: number;
  cohortsCount: number;
  scopeLabel: string;
  hasFilter?: boolean;
  filterValue?: string;
  filterOptions?: Array<{ value: string; label: string }>;
  onFilterChange?: (next: string) => void;
  onOpenInfo: () => void;
  onOpenDetails: () => void;
  onOpenCohorts?: () => void;
  onSelectBucket?: (bucket: RetentionBucketKey) => void;
  detailsLabel?: string;
}

export function RetentionIndicatorCard({
  id,
  totalBaptized,
  activeCount,
  inactiveCount,
  retentionRate,
  cohortsCount,
  scopeLabel,
  hasFilter = false,
  filterValue,
  filterOptions = [],
  onFilterChange,
  onOpenInfo,
  onOpenDetails,
  onOpenCohorts,
  onSelectBucket,
  detailsLabel = "Ver membros novos",
}: RetentionIndicatorCardProps) {
  const chipLabel =
    totalBaptized > 0
      ? `${activeCount} de ${totalBaptized} ${totalBaptized === 1 ? "ativo" : "ativos"}`
      : "Sem batismos no período";

  const chipVariant: StatusChipVariant =
    totalBaptized === 0
      ? "neutral"
      : retentionRate >= 75
        ? "success"
        : retentionRate >= 50
          ? "info"
          : "warning";

  return (
    <CareCardShell
      id={id}
      icon="person_add"
      iconBgClass="bg-success-container border border-success-border/70"
      iconColorClass="text-on-success-container"
      title="Retenção de membros novos"
      scopeLabel={scopeLabel}
      headerRight={
        <>
          {hasFilter && onFilterChange && (
            <Select
              id={id ? `${id}-filter` : undefined}
              aria-label="Janela de retenção"
              value={filterValue}
              onChange={(e) => onFilterChange(e.target.value)}
              className="w-auto text-xs min-h-11 font-medium bg-surface-container-low border-surface-container"
            >
              {filterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          )}
          <IconButton
            icon="info"
            onClick={onOpenInfo}
            aria-label="Informações sobre retenção de membros novos"
            title="Informações sobre retenção de membros novos"
          />
        </>
      }
      footer={
        <>
          <button
            type="button"
            onClick={onOpenDetails}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 -ml-2.5 text-xs sm:text-sm font-semibold text-primary hover:bg-primary-container/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>{detailsLabel}</span>
            <MaterialSymbol name="arrow_forward" size={16} />
          </button>

          {cohortsCount > 0 && onOpenCohorts && (
            <button
              type="button"
              onClick={onOpenCohorts}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span>Por mês de batismo ({cohortsCount})</span>
            </button>
          )}
        </>
      }
    >
      <HeroMetricRow
        value={totalBaptized > 0 ? `${retentionRate}%` : "—"}
        label="taxa de retenção"
        chipLabel={chipLabel}
        chipVariant={chipVariant}
      />

      <CategoryBar
        showLegend={false}
        segments={[
          { key: "active", label: "Ativos", value: activeCount, colorClass: "bg-success" },
          { key: "inactive", label: "Inativos", value: inactiveCount, colorClass: "bg-warning" },
        ]}
      />

      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-surface-container bg-surface-container tabular-nums">
        {onSelectBucket ? (
          <button
            type="button"
            onClick={() => onSelectBucket("active")}
            className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <span className="size-2 rounded-full bg-success shrink-0" aria-hidden="true" />
              Ativos
            </span>
            <span className="block text-base sm:text-lg font-bold text-on-surface mt-0.5">
              {activeCount}
            </span>
          </button>
        ) : (
          <div className="bg-surface p-2.5 sm:p-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <span className="size-2 rounded-full bg-success shrink-0" aria-hidden="true" />
              Ativos
            </span>
            <span className="block text-base sm:text-lg font-bold text-on-surface mt-0.5">
              {activeCount}
            </span>
          </div>
        )}

        {onSelectBucket ? (
          <button
            type="button"
            onClick={() => onSelectBucket("inactive")}
            className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <span className="size-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
              Inativos
            </span>
            <span
              className={`block text-base sm:text-lg font-bold mt-0.5 ${
                inactiveCount > 0 ? "text-warning-deep" : "text-on-surface"
              }`}
            >
              {inactiveCount}
            </span>
          </button>
        ) : (
          <div className="bg-surface p-2.5 sm:p-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <span className="size-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
              Inativos
            </span>
            <span
              className={`block text-base sm:text-lg font-bold mt-0.5 ${
                inactiveCount > 0 ? "text-warning-deep" : "text-on-surface"
              }`}
            >
              {inactiveCount}
            </span>
          </div>
        )}

        {onSelectBucket || onOpenCohorts ? (
          <button
            type="button"
            onClick={() => (onSelectBucket ? onSelectBucket("months") : onOpenCohorts?.())}
            className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <span className="text-xs font-medium text-on-surface-variant block">
              Meses de batismo
            </span>
            <span
              className={`block text-base sm:text-lg font-bold mt-0.5 ${
                cohortsCount > 0 ? "text-primary" : "text-on-surface"
              }`}
            >
              {cohortsCount}
            </span>
          </button>
        ) : (
          <div className="bg-surface p-2.5 sm:p-3">
            <span className="text-xs font-medium text-on-surface-variant block">
              Meses de batismo
            </span>
            <span className="block text-base sm:text-lg font-bold text-on-surface mt-0.5">
              {cohortsCount}
            </span>
          </div>
        )}
      </div>
    </CareCardShell>
  );
}

/* ==================================================
 * 2. SACERDÓCIO DE NOVOS MEMBROS
 * ================================================== */
export interface AaronicPriesthoodCardProps {
  id?: string;
  totalMen: number;
  withPriesthoodCount: number;
  withoutPriesthoodCount: number;
  percentage: number;
  scopeLabel: string;
  onOpenInfo: () => void;
  onOpenDetails: () => void;
  onSelectBucket?: (bucket: AaronicBucketKey) => void;
  detailsLabel?: string;
}

export function AaronicPriesthoodCard({
  id,
  totalMen,
  withPriesthoodCount,
  withoutPriesthoodCount,
  percentage,
  scopeLabel,
  onOpenInfo,
  onOpenDetails,
  onSelectBucket,
  detailsLabel = "Acompanhar ordenações",
}: AaronicPriesthoodCardProps) {
  const chipLabel =
    totalMen === 0
      ? "Sem homens no período"
      : withoutPriesthoodCount === 0
        ? "Todos ordenados"
        : `${withoutPriesthoodCount} aguardando`;

  const chipVariant: StatusChipVariant =
    totalMen === 0 ? "neutral" : withoutPriesthoodCount === 0 ? "success" : "warning";

  return (
    <CareCardShell
      id={id}
      icon="how_to_reg"
      iconBgClass="bg-info-container border border-info-border/70"
      iconColorClass="text-on-info-container"
      title="Sacerdócio de novos membros"
      scopeLabel={scopeLabel}
      headerRight={
        <IconButton
          icon="info"
          onClick={onOpenInfo}
          aria-label="Informações sobre o sacerdócio de novos membros"
          title="Informações sobre o sacerdócio de novos membros"
        />
      }
      footer={
        <>
          <button
            type="button"
            onClick={onOpenDetails}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 -ml-2.5 text-xs sm:text-sm font-semibold text-primary hover:bg-primary-container/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>{detailsLabel}</span>
            <MaterialSymbol name="arrow_forward" size={16} />
          </button>
          {totalMen > 0 && (
            <span className="text-xs text-on-surface-variant tabular-nums">
              {withPriesthoodCount} de {totalMen} {totalMen === 1 ? "homem" : "homens"}
            </span>
          )}
        </>
      }
    >
      <HeroMetricRow
        value={totalMen > 0 ? `${percentage}%` : "—"}
        label="com Sacerdócio Aarônico"
        chipLabel={chipLabel}
        chipVariant={chipVariant}
      />

      <CategoryBar
        showLegend={false}
        segments={[
          {
            key: "with",
            label: "Com sacerdócio",
            value: withPriesthoodCount,
            colorClass: "bg-success",
          },
          {
            key: "awaiting",
            label: "Aguardando",
            value: withoutPriesthoodCount,
            colorClass: "bg-warning",
          },
        ]}
      />

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-surface-container bg-surface-container tabular-nums">
        {onSelectBucket ? (
          <button
            type="button"
            onClick={() => onSelectBucket("with")}
            className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <span className="size-2 rounded-full bg-success shrink-0" aria-hidden="true" />
              Com sacerdócio
            </span>
            <span className="block text-base sm:text-lg font-bold text-on-surface mt-0.5">
              {withPriesthoodCount}
            </span>
          </button>
        ) : (
          <div className="bg-surface p-2.5 sm:p-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <span className="size-2 rounded-full bg-success shrink-0" aria-hidden="true" />
              Com sacerdócio
            </span>
            <span className="block text-base sm:text-lg font-bold text-on-surface mt-0.5">
              {withPriesthoodCount}
            </span>
          </div>
        )}

        {onSelectBucket ? (
          <button
            type="button"
            onClick={() => onSelectBucket("awaiting")}
            className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <span className="size-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
              Aguardando ordenação
            </span>
            <span
              className={`block text-base sm:text-lg font-bold mt-0.5 ${
                withoutPriesthoodCount > 0 ? "text-warning-deep" : "text-on-surface"
              }`}
            >
              {withoutPriesthoodCount}
            </span>
          </button>
        ) : (
          <div className="bg-surface p-2.5 sm:p-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <span className="size-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
              Aguardando ordenação
            </span>
            <span
              className={`block text-base sm:text-lg font-bold mt-0.5 ${
                withoutPriesthoodCount > 0 ? "text-warning-deep" : "text-on-surface"
              }`}
            >
              {withoutPriesthoodCount}
            </span>
          </div>
        )}
      </div>
    </CareCardShell>
  );
}

/* ==================================================
 * 3. PRESENÇA POR GRUPOS FAMILIARES
 * ================================================== */
export interface FamilyAttendanceCardProps {
  id?: string;
  hasRegisteredFamilies?: boolean;
  totalFamilies: number;
  totalMembersInFamilies: number;
  plenasCount: number;
  parciaisCount: number;
  ausentesCount: number;
  plenasPercentage: number;
  scopeLabel?: string;
  emptyHref?: string;
  emptyHrefLabel?: string;
  onOpenInfo: () => void;
  onOpenCategory: (category: "all" | "plena" | "parcial" | "ausente") => void;
  detailsLabel?: string;
}

export function FamilyAttendanceCard({
  id,
  hasRegisteredFamilies = true,
  totalFamilies,
  totalMembersInFamilies,
  plenasCount,
  parciaisCount,
  ausentesCount,
  plenasPercentage,
  scopeLabel = "Período selecionado",
  emptyHref,
  emptyHrefLabel,
  onOpenInfo,
  onOpenCategory,
  detailsLabel = "Ver grupos familiares",
}: FamilyAttendanceCardProps) {
  const hasData = hasRegisteredFamilies && totalFamilies > 0;

  return (
    <CareCardShell
      id={id}
      icon="diversity_3"
      iconBgClass="bg-primary-container border border-primary/20"
      iconColorClass="text-on-primary-container"
      title="Presença por grupos familiares"
      scopeLabel={scopeLabel}
      headerRight={
        <IconButton
          icon="info"
          onClick={onOpenInfo}
          aria-label="Informações sobre presença por grupos familiares"
          title="Informações sobre presença por grupos familiares"
        />
      }
      footer={
        hasData ? (
          <button
            type="button"
            onClick={() => onOpenCategory("all")}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 -ml-2.5 text-xs sm:text-sm font-semibold text-primary hover:bg-primary-container/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>{detailsLabel}</span>
            <MaterialSymbol name="arrow_forward" size={16} />
          </button>
        ) : undefined
      }
    >
      {!hasRegisteredFamilies ? (
        <div className="py-5 px-4 text-center rounded-xl bg-surface-container-low/40 border border-surface-container flex flex-col items-center">
          <MaterialSymbol
            name="family_restroom"
            size={28}
            className="text-on-surface-variant/60 mb-1.5"
          />
          <p className="text-sm font-semibold text-on-surface">
            Nenhum grupo familiar cadastrado na unidade
          </p>
          <p className="text-xs text-on-surface-variant mt-1 max-w-sm">
            Cadastre e organize as famílias na aba Famílias para acompanhar a frequência em conjunto dos lares.
          </p>
          {emptyHref && emptyHrefLabel && (
            <Link
              href={emptyHref}
              className="mt-3 min-h-11 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>{emptyHrefLabel}</span>
              <MaterialSymbol name="arrow_forward" size={14} />
            </Link>
          )}
        </div>
      ) : totalFamilies === 0 ? (
        <div className="py-5 px-4 text-center rounded-xl bg-surface-container-low/40 border border-surface-container">
          <MaterialSymbol
            name="event_busy"
            size={28}
            className="mx-auto text-on-surface-variant/60 mb-1.5"
          />
          <p className="text-sm font-semibold text-on-surface">
            Sem dados familiares no período
          </p>
          <p className="text-xs text-on-surface-variant mt-0.5">
            A presença das famílias será exibida quando houver famílias cadastradas e reuniões registradas.
          </p>
        </div>
      ) : (
        <>
          <HeroMetricRow
            value={`${plenasPercentage}%`}
            label="famílias plenas"
            chipLabel={`${totalFamilies} ${totalFamilies === 1 ? "família" : "famílias"} · ${totalMembersInFamilies} pessoas`}
            chipVariant={
              plenasPercentage >= 70 ? "success" : plenasPercentage >= 40 ? "info" : "warning"
            }
          />

          <CategoryBar
            showLegend={false}
            segments={[
              { key: "plena", label: "Plenas", value: plenasCount, colorClass: "bg-success" },
              { key: "parcial", label: "Parciais", value: parciaisCount, colorClass: "bg-primary" },
              { key: "ausente", label: "Ausentes", value: ausentesCount, colorClass: "bg-warning" },
            ]}
          />

          <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-surface-container bg-surface-container tabular-nums">
            <button
              type="button"
              onClick={() => onOpenCategory("plena")}
              className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <span className="size-2 rounded-full bg-success shrink-0" aria-hidden="true" />
                Plenas
              </span>
              <span className="block text-base sm:text-lg font-bold text-on-surface mt-0.5">
                {plenasCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenCategory("parcial")}
              className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <span className="size-2 rounded-full bg-primary shrink-0" aria-hidden="true" />
                Parciais
              </span>
              <span className="block text-base sm:text-lg font-bold text-on-surface mt-0.5">
                {parciaisCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenCategory("ausente")}
              className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <span className="size-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
                Ausentes
              </span>
              <span
                className={`block text-base sm:text-lg font-bold mt-0.5 ${
                  ausentesCount > 0 ? "text-warning-deep" : "text-on-surface"
                }`}
              >
                {ausentesCount}
              </span>
            </button>
          </div>
        </>
      )}
    </CareCardShell>
  );
}

/* ==================================================
 * 4. CHAMADOS DA UNIDADE / UNIDADES
 * ================================================== */
export type CallingCardQuickFilter = "without_calling" | "with_calling" | "vacant" | "multiple";

export interface UnitCallingsCardProps {
  id?: string;
  title?: string;
  totalCallings: number;
  occupiedCallings: number;
  vacantCallings: number;
  occupancyRate: number;
  presentWithoutCallingCount: number;
  membersWithCallingCount: number;
  membersWithMultipleCallingsCount: number;
  unmatchedOccupiedCallingsCount?: number;
  scopeLabel?: string;
  onOpenInfo: () => void;
  onOpenDetails: () => void;
  onSelectFilter?: (filter: CallingCardQuickFilter) => void;
  detailsLabel?: string;
  extraFooter?: React.ReactNode;
}

export function UnitCallingsCard({
  id,
  title = "Chamados da Unidade",
  totalCallings,
  occupiedCallings,
  vacantCallings,
  occupancyRate,
  presentWithoutCallingCount,
  membersWithCallingCount,
  membersWithMultipleCallingsCount,
  unmatchedOccupiedCallingsCount = 0,
  scopeLabel = "Cadastro atual · período",
  onOpenInfo,
  onOpenDetails,
  onSelectFilter,
  detailsLabel = "Ver detalhes dos chamados",
  extraFooter,
}: UnitCallingsCardProps) {
  const chipLabel =
    totalCallings > 0
      ? `${occupiedCallings} de ${totalCallings} ocupados`
      : "Sem chamados cadastrados";

  const chipVariant: StatusChipVariant =
    totalCallings === 0
      ? "neutral"
      : occupancyRate >= 70
        ? "success"
        : occupancyRate >= 40
          ? "info"
          : "neutral";

  const cells: Array<{
    key: CallingCardQuickFilter;
    label: string;
    value: number;
    valueClass: string;
    hint?: string;
  }> = [
    {
      key: "without_calling",
      label: "Sem chamado",
      value: presentWithoutCallingCount,
      valueClass: presentWithoutCallingCount > 0 ? "text-warning-deep" : "text-on-surface",
      hint: presentWithoutCallingCount > 0 ? "Presentes" : undefined,
    },
    {
      key: "with_calling",
      label: "Com chamado",
      value: membersWithCallingCount,
      valueClass: "text-on-surface",
      hint:
        unmatchedOccupiedCallingsCount > 0
          ? `${unmatchedOccupiedCallingsCount} s/ vínculo`
          : undefined,
    },
    {
      key: "vacant",
      label: "Em aberto",
      value: vacantCallings,
      valueClass: "text-on-surface",
    },
    {
      key: "multiple",
      label: "+1 chamado",
      value: membersWithMultipleCallingsCount,
      valueClass: "text-on-surface",
    },
  ];

  return (
    <CareCardShell
      id={id}
      icon="assignment_ind"
      iconBgClass="bg-primary-container border border-primary/20"
      iconColorClass="text-on-primary-container"
      title={title}
      scopeLabel={scopeLabel}
      headerRight={
        <IconButton
          icon="info"
          onClick={onOpenInfo}
          aria-label={`Informações sobre ${title.toLowerCase()}`}
          title={`Informações sobre ${title.toLowerCase()}`}
        />
      }
      footer={
        <>
          <button
            type="button"
            onClick={onOpenDetails}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 -ml-2.5 text-xs sm:text-sm font-semibold text-primary hover:bg-primary-container/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>{detailsLabel}</span>
            <MaterialSymbol name="arrow_forward" size={16} />
          </button>
          {extraFooter}
        </>
      }
    >
      <HeroMetricRow
        value={totalCallings > 0 ? `${occupancyRate}%` : "—"}
        label="chamados ocupados"
        chipLabel={chipLabel}
        chipVariant={chipVariant}
      />

      <CategoryBar
        showLegend={false}
        segments={[
          { key: "occupied", label: "Ocupados", value: occupiedCallings, colorClass: "bg-primary" },
          {
            key: "vacant",
            label: "Em aberto",
            value: vacantCallings,
            colorClass: "bg-surface-container-high",
          },
        ]}
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-xl border border-surface-container bg-surface-container tabular-nums">
        {cells.map((cell) =>
          onSelectFilter ? (
            <button
              key={cell.key}
              type="button"
              onClick={() => onSelectFilter(cell.key)}
              className="min-h-[56px] w-full bg-surface hover:bg-surface-container-low/80 active:bg-surface-container-low transition-colors p-2.5 sm:p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <span className="text-xs font-medium text-on-surface-variant block">
                {cell.label}
              </span>
              <span className={`block text-base sm:text-lg font-bold mt-0.5 ${cell.valueClass}`}>
                {cell.value}
              </span>
              {cell.hint && (
                <span className="text-xs text-on-surface-variant block mt-0.5">
                  {cell.hint}
                </span>
              )}
            </button>
          ) : (
            <div key={cell.key} className="bg-surface p-2.5 sm:p-3">
              <span className="text-xs font-medium text-on-surface-variant block">
                {cell.label}
              </span>
              <span className={`block text-base sm:text-lg font-bold mt-0.5 ${cell.valueClass}`}>
                {cell.value}
              </span>
              {cell.hint && (
                <span className="text-xs text-on-surface-variant block mt-0.5">
                  {cell.hint}
                </span>
              )}
            </div>
          )
        )}
      </div>
    </CareCardShell>
  );
}
