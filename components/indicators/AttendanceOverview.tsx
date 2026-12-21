"use client";

import dynamic from "next/dynamic";
import { useId, useMemo, useState, type ReactNode } from "react";
import {
  AppBottomSheet,
  EmptyState,
  FilterChip,
  MaterialSymbol,
  Select,
  SkeletonPulse,
  StatusChip,
} from "@/components/design-system";
import type { AttendanceComparison, AttendanceComparisonRow } from "@/lib/analytics/attendance-comparison";
import { computeAdaptiveAttendanceYAxis } from "@/lib/analytics/chart-scale";
import type { AttendanceChartPoint, ChartMode, ChartSeries } from "@/components/unit/AttendanceTrendChart";

const AttendanceTrendChart = dynamic(() => import("@/components/unit/AttendanceTrendChart"), {
  ssr: false,
  loading: () => (
    <div role="status" aria-label="Carregando gráfico" className="h-56 sm:h-64 w-full">
      <SkeletonPulse className="h-full w-full rounded-lg bg-surface-container-low" />
    </div>
  ),
});

const series: Record<ChartSeries, string> = {
  total: "Total",
  membros: "Membros",
  amigos: "Visitantes",
  transmissao: "Transmissão",
};

const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const shortDate = (date: string) => date.slice(5).split("-").reverse().join("/");
const fullDate = (date: string) => date.split("-").reverse().join("/");

function describeDay(row: AttendanceComparisonRow) {
  if (row.current?.isStakeConference) {
    return row.current.isIncomplete
      ? "Conferência da Estaca · Registro parcial"
      : "Conferência da Estaca";
  }
  if (row.current?.isIncomplete) return "Registro parcial";
  if (row.current) return "Registrado";
  return row.status === "no_meeting" ? "Sem reunião" : "Sem lançamento";
}

interface AttendanceOverviewProps {
  average: number;
  completeAverage?: number | null;
  distinctMembers: number;
  observedSundays: number;
  recorded: number;
  expected: number;
  pending: number;
  coverageUnit: string;
  comparison?: AttendanceComparison;
  qualitySection: string;
  onOpenQuality?: () => void;
  children?: ReactNode;
}

export function AttendanceOverview({
  average,
  completeAverage = null,
  distinctMembers,
  observedSundays,
  recorded,
  expected,
  pending,
  coverageUnit,
  comparison,
  qualitySection,
  onOpenQuality,
  children,
}: AttendanceOverviewProps) {
  const summaryId = useId();
  const chartId = useId();
  const seriesId = useId();
  const [chartMode, setChartMode] = useState<ChartMode>("trend");
  const [showPrevious, setShowPrevious] = useState(false);
  const [showValues, setShowValues] = useState(false);
  const [showMovingAverage, setShowMovingAverage] = useState(false);
  const [showIqrBand, setShowIqrBand] = useState(false);
  const [activeSeries, setActiveSeries] = useState<ChartSeries>("total");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const rows = useMemo(() => {
    const days = comparison?.rows ?? [];
    // Pré-coleta dias realizados completos (ignorando no_meeting na contagem de 4 domingos realizados)
    const completeObserved = days.filter(
      (day) => day.current && !day.current.isIncomplete
    );
    const completeIndexByDate = new Map(completeObserved.map((day, idx) => [day.date, idx]));

    return days.map((row): AttendanceChartPoint => {
      const current = row.current?.[activeSeries] ?? null;
      let movingAverage: number | null = null;
      const compIdx = completeIndexByDate.get(row.date);
      if (compIdx !== undefined && compIdx >= 3) {
        const recent = completeObserved.slice(compIdx - 3, compIdx + 1);
        const rowIndexInDays = days.findIndex((d) => d.date === row.date);
        const firstRecentIndex = days.findIndex((d) => d.date === recent[0].date);
        const span = days.slice(firstRecentIndex, rowIndexInDays + 1);
        const hasMissingGap = span.some((d) => !d.current && d.status !== "no_meeting");
        const sameScope = recent.every(
          (day) => day.current?.meetingScope === row.current?.meetingScope
        );
        if (!hasMissingGap && sameScope) {
          movingAverage = Math.round(
            recent.reduce((sum, day) => sum + (day.current?.[activeSeries] ?? 0), 0) / 4
          );
        }
      }

      return {
        date: row.date,
        current,
        previous: row.comparable ? row.previous?.[activeSeries] ?? null : null,
        previousDate: row.previousDate,
        partial: Boolean(row.current?.isIncomplete),
        movingAverage,
        status: row.status,
        membros: row.current?.membros ?? null,
        amigos: row.current?.amigos ?? null,
        transmissao: row.current?.transmissao ?? null,
        conferencia: row.current?.conferencia ?? null,
        isStakeConference: Boolean(row.current?.isStakeConference),
      };
    });
  }, [comparison, activeSeries]);

  const hasSeries = rows.some((row) => row.current !== null);
  const hasPairs = (comparison?.pairCount ?? 0) > 0;
  const change = comparison?.percentChange;
  const activeSeriesSummary = comparison?.seriesSummary?.[activeSeries];
  const compare = chartMode === "trend" && showPrevious && hasPairs;
  const canSmooth = chartMode === "trend" && rows.some((row) => row.movingAverage !== null);
  const smoothing = showMovingAverage && !showPrevious && canSmooth;
  const hasQuartiles = chartMode === "trend" && activeSeries === "total" && Boolean(comparison?.quartiles);
  const iqrActive = hasQuartiles && showIqrBand && !showPrevious;
  const hasPartial = rows.some((row) => row.partial);
  const hasTransmissao = rows.some((row) => (row.transmissao ?? 0) > 0);
  const hasConferencia = rows.some((row) => (row.conferencia ?? 0) > 0);
  const stakeConferencePoints = useMemo(
    () => rows.filter((row) => row.isStakeConference && row.current !== null),
    [rows]
  );
  const coveragePercent = expected ? Math.round((recorded / expected) * 100) : null;
  const selectedPoint =
    rows.find((row) => row.date === selectedDate && row.current !== null) ?? null;

  const comparisonQuartiles = comparison?.quartiles;

  const activeSeriesStats = useMemo(() => {
    const observedValues = rows
      .map((r) => r.current)
      .filter((v): v is number => v !== null && Number.isFinite(v) && v >= 0);

    if (observedValues.length === 0) {
      return {
        average: null as number | null,
        min: null as number | null,
        max: null as number | null,
        isScaleAdapted: false,
      };
    }

    const seriesAverage =
      activeSeries === "total"
        ? observedSundays > 0
          ? average
          : null
        : Math.round((observedValues.reduce((sum, v) => sum + v, 0) / observedValues.length) * 10) / 10;

    const visibleValues = [...observedValues];
    if (compare) {
      for (const r of rows) {
        if (r.previous !== null && Number.isFinite(r.previous) && r.previous >= 0) {
          visibleValues.push(r.previous);
        }
      }
    }
    if (smoothing) {
      for (const r of rows) {
        if (r.movingAverage !== null && Number.isFinite(r.movingAverage) && r.movingAverage >= 0) {
          visibleValues.push(r.movingAverage);
        }
      }
    }
    if (seriesAverage !== null && Number.isFinite(seriesAverage) && seriesAverage > 0) {
      visibleValues.push(seriesAverage);
    }
    if (iqrActive && comparisonQuartiles) {
      visibleValues.push(comparisonQuartiles.first, comparisonQuartiles.third);
    }

    const isScaleAdapted =
      chartMode === "trend" ? computeAdaptiveAttendanceYAxis(visibleValues).isAdapted : false;

    return {
      average: seriesAverage,
      min: Math.min(...observedValues),
      max: Math.max(...observedValues),
      isScaleAdapted,
    };
  }, [rows, activeSeries, observedSundays, average, compare, smoothing, iqrActive, comparisonQuartiles, chartMode]);

  return (
    <div className="min-w-0 space-y-3.5">
      <section aria-labelledby={summaryId} className="space-y-2">
        <h2 id={summaryId} className="text-base font-bold text-on-surface">
          Resumo do período
        </h2>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-surface-container bg-surface-container sm:grid-cols-3">
          <div className="col-span-2 bg-surface p-4 sm:col-span-1">
            <dt className="text-sm font-semibold text-on-surface-variant">
              Participantes por domingo
            </dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-3xl font-bold tabular-nums text-primary">
                {observedSundays > 0 ? number.format(average) : "—"}
              </span>
              {observedSundays > 0 && hasPairs && change !== null && change !== undefined && (
                <StatusChip
                  size="sm"
                  icon={change > 0 ? "trending_up" : change < 0 ? "trending_down" : "trending_flat"}
                  label={`${change > 0 ? "+" : ""}${change}%`}
                  variant={change > 0 ? "success" : change < 0 ? "warning" : "neutral"}
                />
              )}
            </dd>
            <dd className="mt-1 text-xs text-on-surface-variant tabular-nums">
              {observedSundays
                ? observedSundays + (observedSundays === 1 ? " domingo observado" : " domingos observados")
                : "Sem reunião registrada"}
              {hasPartial && completeAverage !== null && ` · ${number.format(completeAverage)} em completos`}
            </dd>
          </div>
          <div className="min-w-0 bg-surface p-4">
            <dt className="text-sm font-semibold text-on-surface-variant">Membros distintos</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-on-surface">
              {observedSundays ? number.format(distinctMembers) : "—"}
            </dd>
            <dd className="mt-1 text-xs text-on-surface-variant">Com presença nominal</dd>
          </div>
          <div className="min-w-0 bg-surface p-4">
            <dt className="text-sm font-semibold text-on-surface-variant">Cobertura dos registros</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-on-surface">
              {expected ? `${recorded}/${expected}` : "—"}
            </dd>
            <dd className="mt-1 text-xs text-on-surface-variant tabular-nums">
              {coveragePercent === null ? "Sem base" : `${coveragePercent}% dos ${coverageUnit}`}
            </dd>
          </div>
        </dl>
      </section>

      <div
        className={
          children
            ? "grid min-w-0 items-start gap-3.5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
            : undefined
        }
      >
        <section
          aria-labelledby={chartId}
          className="min-w-0 space-y-3 rounded-xl border border-surface-container bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h2 id={chartId} className="text-base font-bold text-on-surface">
                Evolução da participação
              </h2>
              {hasSeries && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-on-surface-variant tabular-nums">
                  {chartMode === "trend" && activeSeriesStats.average !== null && activeSeriesStats.min !== null && activeSeriesStats.max !== null ? (
                    <>
                      <span>
                        Média {number.format(activeSeriesStats.average)} · Mín{" "}
                        {number.format(activeSeriesStats.min)} · Máx {number.format(activeSeriesStats.max)}
                      </span>
                      {activeSeriesStats.isScaleAdapted && (
                        <span className="rounded-full bg-neutral-container px-2 py-0.5 text-xs font-medium text-on-neutral-container">
                          Escala ajustada
                        </span>
                      )}
                    </>
                  ) : chartMode === "composition" ? (
                    <span>
                      Distribuição por perfil (
                      {hasTransmissao && hasConferencia
                        ? "Membros, visitantes, transmissão e conferência"
                        : hasTransmissao
                          ? "Membros, visitantes e transmissão"
                          : hasConferencia
                            ? "Membros, visitantes e conferência"
                            : "Membros e visitantes"}
                      )
                    </span>
                  ) : null}
                </div>
              )}
            </div>
            {hasSeries && (
              <div
                role="group"
                aria-label="Modo do gráfico"
                className="inline-flex items-center rounded-full bg-surface-container-low p-1"
              >
                <button
                  type="button"
                  aria-pressed={chartMode === "trend"}
                  onClick={() => setChartMode("trend")}
                  className={
                    chartMode === "trend"
                      ? "min-h-11 sm:min-h-9 rounded-full bg-surface px-3.5 text-xs font-semibold text-primary shadow-xs transition-colors cursor-pointer"
                      : "min-h-11 sm:min-h-9 rounded-full px-3.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                  }
                >
                  Tendência
                </button>
                <button
                  type="button"
                  aria-pressed={chartMode === "composition"}
                  onClick={() => setChartMode("composition")}
                  className={
                    chartMode === "composition"
                      ? "min-h-11 sm:min-h-9 rounded-full bg-surface px-3.5 text-xs font-semibold text-primary shadow-xs transition-colors cursor-pointer"
                      : "min-h-11 sm:min-h-9 rounded-full px-3.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                  }
                >
                  Composição
                </button>
              </div>
            )}
          </div>

          {hasSeries ? (
            <>
              {chartMode === "trend" && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex min-w-0 items-center gap-2 mr-1">
                    <label htmlFor={seriesId} className="text-sm font-medium text-on-surface shrink-0">
                      Série
                    </label>
                    <Select
                      id={seriesId}
                      value={activeSeries}
                      onChange={(event) => setActiveSeries(event.target.value as ChartSeries)}
                      className="w-auto min-h-11 font-medium"
                    >
                      {Object.entries(series).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <FilterChip
                    label={showPrevious ? "Ocultar anterior" : "Comparar"}
                    isSelected={showPrevious}
                    onClick={() => setShowPrevious((value) => !value)}
                    className="min-h-11"
                  />
                  {!showPrevious && canSmooth && (
                    <FilterChip
                      label="Média móvel (4 dom.)"
                      isSelected={showMovingAverage}
                      onClick={() => setShowMovingAverage((value) => !value)}
                      className="min-h-11"
                    />
                  )}
                  {!showPrevious && hasQuartiles && (
                    <FilterChip
                      label="Faixa central (50%)"
                      isSelected={showIqrBand}
                      onClick={() => setShowIqrBand((value) => !value)}
                      className="min-h-11"
                    />
                  )}
                </div>
              )}

              <AttendanceTrendChart
                rows={rows}
                compare={compare}
                showMovingAverage={smoothing}
                formatDate={shortDate}
                indicatorLabel={series[activeSeries]}
                mode={chartMode}
                averageReference={activeSeriesStats.average}
                iqrBand={comparison?.quartiles ?? null}
                showIqrBand={iqrActive}
                selectedDate={selectedDate}
                onSelectDate={(point) => setSelectedDate(point.date)}
              />

              {selectedPoint && (
                <div
                  aria-live="polite"
                  className="rounded-lg bg-surface-container-low/70 border border-surface-container px-3 py-2 text-xs text-on-surface flex flex-wrap items-center justify-between gap-2 tabular-nums"
                >
                  <span className="font-semibold">
                    {fullDate(selectedPoint.date)} ·{" "}
                    {selectedPoint.isStakeConference
                      ? chartMode === "composition"
                        ? `Conferência da Estaca ${selectedPoint.conferencia ?? selectedPoint.current ?? 0}${
                            (selectedPoint.transmissao ?? 0) > 0 ? ` · Transmissão ${selectedPoint.transmissao}` : ""
                          }`
                        : `Conferência da Estaca · ${series[activeSeries]}: ${selectedPoint.current ?? "—"}`
                      : chartMode === "composition"
                        ? `Membros ${selectedPoint.membros ?? 0} · Visitantes ${selectedPoint.amigos ?? 0} · Transmissão ${selectedPoint.transmissao ?? 0}`
                        : `${series[activeSeries]}: ${selectedPoint.current ?? "—"}`}
                    {selectedPoint.partial && " (parcial)"}
                  </span>
                  {compare && selectedPoint.previous !== null && selectedPoint.previousDate && (
                    <span className="text-on-surface-variant">
                      Anterior ({shortDate(selectedPoint.previousDate)}): {selectedPoint.previous}
                    </span>
                  )}
                </div>
              )}

              {chartMode === "trend" && showPrevious && (
                <p className="text-sm text-on-surface-variant tabular-nums" aria-live="polite">
                  {hasPairs && comparison ? (
                    <>
                      {comparison.pairCount}{" "}
                      {comparison.pairCount === 1 ? "domingo comparável" : "domingos comparáveis"}.
                      {activeSeriesSummary &&
                        activeSeriesSummary.currentAverage !== null &&
                        activeSeriesSummary.previousAverage !== null && (
                          <>
                            {" "}
                            Média de {number.format(activeSeriesSummary.currentAverage)} ante{" "}
                            {number.format(activeSeriesSummary.previousAverage)}
                            {activeSeriesSummary.percentChange != null
                              ? ` (${activeSeriesSummary.percentChange > 0 ? "+" : ""}${activeSeriesSummary.percentChange}%)`
                              : ""}
                            .
                          </>
                        )}
                    </>
                  ) : (
                    "Sem domingos comparáveis. A comparação exige registros completos e o mesmo conjunto de locais."
                  )}
                </p>
              )}

              <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant/40 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant tabular-nums">
                  {chartMode === "composition" ? (
                    <>
                      <span>
                        <span className="mr-1.5 inline-block size-2.5 rounded-full bg-primary align-middle" aria-hidden="true" />
                        Membros
                      </span>
                      <span>
                        <span className="mr-1.5 inline-block size-2.5 rounded-full bg-visitor align-middle" aria-hidden="true" />
                        Visitantes
                      </span>
                      {hasTransmissao && (
                        <span>
                          <span className="mr-1.5 inline-block size-2.5 rounded-full bg-friend align-middle" aria-hidden="true" />
                          Transmissão
                        </span>
                      )}
                      {stakeConferencePoints.map((cp) => (
                        <span key={`conf-comp-${cp.date}`}>
                          <span
                            className="mr-1.5 inline-block size-2.5 rounded-full bg-attention align-middle"
                            aria-hidden="true"
                          />
                          {shortDate(cp.date)} Conferência da Estaca
                        </span>
                      ))}
                    </>
                  ) : (
                    <>
                      <span>
                        <span className="mr-1 inline-block w-4 align-middle border-t-2 border-primary" aria-hidden="true" />
                        Período selecionado
                      </span>
                      {!iqrActive && activeSeriesStats.average !== null && activeSeriesStats.average > 0 && (
                        <span>
                          <span className="mr-1 inline-block w-4 align-middle border-t-2 border-dashed border-outline" aria-hidden="true" />
                          Média ({number.format(activeSeriesStats.average)})
                        </span>
                      )}
                      {compare && (
                        <span>
                          <span className="mr-1 inline-block w-4 align-middle border-t-2 border-dashed border-on-surface-variant" aria-hidden="true" />
                          Período anterior
                        </span>
                      )}
                      {smoothing && (
                        <span>
                          <span className="mr-1 inline-block w-4 align-middle border-t-2 border-dotted border-outline" aria-hidden="true" />
                          Média móvel
                        </span>
                      )}
                      {iqrActive && (
                        <span>
                          <span className="mr-1 inline-block size-2.5 rounded-xs bg-primary-container align-middle" aria-hidden="true" />
                          Faixa central (50%)
                        </span>
                      )}
                      {hasPartial && (
                        <span>
                          <span className="mr-1 inline-block size-2 rounded-full border-2 border-primary align-middle" aria-hidden="true" />
                          Registro parcial
                        </span>
                      )}
                      {stakeConferencePoints.map((cp) => (
                        <span key={`conf-trend-${cp.date}`}>
                          <span
                            className="mr-1.5 inline-block size-2.5 rounded-full bg-attention align-middle"
                            aria-hidden="true"
                          />
                          {shortDate(cp.date)} Conferência da Estaca
                        </span>
                      ))}
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowValues(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 self-start sm:self-auto rounded-lg px-2.5 text-sm font-semibold text-primary hover:bg-primary-container/40 transition-colors cursor-pointer shrink-0"
                >
                  <MaterialSymbol name="list" size={18} />
                  Ver valores por domingo
                </button>
              </div>
            </>
          ) : (
            <EmptyState
              icon="show_chart"
              title="Sem reuniões registradas"
              description="Os valores aparecem após a conclusão dos lançamentos."
            />
          )}
        </section>
        {children}
      </div>

      {pending > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-warning-container px-4 py-2 text-on-warning-container">
          <p className="flex items-center gap-2 text-sm font-semibold tabular-nums">
            <MaterialSymbol name="pending_actions" size={20} />
            {pending} {pending === 1 ? "lançamento pendente" : "lançamentos pendentes"}
          </p>
          {onOpenQuality ? (
            <button
              type="button"
              onClick={onOpenQuality}
              className="inline-flex min-h-11 items-center gap-1 rounded font-semibold underline focus-visible:outline-2 cursor-pointer"
            >
              Ver registros <MaterialSymbol name="arrow_forward" size={16} />
            </button>
          ) : (
            <a
              className="inline-flex min-h-11 items-center gap-1 rounded font-semibold underline focus-visible:outline-2"
              href={qualitySection}
            >
              Ver registros <MaterialSymbol name="arrow_forward" size={16} />
            </a>
          )}
        </div>
      )}

      <AppBottomSheet
        isOpen={showValues}
        onClose={() => setShowValues(false)}
        title="Valores por domingo"
        subtitle={series[activeSeries]}
      >
        {showValues && activeSeries === "total" && comparison?.quartiles && (
          <div className="mb-3 rounded-xl bg-surface-container-low p-3 space-y-2">
            <p className="text-sm text-on-surface-variant">
              Em {comparison.quartiles.count} domingos completos com os mesmos locais, a mediana foi de{" "}
              <strong className="text-on-surface tabular-nums">
                {number.format(comparison.quartiles.median)}
              </strong>{" "}
              participantes (50% centrais entre{" "}
              <strong className="text-on-surface tabular-nums">
                {number.format(comparison.quartiles.first)}
              </strong>{" "}
              e{" "}
              <strong className="text-on-surface tabular-nums">
                {number.format(comparison.quartiles.third)}
              </strong>
              ).
            </p>
            <div className="grid grid-cols-5 gap-1 pt-1 text-center text-xs tabular-nums border-t border-outline-variant/40">
              <div>
                <span className="block text-on-surface-variant">Mín</span>
                <span className="font-bold text-on-surface">{number.format(comparison.quartiles.min)}</span>
              </div>
              <div>
                <span className="block text-on-surface-variant">Q1</span>
                <span className="font-bold text-on-surface">{number.format(comparison.quartiles.first)}</span>
              </div>
              <div className="rounded bg-primary-container/60 py-0.5">
                <span className="block text-on-primary-container font-medium">Mediana</span>
                <span className="font-bold text-on-primary-container">{number.format(comparison.quartiles.median)}</span>
              </div>
              <div>
                <span className="block text-on-surface-variant">Q3</span>
                <span className="font-bold text-on-surface">{number.format(comparison.quartiles.third)}</span>
              </div>
              <div>
                <span className="block text-on-surface-variant">Máx</span>
                <span className="font-bold text-on-surface">{number.format(comparison.quartiles.max)}</span>
              </div>
            </div>
          </div>
        )}
        {showValues && (
          <ul className="divide-y divide-outline-variant/40">
            {comparison?.rows.map((row) => (
              <li key={row.date} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                <div>
                  <time dateTime={row.date} className="text-sm font-semibold text-on-surface">
                    {fullDate(row.date)}
                  </time>
                  {row.current?.isStakeConference ? (
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-on-attention-container">
                      <span className="inline-block size-2 rounded-full bg-attention" aria-hidden="true" />
                      {describeDay(row)}
                    </p>
                  ) : (
                    <p className="text-xs text-on-surface-variant">{describeDay(row)}</p>
                  )}
                </div>
                <div className="text-right text-sm font-semibold tabular-nums text-on-surface">
                  {row.current?.[activeSeries] ?? "—"}
                  {showPrevious && (
                    <p className="text-xs font-normal text-on-surface-variant">
                      {row.comparable && row.previous && row.previousDate
                        ? `Anterior (${shortDate(row.previousDate)}) · ${row.previous[activeSeries]}`
                        : "Sem par comparável"}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </AppBottomSheet>
    </div>
  );
}
