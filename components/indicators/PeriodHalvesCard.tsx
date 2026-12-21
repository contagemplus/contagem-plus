"use client";

import React from "react";
import { MaterialSymbol, StatusChip } from "@/components/design-system";
import { CategoryBar, type CategoryBarSegment } from "@/components/design-system/charts";

export type PeriodHalfBucket = "both" | "onlyFirst" | "onlySecond";

interface PeriodHalvesCardProps {
  both: number;
  onlyFirst: number;
  onlySecond: number;
  firstDates: string[];
  secondDates: string[];
  continuityPercent: number | null;
  onSelectBucket?: (bucket: PeriodHalfBucket) => void;
  clickable?: boolean;
}

const shortDate = (date: string) => {
  if (!date) return "";
  const parts = date.split("-");
  return parts.length >= 3 ? `${parts[2]}/${parts[1]}` : date;
};

export function PeriodHalvesCard({
  both,
  onlyFirst,
  onlySecond,
  firstDates,
  secondDates,
  continuityPercent,
  onSelectBucket,
  clickable = false,
}: PeriodHalvesCardProps) {
  const total = both + onlyFirst + onlySecond;
  if (total === 0 || firstDates.length === 0 || secondDates.length === 0) return null;

  const segments: CategoryBarSegment[] = [
    { key: "both", label: "Em ambas", value: both, colorClass: "bg-success" },
    { key: "onlySecond", label: "Só na 2ª", value: onlySecond, colorClass: "bg-primary" },
    { key: "onlyFirst", label: "Só na 1ª", value: onlyFirst, colorClass: "bg-warning" },
  ];

  const items: Array<{
    key: PeriodHalfBucket;
    label: string;
    value: number;
    desc: string;
    borderClass: string;
  }> = [
    {
      key: "both",
      label: "Em ambas as metades",
      value: both,
      desc: "Permaneceram frequentes",
      borderClass: "border-t-2 border-t-success",
    },
    {
      key: "onlyFirst",
      label: "Só na 1ª metade",
      value: onlyFirst,
      desc: "Ausentes na 2ª metade",
      borderClass: "border-t-2 border-t-warning",
    },
    {
      key: "onlySecond",
      label: "Só na 2ª metade",
      value: onlySecond,
      desc: "Retornos ou novos",
      borderClass: "border-t-2 border-t-primary",
    },
  ];

  return (
    <section className="space-y-3 rounded-xl border border-surface-container bg-surface p-4 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-on-surface">
            Participação nas duas metades do período
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
            1ª metade ({shortDate(firstDates[0])} a {shortDate(firstDates[firstDates.length - 1])}) ·
            2ª metade ({shortDate(secondDates[0])} a {shortDate(secondDates[secondDates.length - 1])})
          </p>
        </div>
        {continuityPercent !== null && (
          <StatusChip
            size="sm"
            icon="sync_alt"
            label={`${continuityPercent}% continuidade`}
            variant={continuityPercent >= 75 ? "success" : continuityPercent >= 50 ? "info" : "warning"}
          />
        )}
      </div>

      <CategoryBar segments={segments} showLegend={false} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {items.map((item) => {
          const body = (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface-variant">{item.label}</p>
                <p className="text-xl font-bold text-on-surface tabular-nums mt-0.5">{item.value}</p>
                <p className="text-xs text-on-surface-variant mt-0.5">{item.desc}</p>
              </div>
              {clickable && onSelectBucket && (
                <MaterialSymbol
                  name="chevron_right"
                  size={20}
                  className="text-on-surface-variant shrink-0"
                />
              )}
            </div>
          );

          if (clickable && onSelectBucket) {
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectBucket(item.key)}
                className={`min-h-[44px] w-full text-left p-3 rounded-xl border border-surface-container bg-surface-container-low/30 hover:bg-surface-container-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${item.borderClass}`}
              >
                {body}
              </button>
            );
          }

          return (
            <div
              key={item.key}
              className={`p-3 rounded-xl border border-surface-container bg-surface-container-low/30 ${item.borderClass}`}
            >
              {body}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-on-surface-variant">
        Membros distintos com presença nominal nos domingos com registros completos.
      </p>
    </section>
  );
}
