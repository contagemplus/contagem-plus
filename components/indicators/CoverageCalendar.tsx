"use client";

import { useId, useState } from "react";
import {
  AppBottomSheet,
  SecondaryButton,
  Select,
  StatusChip,
} from "@/components/design-system";
import { CoverageTracker } from "@/components/design-system/charts";
import type { SundayStatusItem } from "@/lib/analytics/attendance-quality";

interface CoverageCalendarProps {
  units: { id: string; name: string; days: SundayStatusItem[] }[];
}

const monthFormat = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const shortDate = (date: string) => date.slice(5).split("-").reverse().join("/");

function compactSymbol(day: SundayStatusItem): {
  symbol: string;
  label: string;
  cellClass: string;
} {
  if (day.status === "no_meeting") {
    return {
      symbol: "–",
      label: "Sem reunião",
      cellClass: "bg-neutral-container text-on-neutral-container border-neutral-border",
    };
  }
  if (day.status === "not_recorded") {
    return {
      symbol: "!",
      label: "Não registrada",
      cellClass: "bg-error-container text-on-error-container border-error",
    };
  }
  if (day.pendingLocationNames.length > 0) {
    return {
      symbol: "◐",
      label: "Parcial",
      cellClass: "bg-warning-container text-on-warning-container border-warning",
    };
  }
  return {
    symbol: "✓",
    label: "Registrada",
    cellClass: "bg-success-container text-on-success-container border-success-border",
  };
}

export function CoverageCalendar({ units }: CoverageCalendarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [month, setMonth] = useState("");
  const monthId = useId();
  const inlineMonthId = useId();

  const months = [
    ...new Set(units.flatMap((unit) => unit.days.map((day) => day.date.slice(0, 7)))),
  ]
    .sort()
    .reverse();
  const selectedMonth = months.includes(month) ? month : months[0];

  if (!selectedMonth) {
    return (
      <p className="text-sm text-on-surface-variant">
        Sem histórico para montar o calendário do período.
      </p>
    );
  }

  const isSingleUnit = units.length === 1;
  const singleUnitDays = isSingleUnit ? units[0].days : [];
  const monthDates = [
    ...new Set(
      units.flatMap((unit) =>
        unit.days.filter((day) => day.date.startsWith(selectedMonth)).map((day) => day.date)
      )
    ),
  ].sort();

  return (
    <div className="space-y-3">
      {isSingleUnit ? (
        <CoverageTracker days={singleUnitDays} onSelectDay={() => setIsOpen(true)} />
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={inlineMonthId} className="text-xs font-semibold text-on-surface-variant">
              Painel mensal por unidade
            </label>
            <Select
              id={inlineMonthId}
              value={selectedMonth}
              onChange={(event) => setMonth(event.target.value)}
              className="w-auto min-h-11 text-xs sm:text-sm font-medium"
            >
              {months.map((key) => (
                <option key={key} value={key}>
                  {monthFormat.format(new Date(key + "-01T00:00:00Z"))}
                </option>
              ))}
            </Select>
          </div>

          {monthDates.length > 0 && (
            <div className="rounded-xl border border-surface-container bg-surface-container-low/30 p-3 overflow-x-auto">
              <table className="w-full min-w-[260px] text-xs text-on-surface">
                <thead>
                  <tr className="border-b border-outline-variant/40 text-on-surface-variant">
                    <th scope="col" className="py-1.5 pr-2 text-left font-semibold">
                      Unidade
                    </th>
                    {monthDates.map((d) => (
                      <th key={d} scope="col" className="py-1.5 px-1 text-center font-semibold tabular-nums">
                        {shortDate(d)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/30">
                  {units.map((unit) => {
                    const dayByDate = new Map(unit.days.map((d) => [d.date, d]));
                    return (
                      <tr key={unit.id}>
                        <th scope="row" className="py-2 pr-2 text-left font-medium break-words">
                          {unit.name}
                        </th>
                        {monthDates.map((date) => {
                          const day = dayByDate.get(date);
                          if (!day) {
                            return (
                              <td key={date} className="py-1.5 px-1 text-center text-on-surface-variant">
                                —
                              </td>
                            );
                          }
                          const info = compactSymbol(day);
                          return (
                            <td key={date} className="py-1.5 px-1 text-center">
                              <span
                                title={`${unit.name} · ${shortDate(date)}: ${info.label}`}
                                aria-label={`${unit.name} em ${shortDate(date)}: ${info.label}`}
                                className={`inline-flex size-6 items-center justify-center rounded-md border font-bold ${info.cellClass}`}
                              >
                                {info.symbol}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <SecondaryButton
        iconLeft="calendar_month"
        onClick={() => setIsOpen(true)}
        className="min-h-11"
      >
        Ver detalhamento por data
      </SecondaryButton>

      <AppBottomSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Calendário de registros"
        subtitle="Status de lançamento domingo a domingo"
      >
        {isOpen && (
          <div className="space-y-4">
            <Select
              id={monthId}
              label="Mês"
              value={selectedMonth}
              onChange={(event) => setMonth(event.target.value)}
            >
              {months.map((key) => (
                <option key={key} value={key}>
                  {monthFormat.format(new Date(key + "-01T00:00:00Z"))}
                </option>
              ))}
            </Select>

            {units.map((unit) => {
              const days = unit.days.filter((day) => day.date.startsWith(selectedMonth));
              return (
                <section key={unit.id} className="rounded-xl border border-surface-container p-3">
                  <h3 className="mb-1 break-words text-sm font-semibold text-on-surface">
                    {unit.name}
                  </h3>
                  {days.length === 0 ? (
                    <p className="py-2 text-sm text-on-surface-variant">Sem base no mês</p>
                  ) : (
                    <ul className="divide-y divide-outline-variant/30">
                      {days.map((day) => {
                        const pending = day.pendingLocationNames.length > 0;
                        const label =
                          day.status === "no_meeting"
                            ? "Sem reunião"
                            : day.status === "not_recorded"
                              ? "Pendente"
                              : pending
                                ? "Parcial"
                                : "Registrado";
                        return (
                          <li key={day.date} className="py-2">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <time
                                dateTime={day.date}
                                className="text-sm font-medium text-on-surface tabular-nums"
                              >
                                {day.date.split("-").reverse().join("/")}
                              </time>
                              <StatusChip
                                label={label}
                                variant={
                                  day.status === "not_recorded"
                                    ? "error"
                                    : pending
                                      ? "warning"
                                      : day.status === "completed"
                                        ? "success"
                                        : "neutral"
                                }
                              />
                            </div>
                            {pending && (
                              <p className="mt-1 break-words text-xs text-on-surface-variant">
                                Aguardando registro em {day.pendingLocationNames.join(", ")}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </AppBottomSheet>
    </div>
  );
}
