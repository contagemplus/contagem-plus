"use client";

import React from "react";
import { IconButton, MaterialSymbol, MetricCard } from "@/components/design-system";
import { CategoryBar, type CategoryBarSegment } from "@/components/design-system/charts";
import { cn } from "@/lib/utils";
import type { ConstancyBucketKey } from "@/lib/analytics/stake-metrics";

interface ConstancyCardProps {
  title?: string;
  subtitle: string;
  sundaysCount: number;
  counts: Record<ConstancyBucketKey, number>;
  percentages: Record<ConstancyBucketKey, number>;
  membersWithoutBase: number;
  neverAttendedCount?: number;
  onSelectBucket: (bucket: ConstancyBucketKey) => void;
  onOpenInfo: () => void;
}

const BUCKETS: Array<{
  key: ConstancyBucketKey;
  desc: string;
  accentClass: string;
  colorClass: string;
}> = [
  {
    key: "Alta constância",
    desc: "75%+ das reuniões",
    accentClass: "border-t-2 border-t-success",
    colorClass: "bg-success",
  },
  {
    key: "Constância variável",
    desc: "40% a 74% das reuniões",
    accentClass: "border-t-2 border-t-primary",
    colorClass: "bg-primary",
  },
  {
    key: "Baixa constância",
    desc: "1% a 39% das reuniões",
    accentClass: "border-t-2 border-t-warning",
    colorClass: "bg-warning",
  },
  {
    key: "Sem participação recente",
    desc: "0% com histórico prévio",
    accentClass: "border-t-2 border-t-error",
    colorClass: "bg-error",
  },
];

export function ConstancyCard({
  title = "Constância no período",
  subtitle,
  sundaysCount,
  counts,
  percentages,
  membersWithoutBase,
  neverAttendedCount = 0,
  onSelectBucket,
  onOpenInfo,
}: ConstancyCardProps) {
  const segments: CategoryBarSegment[] = BUCKETS.map((b) => ({
    key: b.key,
    label: b.key,
    value: counts[b.key],
    colorClass: b.colorClass,
  }));

  return (
    <section className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl space-y-3">
      <div className="flex justify-between items-start gap-2">
        <div>
          <h2 className="text-base font-bold text-on-surface">{title}</h2>
          <p className="text-xs text-on-surface-variant mt-0.5">{subtitle}</p>
        </div>
        <IconButton
          icon="info"
          onClick={onOpenInfo}
          aria-label="Mais informações sobre constância"
          title="Mais informações sobre constância"
        />
      </div>

      {sundaysCount > 0 && sundaysCount < 4 && (
        <div className="rounded-lg bg-info-container/60 border border-info-border/70 px-3 py-2 text-xs text-on-info-container flex items-center gap-2">
          <MaterialSymbol name="info" size={16} className="shrink-0" />
          <span>
            Base curta ({sundaysCount} {sundaysCount === 1 ? "reunião" : "reuniões"}): a
            classificação estabiliza a partir de 4 domingos.
          </span>
        </div>
      )}

      <CategoryBar
        segments={segments}
        showLegend={false}
        ariaLabel="Proporção de membros por faixa de constância"
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {BUCKETS.map((item) => {
          const count = counts[item.key];
          const pct = percentages[item.key];
          return (
            <MetricCard
              key={item.key}
              label={item.key}
              isClickable={true}
              value={
                <span className="tabular-nums">
                  {count}{" "}
                  <span className="text-sm font-semibold text-on-surface-variant">({pct}%)</span>
                </span>
              }
              description={item.desc}
              onClick={() => onSelectBucket(item.key)}
              className={cn(
                "cursor-pointer hover:bg-surface-container-low transition-colors h-full min-h-[44px]",
                item.accentClass
              )}
            />
          );
        })}
      </div>

      {(membersWithoutBase > 0 || neverAttendedCount > 0) && (
        <p className="text-xs text-on-surface-variant text-center pt-2 border-t border-outline-variant/30 tabular-nums">
          {membersWithoutBase > 0 && (
            <span>
              {membersWithoutBase}{" "}
              {membersWithoutBase === 1 ? "membro" : "membros"} sem base elegível neste período
            </span>
          )}
          {membersWithoutBase > 0 && neverAttendedCount > 0 && " · "}
          {neverAttendedCount > 0 && (
            <span>
              {neverAttendedCount}{" "}
              {neverAttendedCount === 1
                ? "membro sem histórico de presença na base"
                : "membros sem histórico de presença na base"}
            </span>
          )}
        </p>
      )}
    </section>
  );
}
