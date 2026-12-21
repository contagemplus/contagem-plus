"use client";

import { useId, useMemo } from "react";
import { useReducedMotion } from "motion/react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltipCard,
  type ChartConfig,
  type ChartTooltipRow,
} from "@/components/design-system/charts";
import { computeAdaptiveAttendanceYAxis } from "@/lib/analytics/chart-scale";

export type ChartSeries = "total" | "membros" | "amigos" | "transmissao";
export type ChartMode = "trend" | "composition";
type StackedLayer = "membros" | "amigos" | "transmissao" | "conferencia";

export interface AttendanceChartPoint {
  date: string;
  current: number | null;
  previous: number | null;
  previousDate?: string;
  partial: boolean;
  movingAverage: number | null;
  status?: "completed" | "no_meeting" | "not_recorded";
  membros?: number | null;
  amigos?: number | null;
  transmissao?: number | null;
  conferencia?: number | null;
  isStakeConference?: boolean;
}

interface AttendanceTrendChartProps {
  rows: AttendanceChartPoint[];
  compare: boolean;
  showMovingAverage: boolean;
  indicatorLabel: string;
  currentName?: string;
  previousName?: string;
  formatDate: (date: string) => string;
  mode?: ChartMode;
  averageReference?: number | null;
  iqrBand?: { first: number; median: number; third: number } | null;
  showIqrBand?: boolean;
  selectedDate?: string | null;
  onSelectDate?: (point: AttendanceChartPoint) => void;
  adaptiveScale?: boolean;
}

const decimalFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

const compactNumber = (value: number) => {
  if (value >= 1000) {
    const k = value / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1).replace(".", ",")}k`;
  }
  return String(value);
};

function renderStackedBarShape(layer: StackedLayer) {
  return function StackedBarSegment(props: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    fill?: string;
    payload?: AttendanceChartPoint;
  }) {
    const { x, y, width, height, fill, payload } = props;
    if (
      typeof x !== "number" ||
      typeof y !== "number" ||
      typeof width !== "number" ||
      typeof height !== "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      width <= 0 ||
      height <= 0
    ) {
      return <g />;
    }

    const topLayer: StackedLayer | null =
      (payload?.conferencia ?? 0) > 0
        ? "conferencia"
        : (payload?.transmissao ?? 0) > 0
          ? "transmissao"
          : (payload?.amigos ?? 0) > 0
            ? "amigos"
            : (payload?.membros ?? 0) > 0
              ? "membros"
              : null;

    const isTop = topLayer === layer;
    const strokeWidth = height > 3 ? 1.5 : 0;

    if (isTop) {
      const r = Math.min(6, width / 2, height);
      const d = `M ${x},${y + height} L ${x},${y + r} Q ${x},${y} ${x + r},${y} L ${x + width - r},${y} Q ${x + width},${y} ${x + width},${y + r} L ${x + width},${y + height} Z`;
      return <path d={d} fill={fill} stroke="var(--color-surface)" strokeWidth={strokeWidth} />;
    }

    const d = `M ${x},${y} L ${x + width},${y} L ${x + width},${y + height} L ${x},${y + height} Z`;
    return <path d={d} fill={fill} stroke="var(--color-surface)" strokeWidth={strokeWidth} />;
  };
}

export default function AttendanceTrendChart({
  rows,
  compare,
  showMovingAverage,
  indicatorLabel,
  formatDate,
  currentName,
  previousName,
  mode = "trend",
  averageReference = null,
  iqrBand = null,
  showIqrBand = false,
  selectedDate = null,
  onSelectDate,
  adaptiveScale = true,
}: AttendanceTrendChartProps) {
  const prefersReducedMotion = useReducedMotion();
  const rawId = useId();
  const gradientId = `attendance-area-${rawId.replace(/:/g, "")}`;

  const chartConfig: ChartConfig = useMemo(
    () => ({
      current: {
        label: currentName ?? "Período selecionado",
        color: "var(--color-primary)",
      },
      previous: {
        label: previousName ?? "Período anterior",
        color: "var(--color-on-surface-variant)",
        dashed: true,
      },
      movingAverage: {
        label: "Média móvel (4 dom.)",
        color: "var(--color-outline)",
        dashed: true,
      },
      membros: {
        label: "Membros",
        color: "var(--color-primary)",
      },
      amigos: {
        label: "Visitantes",
        color: "var(--color-visitor)",
      },
      transmissao: {
        label: "Transmissão",
        color: "var(--color-friend)",
      },
      conferencia: {
        label: "Conferência da Estaca",
        color: "var(--color-attention)",
      },
    }),
    [currentName, previousName]
  );

  const yScale = useMemo(() => {
    if (mode !== "trend" || !adaptiveScale) return null;
    const values: number[] = [];
    for (const r of rows) {
      if (r.current !== null && Number.isFinite(r.current) && r.current >= 0) {
        values.push(r.current);
      }
      if (compare && r.previous !== null && Number.isFinite(r.previous) && r.previous >= 0) {
        values.push(r.previous);
      }
      if (
        showMovingAverage &&
        r.movingAverage !== null &&
        Number.isFinite(r.movingAverage) &&
        r.movingAverage >= 0
      ) {
        values.push(r.movingAverage);
      }
    }
    if (averageReference !== null && Number.isFinite(averageReference) && averageReference > 0) {
      values.push(averageReference);
    }
    if (showIqrBand && iqrBand) {
      if (Number.isFinite(iqrBand.first) && iqrBand.first >= 0) values.push(iqrBand.first);
      if (Number.isFinite(iqrBand.third) && iqrBand.third >= 0) values.push(iqrBand.third);
    }
    return computeAdaptiveAttendanceYAxis(values);
  }, [mode, adaptiveScale, rows, compare, showMovingAverage, averageReference, showIqrBand, iqrBand]);

  const hasTransmissao = useMemo(() => rows.some((r) => (r.transmissao ?? 0) > 0), [rows]);
  const hasConferencia = useMemo(() => rows.some((r) => (r.conferencia ?? 0) > 0), [rows]);

  const gapRows = useMemo(
    () => (rows.length <= 18 ? rows.filter((r) => r.current === null) : []),
    [rows]
  );

  const summaryText = useMemo(() => {
    const observed = rows.filter((r) => r.current !== null);
    if (observed.length === 0) return "Sem dados no gráfico.";
    const last = observed[observed.length - 1];
    return `${indicatorLabel} em ${observed.length} domingos. Último registro (${formatDate(last.date)}): ${last.current}.`;
  }, [rows, indicatorLabel, formatDate]);

  return (
    <ChartContainer
      config={chartConfig}
      ariaLabel={`Gráfico de ${indicatorLabel}`}
      summaryText={summaryText}
      heightClassName="h-56 sm:h-64"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <ComposedChart
          data={rows}
          barCategoryGap="24%"
          margin={{ left: 0, right: 12, bottom: 4, top: 12 }}
          onClick={(state) => {
            const payload = (state as { activePayload?: Array<{ payload?: AttendanceChartPoint }> } | null)
              ?.activePayload?.[0]?.payload;
            if (payload && onSelectDate) {
              onSelectDate(payload);
            }
          }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.16} />
              <stop offset="85%" stopColor="var(--color-primary)" stopOpacity={0.02} />
              <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--color-outline-variant)"
            strokeDasharray="3 3"
            strokeOpacity={0.55}
          />
          <XAxis
            dataKey="date"
            tickFormatter={formatDate}
            tick={{ fontSize: 12, fill: "var(--color-on-surface-variant)" }}
            axisLine={false}
            tickLine={false}
            dy={6}
            padding={mode === "trend" ? { left: 8, right: 8 } : undefined}
            minTickGap={24}
            interval="preserveStartEnd"
          />
          <YAxis
            allowDecimals={false}
            domain={mode === "trend" && adaptiveScale && yScale ? yScale.domain : [0, "auto"]}
            ticks={mode === "trend" && adaptiveScale && yScale ? yScale.ticks : undefined}
            tickFormatter={compactNumber}
            tick={{ fontSize: 12, fill: "var(--color-on-surface-variant)" }}
            axisLine={false}
            tickLine={false}
            width={42}
          />
          <Tooltip
            cursor={
              mode === "composition"
                ? { fill: "var(--color-surface-container-low)", fillOpacity: 0.65 }
                : { stroke: "var(--color-outline-variant)", strokeWidth: 1.5, strokeDasharray: "3 3" }
            }
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as AttendanceChartPoint | undefined;
              if (!active || !point) return null;

              const hasCompositionData =
                point.membros !== null ||
                point.amigos !== null ||
                point.transmissao !== null ||
                (point.conferencia ?? 0) > 0;

              if (point.current === null && (mode === "trend" || !hasCompositionData)) {
                return (
                  <ChartTooltipCard
                    title={formatDate(point.date)}
                    rows={[
                      {
                        label: "Situação",
                        value: point.status === "no_meeting" ? "Sem reunião" : "Sem lançamento",
                        muted: true,
                      },
                    ]}
                  />
                );
              }

              if (mode === "composition") {
                const membros = point.membros ?? 0;
                const amigos = point.amigos ?? 0;
                const transmissao = point.transmissao ?? 0;
                const conferencia = point.conferencia ?? 0;
                const total = membros + amigos + transmissao + conferencia;
                const pct = (part: number) =>
                  total > 0 ? ` (${Math.round((part / total) * 100)}%)` : "";

                const isPureConference =
                  Boolean(point.isStakeConference) && conferencia > 0 && membros === 0 && amigos === 0;

                const compositionRows: ChartTooltipRow[] = isPureConference
                  ? [
                      {
                        label: "Conferência da Estaca",
                        value: `${conferencia}${pct(conferencia)}`,
                        color: "var(--color-attention)",
                      },
                    ]
                  : [
                      {
                        label: "Membros",
                        value:
                          point.membros !== null && point.membros !== undefined
                            ? `${membros}${pct(membros)}`
                            : "—",
                        color: "var(--color-primary)",
                      },
                      {
                        label: "Visitantes",
                        value:
                          point.amigos !== null && point.amigos !== undefined
                            ? `${amigos}${pct(amigos)}`
                            : "—",
                        color: "var(--color-visitor)",
                      },
                    ];
                if (!isPureConference && conferencia > 0) {
                  compositionRows.push({
                    label: "Conferência da Estaca",
                    value: `${conferencia}${pct(conferencia)}`,
                    color: "var(--color-attention)",
                  });
                }
                if (hasTransmissao || transmissao > 0) {
                  compositionRows.push({
                    label: "Transmissão",
                    value:
                      point.transmissao !== null && point.transmissao !== undefined
                        ? `${transmissao}${pct(transmissao)}`
                        : "—",
                    color: "var(--color-friend)",
                  });
                }
                compositionRows.push({
                  label: "Total",
                  value: point.current !== null ? total : "—",
                });

                return (
                  <ChartTooltipCard
                    title={
                      point.isStakeConference
                        ? `${formatDate(point.date)} · Conferência da Estaca`
                        : `${formatDate(point.date)} · Composição`
                    }
                    rows={compositionRows}
                    footer={point.partial ? "Inclui registro parcial" : undefined}
                  />
                );
              }

              const isConf = Boolean(point.isStakeConference);
              const tooltipRows: ChartTooltipRow[] = [
                {
                  label: currentName ?? "Período selecionado",
                  value: point.current !== null ? point.current : "—",
                  color: isConf ? "var(--color-attention)" : "var(--color-primary)",
                },
              ];
              if (compare && point.previous !== null && point.previousDate) {
                tooltipRows.push({
                  label: `${previousName ?? "Anterior"} (${formatDate(point.previousDate)})`,
                  value: point.previous,
                  color: "var(--color-on-surface-variant)",
                  dashed: true,
                });
              }
              if (showMovingAverage && point.movingAverage !== null) {
                tooltipRows.push({
                  label: "Média móvel (4 dom.)",
                  value: point.movingAverage,
                  color: "var(--color-outline)",
                  dashed: true,
                });
              }

              return (
                <ChartTooltipCard
                  title={
                    isConf
                      ? `${formatDate(point.date)} · Conferência da Estaca`
                      : `${formatDate(point.date)} · ${indicatorLabel}`
                  }
                  rows={tooltipRows}
                  footer={
                    isConf
                      ? point.partial
                        ? "Conferência da Estaca · Registro parcial (aguardando demais unidades)"
                        : "Contagem integrada da Conferência da Estaca"
                      : point.partial
                        ? "Registro parcial (pode subir com novos lançamentos)"
                        : undefined
                  }
                />
              );
            }}
          />

          {gapRows.map((row) => (
            <ReferenceLine
              key={`gap-${row.date}`}
              x={row.date}
              stroke="var(--color-outline-variant)"
              strokeDasharray="2 4"
              strokeOpacity={0.65}
            />
          ))}

          {mode === "trend" && showIqrBand && iqrBand && (
            <>
              <ReferenceArea
                y1={iqrBand.first}
                y2={iqrBand.third}
                fill="var(--color-primary-container)"
                fillOpacity={0.45}
                strokeOpacity={0}
              />
              <ReferenceLine
                y={iqrBand.median}
                stroke="var(--color-primary)"
                strokeDasharray="3 3"
                strokeOpacity={0.65}
              />
            </>
          )}

          {mode === "trend" &&
            !showIqrBand &&
            averageReference !== null &&
            Number.isFinite(averageReference) &&
            averageReference > 0 && (
              <ReferenceLine
                y={averageReference}
                stroke="var(--color-outline)"
                strokeDasharray="4 4"
                strokeOpacity={0.75}
                label={{
                  value: `Média ${decimalFmt.format(averageReference)}`,
                  position: "insideTopRight",
                  fill: "var(--color-on-surface-variant)",
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
            )}

          {mode === "composition" ? (
            <>
              <Bar
                dataKey="membros"
                name="Membros"
                stackId="comp"
                fill="var(--color-membros)"
                maxBarSize={38}
                shape={renderStackedBarShape("membros")}
                isAnimationActive={!prefersReducedMotion}
              />
              <Bar
                dataKey="amigos"
                name="Visitantes"
                stackId="comp"
                fill="var(--color-amigos)"
                maxBarSize={38}
                shape={renderStackedBarShape("amigos")}
                isAnimationActive={!prefersReducedMotion}
              />
              {hasTransmissao && (
                <Bar
                  dataKey="transmissao"
                  name="Transmissão"
                  stackId="comp"
                  fill="var(--color-transmissao)"
                  maxBarSize={38}
                  shape={renderStackedBarShape("transmissao")}
                  isAnimationActive={!prefersReducedMotion}
                />
              )}
              {hasConferencia && (
                <Bar
                  dataKey="conferencia"
                  name="Conferência da Estaca"
                  stackId="comp"
                  fill="var(--color-conferencia)"
                  maxBarSize={38}
                  shape={renderStackedBarShape("conferencia")}
                  isAnimationActive={!prefersReducedMotion}
                />
              )}
            </>
          ) : (
            <>
              {compare && (
                <Line
                  dataKey="previous"
                  name={previousName ?? "Período anterior"}
                  type="monotone"
                  stroke="var(--color-previous)"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                  isAnimationActive={false}
                  connectNulls={false}
                  dot={
                    rows.length > 14
                      ? false
                      : ({ cx, cy, payload }: { cx?: number; cy?: number; payload?: AttendanceChartPoint }) => {
                          if (
                            !payload ||
                            payload.previous === null ||
                            payload.previous === undefined ||
                            typeof cx !== "number" ||
                            typeof cy !== "number" ||
                            !Number.isFinite(cx) ||
                            !Number.isFinite(cy)
                          ) {
                            return <g key={payload?.date ? `prev-${payload.date}` : `prev-empty-${cx ?? 0}`} />;
                          }
                          return (
                            <circle
                              key={`prev-${payload.date}`}
                              cx={cx}
                              cy={cy}
                              r={3}
                              fill="var(--color-on-surface-variant)"
                              stroke="var(--color-surface)"
                              strokeWidth={1.5}
                            />
                          );
                        }
                  }
                />
              )}
              {showMovingAverage && (
                <Line
                  dataKey="movingAverage"
                  name="Média móvel"
                  type="monotone"
                  stroke="var(--color-movingAverage)"
                  strokeDasharray="2 4"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls={false}
                />
              )}
              <Area
                dataKey="current"
                name={currentName ?? "Período selecionado"}
                type="monotone"
                stroke="var(--color-current)"
                strokeWidth={2.5}
                fill={compare ? "none" : `url(#${gradientId})`}
                baseValue={yScale ? yScale.domain[0] : 0}
                isAnimationActive={!prefersReducedMotion}
                animationDuration={350}
                connectNulls={false}
                dot={({ cx, cy, payload }: { cx?: number; cy?: number; payload?: AttendanceChartPoint }) => {
                  if (
                    !payload ||
                    payload.current === null ||
                    payload.current === undefined ||
                    typeof cx !== "number" ||
                    typeof cy !== "number" ||
                    !Number.isFinite(cx) ||
                    !Number.isFinite(cy)
                  ) {
                    return <g key={payload?.date ?? `empty-${cx ?? 0}`} />;
                  }

                  const isSelected = Boolean(selectedDate && payload.date === selectedDate);
                  const isConf = Boolean(payload.isStakeConference);
                  const dotColor = isConf ? "var(--color-attention)" : "var(--color-primary)";

                  if (isSelected) {
                    return (
                      <g key={payload.date}>
                        <circle cx={cx} cy={cy} r={8.5} fill={dotColor} fillOpacity={0.2} />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isConf ? 5.5 : 5}
                          fill={dotColor}
                          stroke="var(--color-surface)"
                          strokeWidth={2}
                        />
                      </g>
                    );
                  }

                  if (isConf) {
                    return (
                      <g key={payload.date}>
                        {payload.partial && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={7.5}
                            fill="none"
                            stroke="var(--color-attention)"
                            strokeWidth={1.5}
                            strokeDasharray="2 2"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={5}
                          fill="var(--color-attention)"
                          stroke="var(--color-surface)"
                          strokeWidth={2}
                        />
                      </g>
                    );
                  }

                  if (payload.partial) {
                    return (
                      <circle
                        key={payload.date}
                        cx={cx}
                        cy={cy}
                        r={4.5}
                        fill="var(--color-surface)"
                        stroke="var(--color-primary)"
                        strokeWidth={2}
                      />
                    );
                  }

                  return (
                    <circle
                      key={payload.date}
                      cx={cx}
                      cy={cy}
                      r={3.5}
                      fill="var(--color-primary)"
                      stroke="var(--color-surface)"
                      strokeWidth={2}
                    />
                  );
                }}
                activeDot={({ cx, cy, payload }: { cx?: number; cy?: number; payload?: AttendanceChartPoint }) => {
                  if (
                    typeof cx !== "number" ||
                    typeof cy !== "number" ||
                    !Number.isFinite(cx) ||
                    !Number.isFinite(cy)
                  ) {
                    return <g />;
                  }
                  return (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={6}
                      stroke="var(--color-surface)"
                      strokeWidth={2}
                      fill={payload?.isStakeConference ? "var(--color-attention)" : "var(--color-primary)"}
                    />
                  );
                }}
              />
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}
