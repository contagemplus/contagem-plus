"use client";

import React from "react";
import { MaterialSymbol } from "@/components/design-system";
import { ScopeBadge } from "./ScopeBadge";

export type AttentionCategoryKey = "contact_recent" | "drop" | "returned";

interface FollowUpNowCardProps {
  subtitle: string;
  absentCount: number;
  dropCount: number;
  returnedCount: number;
  aaronicAwaitingCount?: number;
  onSelectCategory: (category: AttentionCategoryKey) => void;
  onSelectAaronic?: () => void;
}

export function FollowUpNowCard({
  subtitle,
  absentCount,
  dropCount,
  returnedCount,
  aaronicAwaitingCount = 0,
  onSelectCategory,
  onSelectAaronic,
}: FollowUpNowCardProps) {
  const showAaronic = aaronicAwaitingCount > 0 && Boolean(onSelectAaronic);
  const hasAny = absentCount > 0 || dropCount > 0 || returnedCount > 0 || showAaronic;
  if (!hasAny) return null;

  const items: Array<{
    key: string;
    title: string;
    count: number;
    rule: string;
    icon: string;
    borderAccent: string;
    iconBg: string;
    iconColor: string;
    onClick: () => void;
  }> = [
    {
      key: "contact_recent",
      title: "Sem presença recente",
      count: absentCount,
      rule: "4+ domingos seguidos",
      icon: "person_off",
      borderAccent: "border-l-error",
      iconBg: "bg-error-container border border-error-border/70",
      iconColor: "text-on-error-container",
      onClick: () => onSelectCategory("contact_recent"),
    },
    {
      key: "drop",
      title: "Queda recente de presença",
      count: dropCount,
      rule: "Antes ≥75% → agora ≤50%",
      icon: "trending_down",
      borderAccent: "border-l-warning",
      iconBg: "bg-warning-container border border-warning-border/80",
      iconColor: "text-on-warning-container",
      onClick: () => onSelectCategory("drop"),
    },
    {
      key: "returned",
      title: "Membros que retornaram",
      count: returnedCount,
      rule: "Voltaram após 4+ faltas",
      icon: "waving_hand",
      borderAccent: "border-l-success",
      iconBg: "bg-success-container border border-success-border/70",
      iconColor: "text-on-success-container",
      onClick: () => onSelectCategory("returned"),
    },
  ];

  if (showAaronic && onSelectAaronic) {
    items.push({
      key: "aaronic",
      title: "Aguardando Sacerdócio",
      count: aaronicAwaitingCount,
      rule: "Novos membros · 12 meses",
      icon: "how_to_reg",
      borderAccent: "border-l-info",
      iconBg: "bg-info-container border border-info-border/70",
      iconColor: "text-on-info-container",
      onClick: onSelectAaronic,
    });
  }

  return (
    <section className="bg-surface rounded-xl border border-surface-container p-4 sm:p-5 shadow-card space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-on-surface">Para acompanhar agora</h2>
          <p className="text-xs text-on-surface-variant mt-0.5">{subtitle}</p>
        </div>
        <ScopeBadge label="Situação atual" />
      </div>

      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          showAaronic ? "lg:grid-cols-4" : "lg:grid-cols-3"
        } gap-2.5`}
      >
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            className={`w-full min-h-[44px] rounded-xl border border-surface-container border-l-4 ${item.borderAccent} bg-surface-container-low/35 hover:bg-surface-container-low/80 active:scale-[0.99] transition-all p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${item.iconBg}`}
                aria-hidden="true"
              >
                <MaterialSymbol name={item.icon} size={19} className={item.iconColor} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface leading-snug">
                  {item.title}
                </p>
                <p className="text-2xl font-bold text-on-surface tabular-nums leading-tight mt-0.5">
                  {item.count}{" "}
                  <span className="text-xs font-medium text-on-surface-variant">
                    {item.count === 1 ? "membro" : "membros"}
                  </span>
                </p>
                <p className="text-xs text-on-surface-variant mt-0.5">{item.rule}</p>
              </div>
            </div>
            <MaterialSymbol
              name="chevron_right"
              size={20}
              className="text-on-surface-variant shrink-0"
            />
          </button>
        ))}
      </div>
    </section>
  );
}
