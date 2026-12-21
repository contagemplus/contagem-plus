"use client";

import React, { useDeferredValue, useMemo, useRef, useState } from "react";
import {
  AppBottomSheet,
  FilterChip,
  MaterialSymbol,
  SheetMemberRow,
  StatusChip,
} from "@/components/design-system";
import type { AbsentMember, DropMember, ReturnedMember } from "@/lib/services/retention";
import type { Member } from "@/lib/types";
import { getMemberAttendanceGroup, matchesNormalizedSearch } from "@/lib/utils";
import type { AttentionCategoryKey } from "./FollowUpNowCard";

export interface AttentionUnitSummaryItem {
  unitId: string;
  unitName: string;
  noRecentPresence: number;
  dropRecent: number;
  returnedRecent: number;
}

interface AttentionMembersSheetProps {
  category: AttentionCategoryKey | null;
  onChangeCategory: (category: AttentionCategoryKey) => void;
  onClose: () => void;
  mode: "nominal" | "by_unit";
  absentMembers?: AbsentMember[];
  dropMembers?: DropMember[];
  returnedMembers?: ReturnedMember[];
  unitsSummary?: AttentionUnitSummaryItem[];
  onSelectMember?: (member: Member) => void;
  onSelectUnit?: (unitId: string) => void;
}

const CATEGORY_META: Record<
  AttentionCategoryKey,
  {
    title: string;
    shortLabel: string;
    subtitle: string;
  }
> = {
  contact_recent: {
    title: "Sem presença recente",
    shortLabel: "Sem presença",
    subtitle: "4 ou mais reuniões elegíveis consecutivas sem presença · Situação atual",
  },
  drop: {
    title: "Queda recente de presença",
    shortLabel: "Queda",
    subtitle: "Frequência anterior ≥75% com faltas em ≥50% das reuniões recentes · Situação atual",
  },
  returned: {
    title: "Membros que retornaram",
    shortLabel: "Retornaram",
    subtitle: "Presença em uma das 3 últimas reuniões após 4+ ausências seguidas · Situação atual",
  },
};

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  const clean = iso.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

export function AttentionMembersSheet({
  category,
  onChangeCategory,
  onClose,
  mode,
  absentMembers = [],
  dropMembers = [],
  returnedMembers = [],
  unitsSummary = [],
  onSelectMember,
  onSelectUnit,
}: AttentionMembersSheetProps) {
  const [search, setSearch] = useState("");
  const [selectedOrg, setSelectedOrg] = useState<string>("all");
  const [isDraggingOrgs, setIsDraggingOrgs] = useState(false);
  const deferredSearch = useDeferredValue(search);
  const orgScrollRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const activeCategory: AttentionCategoryKey = category ?? "contact_recent";
  const meta = CATEGORY_META[activeCategory];

  const handleClose = () => {
    setSearch("");
    setSelectedOrg("all");
    onClose();
  };

  const handleSwitchCategory = (next: AttentionCategoryKey) => {
    setSelectedOrg("all");
    onChangeCategory(next);
  };

  const counts = useMemo(() => {
    if (mode === "by_unit") {
      return {
        contact_recent: unitsSummary.reduce((sum, u) => sum + u.noRecentPresence, 0),
        drop: unitsSummary.reduce((sum, u) => sum + u.dropRecent, 0),
        returned: unitsSummary.reduce((sum, u) => sum + u.returnedRecent, 0),
      };
    }
    return {
      contact_recent: absentMembers.length,
      drop: dropMembers.length,
      returned: returnedMembers.length,
    };
  }, [mode, unitsSummary, absentMembers.length, dropMembers.length, returnedMembers.length]);

  const activeNominalList = useMemo<Member[]>(() => {
    if (activeCategory === "contact_recent") return absentMembers;
    if (activeCategory === "drop") return dropMembers;
    return returnedMembers;
  }, [activeCategory, absentMembers, dropMembers, returnedMembers]);

  const orgOptions = useMemo(() => {
    if (mode !== "nominal") return [];
    const orgSet = new Set<string>();
    for (const m of activeNominalList) {
      const group = getMemberAttendanceGroup(m);
      if (group) orgSet.add(group);
    }
    return [...orgSet].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [mode, activeNominalList]);

  const effectiveOrg = orgOptions.includes(selectedOrg) ? selectedOrg : "all";
  const normalizedQuery = deferredSearch.trim();

  const matchesFilter = (m: Member) => {
    if (effectiveOrg !== "all" && getMemberAttendanceGroup(m) !== effectiveOrg) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      matchesNormalizedSearch(m.fullName, normalizedQuery) ||
      matchesNormalizedSearch(getMemberAttendanceGroup(m), normalizedQuery)
    );
  };

  const filteredAbsent =
    mode === "nominal" && activeCategory === "contact_recent"
      ? absentMembers.filter(matchesFilter)
      : [];
  const filteredDrop =
    mode === "nominal" && activeCategory === "drop" ? dropMembers.filter(matchesFilter) : [];
  const filteredReturned =
    mode === "nominal" && activeCategory === "returned"
      ? returnedMembers.filter(matchesFilter)
      : [];

  const sortedUnits = useMemo(() => {
    if (mode !== "by_unit") return [];
    const getUnitCount = (u: AttentionUnitSummaryItem) =>
      activeCategory === "contact_recent"
        ? u.noRecentPresence
        : activeCategory === "drop"
          ? u.dropRecent
          : u.returnedRecent;

    return [...unitsSummary].sort(
      (a, b) => getUnitCount(b) - getUnitCount(a) || a.unitName.localeCompare(b.unitName, "pt-BR")
    );
  }, [mode, unitsSummary, activeCategory]);

  return (
    <AppBottomSheet
      title={`${meta.title} (${counts[activeCategory]})`}
      subtitle={meta.subtitle}
      isOpen={category !== null}
      onClose={handleClose}
    >
      <div className="sticky -top-4 sm:-top-6 z-10 -mx-4 sm:-mx-6 -mt-4 sm:-mt-6 px-4 sm:px-6 pt-3.5 sm:pt-4 pb-3 mb-2 bg-surface border-b border-outline-variant/40 space-y-2.5">
        <div
          role="group"
          aria-label="Alternar categoria de acompanhamento"
          className="grid grid-cols-3 gap-1 rounded-xl bg-surface-container-low p-1"
        >
          {(["contact_recent", "drop", "returned"] as const).map((key) => {
            const active = activeCategory === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => handleSwitchCategory(key)}
                className={
                  active
                    ? "min-h-11 sm:min-h-9 rounded-lg bg-surface px-1.5 sm:px-2.5 py-1.5 sm:py-0 text-xs font-semibold text-primary shadow-xs transition-colors cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-center leading-tight"
                    : "min-h-11 sm:min-h-9 rounded-lg px-1.5 sm:px-2.5 py-1.5 sm:py-0 text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-center leading-tight"
                }
              >
                <span className="whitespace-nowrap">{CATEGORY_META[key].shortLabel}</span>
                <span
                  className={
                    active
                      ? "rounded-full bg-primary-container px-2 py-0.5 text-xs font-bold text-on-primary-container tabular-nums"
                      : "rounded-full bg-surface-container px-2 py-0.5 text-xs font-semibold text-on-surface-variant tabular-nums"
                  }
                >
                  {counts[key]}
                </span>
              </button>
            );
          })}
        </div>

        {mode === "nominal" && (
          <>
            <div className="relative">
              <MaterialSymbol
                name="search"
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
              />
              <input
                type="search"
                aria-label="Buscar membro"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar membro por nome ou organização..."
                className="block min-h-11 w-full rounded-xl border border-outline-variant bg-surface pl-9 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => setSearch("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
                >
                  <MaterialSymbol name="close" size={16} />
                </button>
              )}
            </div>

            {orgOptions.length >= 2 && (
              <div
                ref={orgScrollRef}
                onMouseDown={(event) => {
                  const el = orgScrollRef.current;
                  if (!el) return;
                  dragStateRef.current = {
                    isDown: true,
                    startX: event.pageX - el.offsetLeft,
                    scrollLeft: el.scrollLeft,
                    moved: false,
                  };
                  setIsDraggingOrgs(true);
                }}
                onMouseMove={(event) => {
                  const state = dragStateRef.current;
                  const el = orgScrollRef.current;
                  if (!state.isDown || !el) return;
                  const x = event.pageX - el.offsetLeft;
                  const delta = x - state.startX;
                  if (Math.abs(delta) > 4) {
                    state.moved = true;
                  }
                  if (state.moved) {
                    event.preventDefault();
                    el.scrollLeft = state.scrollLeft - delta;
                  }
                }}
                onMouseUp={() => {
                  dragStateRef.current.isDown = false;
                  setIsDraggingOrgs(false);
                }}
                onMouseLeave={() => {
                  dragStateRef.current.isDown = false;
                  setIsDraggingOrgs(false);
                }}
                onClickCapture={(event) => {
                  if (dragStateRef.current.moved) {
                    event.preventDefault();
                    event.stopPropagation();
                    dragStateRef.current.moved = false;
                  }
                }}
                className={`no-scrollbar flex items-center gap-1.5 overflow-x-auto touch-pan-x select-none ${
                  isDraggingOrgs ? "cursor-grabbing" : "cursor-grab"
                }`}
              >
                <FilterChip
                  label="Todas"
                  isSelected={effectiveOrg === "all"}
                  onClick={() => setSelectedOrg("all")}
                  className="min-h-11 sm:min-h-9"
                />
                {orgOptions.map((org) => (
                  <FilterChip
                    key={org}
                    label={org}
                    isSelected={effectiveOrg === org}
                    onClick={() => setSelectedOrg(org)}
                    className="min-h-11 sm:min-h-9"
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {mode === "nominal" ? (
        <div className="divide-y divide-surface-container/40">
          {activeCategory === "contact_recent" &&
            (filteredAbsent.length === 0 ? (
              <p className="text-on-surface-variant text-center py-8 text-sm">
                Nenhum membro encontrado nesta seleção.
              </p>
            ) : (
              filteredAbsent.map((m) => {
                const lastDate = formatShortDate(m.lastPresenceDate);
                const firstName = m.fullName.split(" ")[0];
                return (
                  <SheetMemberRow
                    key={m.id}
                    name={m.fullName}
                    subtitle={getMemberAttendanceGroup(m)}
                    badge={
                      !lastDate ? (
                        <StatusChip size="sm" variant="neutral" label="Sem histórico" />
                      ) : undefined
                    }
                    metricText={
                      lastDate
                        ? `${m.consecutiveAbsences} reuniões sem presença · Última em ${lastDate}`
                        : `${m.consecutiveAbsences} reuniões sem presença · Sem presença registrada`
                    }
                    metricColor="text-error"
                    phone={m.phone}
                    whatsappMessage={`Olá, ${firstName}! Sentimos sua falta nas últimas reuniões de domingo. Tudo bem por aí?`}
                    onClick={onSelectMember ? () => onSelectMember(m) : undefined}
                  />
                );
              })
            ))}

          {activeCategory === "drop" &&
            (filteredDrop.length === 0 ? (
              <p className="text-on-surface-variant text-center py-8 text-sm">
                Nenhum membro encontrado nesta seleção.
              </p>
            ) : (
              filteredDrop.map((m) => {
                const firstName = m.fullName.split(" ")[0];
                return (
                  <SheetMemberRow
                    key={m.id}
                    name={m.fullName}
                    subtitle={getMemberAttendanceGroup(m)}
                    metricText={`Antes: ${m.antesPresentes}/${m.antesSize} presentes · Agora: ${m.agoraPresentes}/${m.agoraSize} presentes`}
                    metricColor="text-warning-deep"
                    phone={m.phone}
                    whatsappMessage={`Olá, ${firstName}! Tudo bem? Notamos sua ausência em alguns domingos recentes e queríamos saber como você está.`}
                    onClick={onSelectMember ? () => onSelectMember(m) : undefined}
                  />
                );
              })
            ))}

          {activeCategory === "returned" &&
            (filteredReturned.length === 0 ? (
              <p className="text-on-surface-variant text-center py-8 text-sm">
                Nenhum membro encontrado nesta seleção.
              </p>
            ) : (
              filteredReturned.map((m) => {
                const returnDate = formatShortDate(m.lastPresenceDate);
                const firstName = m.fullName.split(" ")[0];
                return (
                  <SheetMemberRow
                    key={m.id}
                    name={m.fullName}
                    subtitle={getMemberAttendanceGroup(m)}
                    metricText={`Retornou após ${m.priorAbsences} ausências${
                      returnDate ? ` · Em ${returnDate}` : ""
                    }`}
                    metricColor="text-success"
                    phone={m.phone}
                    whatsappMessage={`Olá, ${firstName}! Que alegria ter você de volta conosco nos domingos! Conte sempre conosco.`}
                    onClick={onSelectMember ? () => onSelectMember(m) : undefined}
                  />
                );
              })
            ))}
        </div>
      ) : (
        <div className="divide-y divide-surface-container/40">
          {sortedUnits.map((u) => {
            const count =
              activeCategory === "contact_recent"
                ? u.noRecentPresence
                : activeCategory === "drop"
                  ? u.dropRecent
                  : u.returnedRecent;
            const variant =
              count === 0
                ? "neutral"
                : activeCategory === "returned"
                  ? "success"
                  : activeCategory === "drop"
                    ? "warning"
                    : "error";

            return (
              <button
                key={u.unitId}
                type="button"
                onClick={() => onSelectUnit?.(u.unitId)}
                className="w-full min-h-[48px] flex items-center justify-between py-3 px-2 hover:bg-surface-container-low rounded-lg cursor-pointer transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="text-sm font-semibold text-on-surface">{u.unitName}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusChip
                    label={`${count} ${count === 1 ? "membro" : "membros"}`}
                    variant={variant}
                  />
                  <MaterialSymbol
                    name="chevron_right"
                    size={18}
                    className="text-on-surface-variant"
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </AppBottomSheet>
  );
}
