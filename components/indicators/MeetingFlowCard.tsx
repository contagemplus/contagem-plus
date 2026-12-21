"use client";

import React from "react";
import { MaterialSymbol, StatusChip } from "@/components/design-system";
import { CategoryBar, Sparkline } from "@/components/design-system/charts";
import type { AttendanceSession } from "@/lib/types";

export interface FlowPairItem {
  sessionA: AttendanceSession;
  sessionB: AttendanceSession;
  both: string[];
  onlyA: string[];
  onlyB: string[];
  continuityRate?: number;
}

interface MeetingFlowCardProps {
  pairs: FlowPairItem[];
  currentPairIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  onSelectGroup: (title: string, memberIds: string[]) => void;
}

const formatShortDate = (dateStr: string) => {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  return parts.length >= 3 ? `${parts[2]}/${parts[1]}` : dateStr;
};

export function MeetingFlowCard({
  pairs,
  currentPairIndex,
  onChangeIndex,
  onSelectGroup,
}: MeetingFlowCardProps) {
  if (pairs.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, currentPairIndex), pairs.length - 1);
  const activePair = pairs[safeIndex];
  if (!activePair) return null;

  const totalA = activePair.both.length + activePair.onlyA.length;
  const continuityRate =
    activePair.continuityRate ??
    (totalA > 0 ? Math.round((activePair.both.length / totalA) * 100) : 0);

  const continuitySeries = pairs.map((p) => {
    const base = p.both.length + p.onlyA.length;
    return p.continuityRate ?? (base > 0 ? Math.round((p.both.length / base) * 100) : 0);
  });

  const dateA = formatShortDate(activePair.sessionA.sessionDate);
  const dateB = formatShortDate(activePair.sessionB.sessionDate);

  return (
    <section className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl flex flex-col justify-between space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-on-surface">Fluxo entre reuniões</h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Permanência e rotatividade entre domingos consecutivos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {continuitySeries.length >= 2 && (
            <Sparkline values={continuitySeries} width={56} height={22} domain={[0, 100]} />
          )}
          <StatusChip
            size="sm"
            icon="repeat"
            label={`${continuityRate}% permaneceram`}
            variant={continuityRate >= 70 ? "success" : continuityRate >= 50 ? "info" : "warning"}
          />
        </div>
      </div>

      <div className="flex justify-center">
        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeIndex(Math.max(0, safeIndex - 1))}
            disabled={safeIndex === 0}
            className="w-11 h-11 rounded-full bg-surface-container border border-surface-container hover:bg-surface-container-high transition-colors text-on-surface flex items-center justify-center disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:cursor-not-allowed"
            aria-label="Par de reuniões anterior"
          >
            <MaterialSymbol name="arrow_back" size={18} />
          </button>

          <div className="flex items-center justify-center bg-surface-container-low border border-surface-container rounded-full px-4 min-h-11">
            <span className="font-semibold text-xs sm:text-sm text-on-surface whitespace-nowrap tabular-nums">
              {dateA} → {dateB}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onChangeIndex(Math.min(pairs.length - 1, safeIndex + 1))}
            disabled={safeIndex === pairs.length - 1}
            className="w-11 h-11 rounded-full bg-surface-container border border-surface-container hover:bg-surface-container-high transition-colors text-on-surface flex items-center justify-center disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:cursor-not-allowed"
            aria-label="Próximo par de reuniões"
          >
            <MaterialSymbol name="arrow_forward" size={18} />
          </button>
        </div>
      </div>

      <CategoryBar
        showLegend={false}
        segments={[
          {
            key: "both",
            label: "Nas duas",
            value: activePair.both.length,
            colorClass: "bg-success",
          },
          {
            key: "onlyA",
            label: `Só em ${dateA}`,
            value: activePair.onlyA.length,
            colorClass: "bg-warning",
          },
          {
            key: "onlyB",
            label: `Só em ${dateB}`,
            value: activePair.onlyB.length,
            colorClass: "bg-primary",
          },
        ]}
      />

      <div className="space-y-2">
        <button
          type="button"
          onClick={() =>
            onSelectGroup(`Participantes nas duas reuniões (${dateA} e ${dateB})`, activePair.both)
          }
          className="w-full min-h-[44px] p-3 rounded-xl border border-surface-container bg-surface-container-low/30 hover:bg-surface-container-low text-left flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer border-t-2 border-t-success"
        >
          <div>
            <span className="text-xs font-medium text-on-surface-variant block">
              Participantes nas duas reuniões
            </span>
            <span className="text-xl font-bold text-on-surface tabular-nums">
              {activePair.both.length}{" "}
              <span className="text-xs font-normal text-on-surface-variant">
                {activePair.both.length === 1 ? "pessoa" : "pessoas"}
              </span>
            </span>
          </div>
          <MaterialSymbol name="chevron_right" size={20} className="text-on-surface-variant shrink-0" />
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onSelectGroup(`Apenas em ${dateA}`, activePair.onlyA)}
            className="min-h-[44px] p-3 rounded-xl border border-surface-container bg-surface-container-low/30 hover:bg-surface-container-low text-left flex items-center justify-between gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer border-t-2 border-t-warning"
          >
            <div className="min-w-0">
              <span className="text-xs font-medium text-on-surface-variant block truncate">
                Apenas em {dateA}
              </span>
              <span className="text-lg font-bold text-on-surface tabular-nums">
                {activePair.onlyA.length}
              </span>
            </div>
            <MaterialSymbol name="chevron_right" size={18} className="text-on-surface-variant shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onSelectGroup(`Apenas em ${dateB}`, activePair.onlyB)}
            className="min-h-[44px] p-3 rounded-xl border border-surface-container bg-surface-container-low/30 hover:bg-surface-container-low text-left flex items-center justify-between gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer border-t-2 border-t-primary"
          >
            <div className="min-w-0">
              <span className="text-xs font-medium text-on-surface-variant block truncate">
                Apenas em {dateB}
              </span>
              <span className="text-lg font-bold text-on-surface tabular-nums">
                {activePair.onlyB.length}
              </span>
            </div>
            <MaterialSymbol name="chevron_right" size={18} className="text-on-surface-variant shrink-0" />
          </button>
        </div>
      </div>
    </section>
  );
}
