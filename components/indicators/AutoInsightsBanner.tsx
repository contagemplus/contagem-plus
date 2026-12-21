"use client";

import React from "react";
import { MaterialSymbol, StatusChip, type StatusChipVariant } from "@/components/design-system";
import type { AnalyticalInsight, InsightActionTarget } from "@/lib/analytics/insights-engine";
import { ScopeBadge } from "./ScopeBadge";

interface AutoInsightsBannerProps {
  insights: AnalyticalInsight[];
  onAction?: (target: InsightActionTarget) => void;
  scopeLabel?: string;
}

const intentStyles: Record<
  AnalyticalInsight["intent"],
  {
    borderTop: string;
    iconBg: string;
    iconColor: string;
    chipVariant: StatusChipVariant;
  }
> = {
  info: {
    borderTop: "border-t-primary",
    iconBg: "bg-info-container border border-info-border/70",
    iconColor: "text-on-info-container",
    chipVariant: "info",
  },
  success: {
    borderTop: "border-t-success",
    iconBg: "bg-success-container border border-success-border/70",
    iconColor: "text-on-success-container",
    chipVariant: "success",
  },
  warning: {
    borderTop: "border-t-warning",
    iconBg: "bg-warning-container border border-warning-border/80",
    iconColor: "text-on-warning-container",
    chipVariant: "warning",
  },
  error: {
    borderTop: "border-t-error",
    iconBg: "bg-error-container border border-error-border/70",
    iconColor: "text-on-error-container",
    chipVariant: "error",
  },
};

export function AutoInsightsBanner({
  insights,
  onAction,
  scopeLabel = "Período selecionado",
}: AutoInsightsBannerProps) {
  if (insights.length === 0) return null;

  const gridCols =
    insights.length === 1
      ? "grid-cols-1"
      : insights.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : "grid-cols-1 md:grid-cols-3";

  return (
    <section aria-label="Destaques automáticos do período" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-on-surface">Destaques do período</h2>
        <ScopeBadge label={scopeLabel} />
      </div>

      <div className={`grid ${gridCols} gap-3`}>
        {insights.map((item) => {
          const style = intentStyles[item.intent];
          return (
            <article
              key={item.id}
              className={`bg-surface rounded-xl border border-surface-container border-t-2 ${style.borderTop} p-4 shadow-card flex flex-col justify-between gap-3 h-full`}
            >
              <div className="space-y-2.5 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${style.iconBg}`}
                    aria-hidden="true"
                  >
                    <MaterialSymbol name={item.icon} size={20} className={style.iconColor} />
                  </div>
                  {item.categoryLabel && (
                    <StatusChip
                      size="sm"
                      variant={style.chipVariant}
                      label={item.categoryLabel}
                    />
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-bold text-on-surface leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-on-surface-variant leading-relaxed mt-1">
                    {item.description}
                  </p>
                </div>
              </div>

              {item.action && item.actionLabel && onAction && (
                <div className="pt-1 border-t border-outline-variant/30">
                  <button
                    type="button"
                    onClick={() => onAction(item.action!)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 -ml-2.5 text-xs sm:text-sm font-semibold text-primary hover:bg-primary-container/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {item.actionLabel}
                    <MaterialSymbol name="arrow_forward" size={16} />
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
