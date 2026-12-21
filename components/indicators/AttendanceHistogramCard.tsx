"use client";

import dynamic from "next/dynamic";
import React, { useState } from "react";
import { IconButton, MaterialSymbol, SkeletonPulse } from "@/components/design-system";
import type { HistogramBucket } from "./AttendanceHistogramChart";

const AttendanceHistogramChart = dynamic(() => import("./AttendanceHistogramChart"), {
  ssr: false,
  loading: () => (
    <div role="status" aria-label="Carregando histograma" className="h-48 sm:h-56 w-full">
      <SkeletonPulse className="h-full w-full rounded-lg bg-surface-container-low" />
    </div>
  ),
});

interface AttendanceHistogramCardProps {
  activeBuckets: HistogramBucket[];
  zeroPresenceCount: number;
  memberIdsByCount?: Record<number, string[]>;
  onSelectBucket?: (count: number, memberIds: string[]) => void;
  onOpenInfo: () => void;
  subtitle?: string;
}

export function AttendanceHistogramCard({
  activeBuckets,
  zeroPresenceCount,
  memberIdsByCount,
  onSelectBucket,
  onOpenInfo,
  subtitle = "Quantidade de reuniões frequentadas por membro elegível",
}: AttendanceHistogramCardProps) {
  const [selectedCount, setSelectedCount] = useState<number | null>(null);

  const canSelect = Boolean(onSelectBucket && memberIdsByCount);
  const totalActiveMembers = activeBuckets.reduce((acc, b) => acc + b.members, 0);

  const handleSelect = (count: number) => {
    setSelectedCount(count);
    if (onSelectBucket && memberIdsByCount) {
      onSelectBucket(count, memberIdsByCount[count] || []);
    }
  };

  return (
    <section className="bg-surface border border-surface-container shadow-sm p-4 sm:p-5 rounded-xl space-y-3">
      <div className="flex justify-between items-start gap-2">
        <div>
          <h2 className="text-base font-bold text-on-surface">Distribuição de presença</h2>
          <p className="text-xs text-on-surface-variant mt-0.5">{subtitle}</p>
        </div>
        <IconButton
          icon="info"
          onClick={onOpenInfo}
          aria-label="Mais informações sobre distribuição de presença"
          title="Mais informações"
        />
      </div>

      {activeBuckets.length === 0 ? (
        <div className="py-6 px-4 text-center rounded-xl bg-surface-container-low/40 border border-surface-container">
          <MaterialSymbol name="event_busy" size={28} className="mx-auto text-on-surface-variant/60 mb-1.5" />
          <p className="text-sm font-medium text-on-surface">
            Nenhum registro de presença para o período
          </p>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Os dados aparecerão assim que as frequências forem registradas.
          </p>
        </div>
      ) : (
        <>
          <AttendanceHistogramChart
            buckets={activeBuckets}
            selectedCount={selectedCount}
            onSelectCount={canSelect ? handleSelect : undefined}
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {activeBuckets.map((bucket) => {
              const isSelected = selectedCount === bucket.count;
              if (canSelect) {
                return (
                  <button
                    key={bucket.count}
                    type="button"
                    onClick={() => handleSelect(bucket.count)}
                    className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                      isSelected
                        ? "bg-primary-container text-on-primary-container border-primary/40 font-semibold"
                        : "bg-surface-container-low/40 text-on-surface border-surface-container hover:bg-surface-container-low"
                    }`}
                  >
                    {bucket.count}× · <strong>{bucket.members}</strong>
                  </button>
                );
              }
              return (
                <span
                  key={bucket.count}
                  className="inline-flex items-center px-2.5 py-1 rounded-lg border border-surface-container bg-surface-container-low/40 text-xs text-on-surface tabular-nums"
                >
                  {bucket.count}× · <strong className="ml-1">{bucket.members}</strong>
                </span>
              );
            })}

            {zeroPresenceCount > 0 &&
              (canSelect ? (
                <button
                  type="button"
                  onClick={() => handleSelect(0)}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl border border-neutral-border bg-neutral-container text-on-neutral-container text-xs font-medium tabular-nums hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  0× (sem presença) · <strong>{zeroPresenceCount}</strong>
                </button>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg border border-neutral-border bg-neutral-container text-on-neutral-container text-xs font-medium tabular-nums">
                  0× · <strong className="ml-1">{zeroPresenceCount}</strong>
                </span>
              ))}
          </div>

          <p className="text-xs text-on-surface-variant tabular-nums">
            Total com pelo menos 1 presença no período: <strong className="text-on-surface">{totalActiveMembers}</strong> membros distintos.
            {canSelect && " Toque em uma faixa para listar as pessoas."}
          </p>
        </>
      )}
    </section>
  );
}
