"use client";

import React from "react";
import {
  ResponsiveContainer,
  LineChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Line,
  ReferenceLine,
} from "recharts";
import { cn } from "@/lib/utils";

export type ChartSeries = "Total" | "Membros" | "Visitantes" | "Transmissão";

export interface AttendanceChartPoint {
  dateStr: string;
  fullDate: string;
  Total: number;
  Membros: number;
  Visitantes: number;
  Transmissão: number;
  diffTotal: number;
  prevTotal: number;
  diffMembros: number;
  prevMembros: number;
  diffVisitantes: number;
  prevVisitantes: number;
  diffTransmissao: number;
  prevTransmissao: number;
  [key: string]: any;
}

interface AttendanceTrendChartProps {
  chartData: AttendanceChartPoint[];
  activeSeries: ChartSeries;
  statsCount: number;
  formatFullDate: (dateStr: string) => string;
}

export default function AttendanceTrendChart({
  chartData,
  activeSeries,
  statsCount,
  formatFullDate,
}: AttendanceTrendChartProps) {
  const seriesValues = chartData.map((d) => Number(d[activeSeries]) || 0);
  const averageVal =
    seriesValues.length > 0
      ? Math.round(seriesValues.reduce((a, b) => a + b, 0) / seriesValues.length)
      : 0;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={chartData} style={{ outline: "none" }}>
        <CartesianGrid
          strokeDasharray="3 3"
          vertical={false}
          stroke="rgba(203, 213, 225, 0.4)"
        />
        <XAxis
          dataKey="dateStr"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#64748b", fontSize: 12 }}
          dy={10}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#64748b", fontSize: 12 }}
          width={30}
        />
        <Tooltip
          contentStyle={{
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            boxShadow: "0 4px 20px rgba(0,0,0,0.08)",
          }}
          content={({ active, payload }) => {
            if (active && payload && payload.length) {
              const point = payload[0].payload as AttendanceChartPoint;
              const val = point[activeSeries];

              let diffKey = "diffTotal";
              let prevKey = "prevTotal";
              if (activeSeries === "Membros") {
                diffKey = "diffMembros";
                prevKey = "prevMembros";
              }
              if (activeSeries === "Visitantes") {
                diffKey = "diffVisitantes";
                prevKey = "prevVisitantes";
              }
              if (activeSeries === "Transmissão") {
                diffKey = "diffTransmissao";
                prevKey = "prevTransmissao";
              }

              const diff = point[diffKey] ?? 0;
              const prev = point[prevKey] ?? 0;
              const percent =
                prev > 0 ? Math.round((diff / prev) * 100) : 0;

              const labelStr =
                activeSeries === "Visitantes"
                  ? val === 1
                    ? "visitante"
                    : "visitantes"
                  : activeSeries === "Membros"
                    ? val === 1
                      ? "membro"
                      : "membros"
                    : activeSeries === "Transmissão"
                      ? val === 1
                        ? "aparelho conectado"
                        : "aparelhos conectados"
                      : val === 1
                        ? "participante"
                        : "participantes";

              return (
                <div className="bg-surface p-3 rounded-xl border border-surface-container shadow-lg min-w-[160px]">
                  <p className="text-sm font-semibold text-on-surface mb-2">
                    {formatFullDate(point.fullDate)}
                  </p>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[15px] font-bold text-on-surface">
                      {val} {labelStr}
                    </span>
                    {chartData[0] && point.fullDate !== chartData[0].fullDate && (
                      <span
                        className={cn(
                          "text-xs font-medium mt-1",
                          diff > 0
                            ? "text-success"
                            : diff < 0
                              ? "text-error"
                              : "text-on-surface-variant",
                        )}
                      >
                        {diff > 0 ? "+" : ""}
                        {diff}{" "}
                        {activeSeries === "Transmissão"
                          ? Math.abs(diff) === 1
                            ? "aparelho"
                            : "aparelhos"
                          : activeSeries === "Membros"
                            ? Math.abs(diff) === 1
                              ? "membro"
                              : "membros"
                            : activeSeries === "Visitantes"
                              ? Math.abs(diff) === 1
                                ? "visitante"
                                : "visitantes"
                              : Math.abs(diff) === 1
                                ? "participante"
                                : "participantes"}
                        <br />
                        <span className="opacity-80">
                          ({diff > 0 ? "+" : ""}
                          {percent}% comparado ao anterior)
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              );
            }
            return null;
          }}
        />
        {averageVal > 0 && statsCount > 1 && (
          <ReferenceLine
            y={averageVal}
            stroke="#94a3b8"
            strokeDasharray="4 4"
            strokeWidth={1.5}
            label={{
              value: `Média: ${averageVal}`,
              position: "insideTopRight",
              fill: "#64748b",
              fontSize: 11,
              fontWeight: 600,
            }}
          />
        )}
        <Line
          type="monotone"
          dataKey={activeSeries}
          stroke="#00677f"
          strokeWidth={2.5}
          dot={
            statsCount === 1
              ? {
                  r: 6,
                  fill: "#00677f",
                  strokeWidth: 2,
                  stroke: "#fff",
                }
              : {
                  r: 4.5,
                  strokeWidth: 2,
                  fill: "#fff",
                  stroke: "#00677f",
                }
          }
          activeDot={{
            r: 6.5,
            fill: "#00677f",
            stroke: "#fff",
            strokeWidth: 2.5,
          }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
