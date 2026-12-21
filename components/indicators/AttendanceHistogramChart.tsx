"use client";

import React, { useMemo } from "react";
import { useReducedMotion } from "motion/react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltipCard, type ChartConfig } from "@/components/design-system/charts";

export interface HistogramBucket {
  count: number;
  members: number;
}

interface AttendanceHistogramChartProps {
  buckets: HistogramBucket[];
  selectedCount: number | null;
  onSelectCount?: (count: number) => void;
}

export default function AttendanceHistogramChart({
  buckets,
  selectedCount,
  onSelectCount,
}: AttendanceHistogramChartProps) {
  const prefersReducedMotion = useReducedMotion();

  const chartConfig: ChartConfig = useMemo(
    () => ({
      members: {
        label: "Membros",
        color: "var(--color-primary)",
      },
    }),
    []
  );

  const summaryText = useMemo(() => {
    if (buckets.length === 0) return "Sem participantes no período.";
    return buckets
      .map((b) => `${b.count} ${b.count === 1 ? "reunião" : "reuniões"}: ${b.members}`)
      .join("; ");
  }, [buckets]);

  return (
    <ChartContainer
      config={chartConfig}
      ariaLabel="Histograma de distribuição de presença"
      summaryText={summaryText}
      heightClassName="h-48 sm:h-56"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={buckets}
          margin={{ left: 0, right: 8, top: 8, bottom: 4 }}
        >
          <CartesianGrid vertical={false} stroke="var(--color-outline-variant)" strokeOpacity={0.55} />
          <XAxis
            dataKey="count"
            tickFormatter={(v) => `${v}×`}
            tick={{ fontSize: 12, fill: "var(--color-on-surface-variant)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            domain={[0, "auto"]}
            tick={{ fontSize: 12, fill: "var(--color-on-surface-variant)" }}
            axisLine={false}
            tickLine={false}
            width={40}
          />
          <Tooltip
            cursor={{ fill: "var(--color-surface-container-low)", opacity: 0.6 }}
            content={({ active, payload }) => {
              const item = payload?.[0]?.payload as HistogramBucket | undefined;
              if (!active || !item) return null;
              return (
                <ChartTooltipCard
                  title={`${item.count} ${item.count === 1 ? "reunião frequentada" : "reuniões frequentadas"}`}
                  rows={[
                    {
                      label: "Membros",
                      value: item.members,
                      color: "var(--color-primary)",
                    },
                  ]}
                  footer={onSelectCount ? "Toque na barra para ver a lista" : undefined}
                />
              );
            }}
          />
          <Bar
            dataKey="members"
            radius={[6, 6, 0, 0]}
            isAnimationActive={!prefersReducedMotion}
            className={onSelectCount ? "cursor-pointer" : undefined}
            onClick={(data) => {
              const count = (data as unknown as HistogramBucket | undefined)?.count;
              if (typeof count === "number" && onSelectCount) {
                onSelectCount(count);
              }
            }}
          >
            {buckets.map((entry) => {
              const isSelected = selectedCount === entry.count;
              return (
                <Cell
                  key={`hist-${entry.count}`}
                  fill={isSelected ? "var(--color-primary-deep)" : "var(--color-primary)"}
                  fillOpacity={selectedCount !== null && !isSelected ? 0.55 : 1}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}
