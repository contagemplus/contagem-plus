"use client";

import dynamic from "next/dynamic";
import { useId, useMemo, useState } from "react";
import {
  AppAccordion,
  AppBottomSheet,
  EmptyState,
  FilterChip,
  SecondaryButton,
  Select,
  SkeletonPulse,
  StatusChip,
} from "@/components/design-system";
import { BarList, Sparkline, type BarListItem } from "@/components/design-system/charts";
import type {
  StakeUnitCallingsItem,
  StakeUnitConstancyItem,
  StakeUnitParticipationItem,
} from "@/lib/analytics/stake-metrics";
import type { StakeUnitRetentionSummary } from "@/lib/analytics/new-member-retention";

const AttendanceTrendChart = dynamic(() => import("@/components/unit/AttendanceTrendChart"), {
  ssr: false,
  loading: () => (
    <div role="status" aria-label="Carregando comparação" className="h-56 sm:h-64 w-full">
      <SkeletonPulse className="h-full w-full rounded-lg bg-surface-container-low" />
    </div>
  ),
});

function shortDate(date: string) {
  return date.slice(5).split("-").reverse().join("/");
}

type UnitSortMode = "alpha" | "change" | "coverage" | "avg";
type DesktopLayoutMode = "list" | "multiples";

interface StakeUnitsComparisonPanelProps {
  units: StakeUnitParticipationItem[];
  constancyByUnit?: StakeUnitConstancyItem[];
  retentionUnits?: StakeUnitRetentionSummary[];
  callingsByUnit?: StakeUnitCallingsItem[];
  onSelectUnit: (unit: StakeUnitParticipationItem) => void;
}

export function StakeUnitsComparisonPanel({
  units,
  constancyByUnit = [],
  retentionUnits = [],
  callingsByUnit = [],
  onSelectUnit,
}: StakeUnitsComparisonPanelProps) {
  const [sortBy, setSortBy] = useState<UnitSortMode>("alpha");
  const [desktopMode, setDesktopMode] = useState<DesktopLayoutMode>("list");

  const sortedUnits = useMemo(() => {
    const copy = [...units];
    if (sortBy === "avg") {
      return copy.sort((a, b) => b.avg - a.avg || a.unitName.localeCompare(b.unitName, "pt-BR"));
    }
    if (sortBy === "change") {
      return copy.sort((a, b) => {
        const ca = a.comparableChange ?? -9999;
        const cb = b.comparableChange ?? -9999;
        if (cb !== ca) return cb - ca;
        return a.unitName.localeCompare(b.unitName, "pt-BR");
      });
    }
    if (sortBy === "coverage") {
      const pendingRatio = (u: StakeUnitParticipationItem) =>
        u.expectedSundays > 0 ? u.recordedSundays / u.expectedSundays : 2;
      return copy.sort(
        (a, b) => pendingRatio(a) - pendingRatio(b) || a.unitName.localeCompare(b.unitName, "pt-BR")
      );
    }
    return copy.sort((a, b) => a.unitName.localeCompare(b.unitName, "pt-BR"));
  }, [units, sortBy]);

  const maxAvg = useMemo(() => Math.max(1, ...units.map((u) => u.avg)), [units]);

  // Escala compartilhada para os pequenos múltiplos no desktop (comparação honesta)
  const sharedSparkDomain = useMemo<[number, number]>(() => {
    const allValues = units.flatMap((u) =>
      u.trend.map((t) => t.current?.total).filter((v): v is number => typeof v === "number")
    );
    if (allValues.length === 0) return [0, 10];
    return [0, Math.max(1, ...allValues)];
  }, [units]);

  const barItems: BarListItem[] = useMemo(
    () =>
      sortedUnits.map((unit) => {
        const sparkValues = unit.trend.map((t) =>
          t.current && !t.current.isIncomplete ? t.current.total : null
        );
        const coverageText =
          unit.expectedSundays > 0
            ? `${unit.recordedSundays}/${unit.expectedSundays} dom.`
            : "Sem base";

        return {
          key: unit.unitId,
          label: `${unit.unitName}${!unit.isActive ? " (encerrada)" : ""}`,
          value: unit.meetingsCount > 0 ? unit.avg : 0,
          displayValue: unit.meetingsCount > 0 ? unit.avg : "—",
          sublabel: (
            <>
              <span>
                {unit.meetingsCount > 0 ? `${unit.unique} distintos` : "Sem média registrada"}
              </span>
              <span>· {coverageText}</span>
            </>
          ),
          sparkline:
            sparkValues.some((v) => v !== null) && sparkValues.length >= 2 ? (
              <Sparkline values={sparkValues} width={52} height={22} />
            ) : undefined,
          trailing:
            unit.comparableChange !== null ? (
              <StatusChip
                size="sm"
                icon={
                  unit.comparableChange > 0
                    ? "trending_up"
                    : unit.comparableChange < 0
                      ? "trending_down"
                      : "trending_flat"
                }
                label={`${unit.comparableChange > 0 ? "+" : ""}${unit.comparableChange}%`}
                variant={
                  unit.comparableChange > 0
                    ? "success"
                    : unit.comparableChange < 0
                      ? "warning"
                      : "neutral"
                }
              />
            ) : undefined,
          onClick: () => onSelectUnit(unit),
          ariaLabel: `Ver ações ou filtrar para ${unit.unitName}`,
        };
      }),
    [sortedUnits, onSelectUnit]
  );

  if (units.length === 0) return null;

  return (
    <section className="min-w-0 rounded-xl border border-surface-container bg-surface p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-on-surface">Comparação entre unidades</h2>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Média observada, tendência recente e cobertura de lançamentos.
          </p>
        </div>

        {units.length >= 2 && (
          <div className="hidden lg:flex items-center gap-1.5">
            <FilterChip
              label="Lista"
              isSelected={desktopMode === "list"}
              onClick={() => setDesktopMode("list")}
            />
            <FilterChip
              label="Grade"
              isSelected={desktopMode === "multiples"}
              onClick={() => setDesktopMode("multiples")}
            />
          </div>
        )}
      </div>

      {units.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Ordenar unidades">
          <FilterChip
            label="A–Z"
            isSelected={sortBy === "alpha"}
            onClick={() => setSortBy("alpha")}
          />
          <FilterChip
            label="Variação"
            isSelected={sortBy === "change"}
            onClick={() => setSortBy("change")}
          />
          <FilterChip
            label="Cobertura"
            isSelected={sortBy === "coverage"}
            onClick={() => setSortBy("coverage")}
          />
          <FilterChip
            label="Média"
            isSelected={sortBy === "avg"}
            onClick={() => setSortBy("avg")}
          />
        </div>
      )}

      {/* Mobile sempre usa BarList vertical; Desktop alterna entre Lista e Pequenos Múltiplos */}
      <div className={desktopMode === "multiples" ? "lg:hidden" : undefined}>
        <BarList items={barItems} maxValue={maxAvg} />
      </div>

      {desktopMode === "multiples" && (
        <div className="hidden lg:grid lg:grid-cols-2 gap-2.5">
          {sortedUnits.map((unit) => {
            const sparkValues = unit.trend.map((t) =>
              t.current && !t.current.isIncomplete ? t.current.total : null
            );
            return (
              <button
                key={unit.unitId}
                type="button"
                onClick={() => onSelectUnit(unit)}
                className="min-h-[44px] rounded-xl border border-surface-container bg-surface-container-low/25 hover:bg-surface-container-low p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-on-surface break-words">
                    {unit.unitName}
                  </span>
                  <span className="text-base font-bold tabular-nums text-primary shrink-0">
                    {unit.meetingsCount > 0 ? unit.avg : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Sparkline
                    values={sparkValues}
                    width={110}
                    height={28}
                    domain={sharedSparkDomain}
                  />
                  {unit.comparableChange !== null && (
                    <StatusChip
                      size="sm"
                      label={`${unit.comparableChange > 0 ? "+" : ""}${unit.comparableChange}%`}
                      variant={
                        unit.comparableChange > 0
                          ? "success"
                          : unit.comparableChange < 0
                            ? "warning"
                            : "neutral"
                      }
                    />
                  )}
                </div>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  {unit.unique} distintos · {unit.recordedSundays}/{unit.expectedSundays} dom.
                </p>
              </button>
            );
          })}
        </div>
      )}

      <CompareStakeUnits
        units={units}
        constancyByUnit={constancyByUnit}
        retentionUnits={retentionUnits}
        callingsByUnit={callingsByUnit}
      />
    </section>
  );
}

interface CompareStakeUnitsProps {
  units: StakeUnitParticipationItem[];
  constancyByUnit?: StakeUnitConstancyItem[];
  retentionUnits?: StakeUnitRetentionSummary[];
  callingsByUnit?: StakeUnitCallingsItem[];
}

export function CompareStakeUnits({
  units,
  constancyByUnit = [],
  retentionUnits = [],
  callingsByUnit = [],
}: CompareStakeUnitsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [firstId, setFirstId] = useState("");
  const [secondId, setSecondId] = useState("");
  const firstLabelId = useId();
  const secondLabelId = useId();

  const first = units.find((unit) => unit.unitId === firstId) ?? units[0];
  const second =
    units.find((unit) => unit.unitId === secondId && unit.unitId !== first?.unitId) ??
    units.find((unit) => unit.unitId !== first?.unitId);

  const rows = useMemo(() => {
    if (!isOpen || !first || !second) return [];
    const firstByDate = new Map(first.trend.map((day) => [day.date, day]));
    const secondByDate = new Map(second.trend.map((day) => [day.date, day]));
    const dates = [...new Set([...firstByDate.keys(), ...secondByDate.keys()])].sort();
    return dates.map((date) => {
      const current = firstByDate.get(date)?.current;
      const other = secondByDate.get(date)?.current;
      return {
        date,
        current: current && !current.isIncomplete ? current.total : null,
        previous: other && !other.isIncomplete ? other.total : null,
        previousDate: date,
        partial: Boolean(current?.isIncomplete || other?.isIncomplete),
        movingAverage: null,
      };
    });
  }, [first, second, isOpen]);

  if (!first || !second) return null;

  const getConstancyHighPct = (unitId: string) => {
    const c = constancyByUnit.find((item) => item.unitId === unitId);
    if (!c || c.totalClassified === 0) return "—";
    return `${Math.round((c.highCount / c.totalClassified) * 100)}%`;
  };

  const getRetentionLabel = (unitId: string) => {
    const r = retentionUnits.find((item) => item.unitId === unitId);
    if (!r || r.baptized === 0) return "—";
    return `${r.retentionRate}% (${r.active}/${r.baptized})`;
  };

  const getCallingsLabel = (unitId: string) => {
    const c = callingsByUnit.find((item) => item.unitId === unitId);
    if (!c || c.totalCallings === 0) return "—";
    return `${c.occupancyRate}%`;
  };

  return (
    <>
      <SecondaryButton
        className="min-h-11"
        iconLeft="compare_arrows"
        onClick={() => setIsOpen(true)}
      >
        Comparar duas unidades
      </SecondaryButton>

      <AppBottomSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Comparar duas unidades"
        subtitle="Evolução dominical e indicadores-chave lado a lado"
      >
        {isOpen && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="min-w-0">
                <Select
                  id={firstLabelId}
                  label="Primeira unidade"
                  value={first.unitId}
                  onChange={(event) => setFirstId(event.target.value)}
                >
                  {units.map((unit) => (
                    <option key={unit.unitId} value={unit.unitId}>
                      {unit.unitName}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="min-w-0">
                <Select
                  id={secondLabelId}
                  label="Segunda unidade"
                  value={second.unitId}
                  onChange={(event) => setSecondId(event.target.value)}
                >
                  {units
                    .filter((unit) => unit.unitId !== first.unitId)
                    .map((unit) => (
                      <option key={unit.unitId} value={unit.unitId}>
                        {unit.unitName}
                      </option>
                    ))}
                </Select>
              </div>
            </div>

            {/* Quadro comparativo multi-indicador */}
            <div className="rounded-xl border border-surface-container bg-surface-container-low/30 p-3">
              <table className="w-full table-fixed text-xs sm:text-sm text-on-surface">
                <thead>
                  <tr className="border-b border-outline-variant/40 text-on-surface-variant">
                    <th scope="col" className="py-1.5 text-left font-semibold w-2/5">
                      Indicador
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold break-words">
                      {first.unitName}
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold break-words">
                      {second.unitName}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/30 tabular-nums">
                  <tr>
                    <th scope="row" className="py-2 text-left font-medium text-on-surface-variant">
                      Média / dom.
                    </th>
                    <td className="py-2 text-right font-bold">{first.meetingsCount ? first.avg : "—"}</td>
                    <td className="py-2 text-right font-bold">{second.meetingsCount ? second.avg : "—"}</td>
                  </tr>
                  <tr>
                    <th scope="row" className="py-2 text-left font-medium text-on-surface-variant">
                      Distintos
                    </th>
                    <td className="py-2 text-right font-semibold">{first.unique}</td>
                    <td className="py-2 text-right font-semibold">{second.unique}</td>
                  </tr>
                  <tr>
                    <th scope="row" className="py-2 text-left font-medium text-on-surface-variant">
                      Cobertura
                    </th>
                    <td className="py-2 text-right">
                      {first.recordedSundays}/{first.expectedSundays}
                    </td>
                    <td className="py-2 text-right">
                      {second.recordedSundays}/{second.expectedSundays}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row" className="py-2 text-left font-medium text-on-surface-variant">
                      Alta constância
                    </th>
                    <td className="py-2 text-right">{getConstancyHighPct(first.unitId)}</td>
                    <td className="py-2 text-right">{getConstancyHighPct(second.unitId)}</td>
                  </tr>
                  <tr>
                    <th scope="row" className="py-2 text-left font-medium text-on-surface-variant">
                      Retenção novos
                    </th>
                    <td className="py-2 text-right">{getRetentionLabel(first.unitId)}</td>
                    <td className="py-2 text-right">{getRetentionLabel(second.unitId)}</td>
                  </tr>
                  <tr>
                    <th scope="row" className="py-2 text-left font-medium text-on-surface-variant">
                      Chamados
                    </th>
                    <td className="py-2 text-right">{getCallingsLabel(first.unitId)}</td>
                    <td className="py-2 text-right">{getCallingsLabel(second.unitId)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {rows.some((row) => row.current !== null || row.previous !== null) ? (
              <>
                <AttendanceTrendChart
                  rows={rows}
                  compare
                  showMovingAverage={false}
                  indicatorLabel="Participantes"
                  currentName={first.unitName}
                  previousName={second.unitName}
                  formatDate={shortDate}
                />
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                  <span>
                    <span
                      className="mr-1 inline-block w-4 align-middle border-t-2 border-primary"
                      aria-hidden="true"
                    />
                    {first.unitName}
                  </span>
                  <span>
                    <span
                      className="mr-1 inline-block w-4 align-middle border-t-2 border-dashed border-on-surface-variant"
                      aria-hidden="true"
                    />
                    {second.unitName}
                  </span>
                </p>

                <AppAccordion title="Ver valores por domingo" headingLevel="h3">
                  <table className="w-full table-fixed text-right text-sm text-on-surface">
                    <thead>
                      <tr className="border-b border-outline-variant/40">
                        <th scope="col" className="py-2 text-left">
                          Domingo
                        </th>
                        <th scope="col" className="break-words">
                          {first.unitName}
                        </th>
                        <th scope="col" className="break-words">
                          {second.unitName}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/30 tabular-nums">
                      {rows.map((row) => (
                        <tr key={row.date}>
                          <th scope="row" className="py-2 text-left font-medium">
                            {shortDate(row.date)}
                          </th>
                          <td>{row.current ?? "—"}</td>
                          <td>{row.previous ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="pt-2 text-xs text-on-surface-variant">
                    Traço indica domingo sem reunião concluída ou com cobertura parcial.
                  </p>
                </AppAccordion>
              </>
            ) : (
              <EmptyState
                icon="show_chart"
                title="Sem domingos com registro completo"
                description="Selecione unidades com registros completos neste período."
              />
            )}
          </div>
        )}
      </AppBottomSheet>
    </>
  );
}
