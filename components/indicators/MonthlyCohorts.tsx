"use client";

import React from "react";
import { AppAccordion, MaterialSymbol, StatusChip } from "@/components/design-system";
import type { MonthlyCohortSummary } from "@/lib/analytics/new-member-retention";

interface MonthlyCohortsProps {
  cohorts: MonthlyCohortSummary[];
  onSelectCohort?: (cohort: MonthlyCohortSummary) => void;
  defaultOpenMatrix?: boolean;
}

function getCellTone(attendees: number, observed: number): string {
  if (observed <= 0) return "bg-neutral-container text-on-neutral-container";
  const ratio = attendees / observed;
  if (ratio >= 0.75) return "bg-success-container text-on-success-container";
  if (ratio >= 0.4) return "bg-primary-container text-on-primary-container";
  if (ratio > 0) return "bg-warning-container text-on-warning-container";
  return "bg-error-container text-on-error-container";
}

export function MonthlyCohorts({
  cohorts,
  onSelectCohort,
  defaultOpenMatrix = false,
}: MonthlyCohortsProps) {
  if (cohorts.length === 0) {
    return (
      <p className="py-3 text-sm text-on-surface-variant">
        Nenhum batismo registrado no período.
      </p>
    );
  }

  const hasMatureFollowUp = cohorts.some((cohort) =>
    (cohort.extendedFollowUp ?? cohort.followUp)?.some((cell) => cell.mature)
  );
  const sampleOffsets =
    cohorts[0]?.extendedFollowUp?.map((c) => c.offset) ??
    cohorts[0]?.followUp?.map((c) => c.offset) ??
    [1, 2, 3];

  return (
    <div className="space-y-3">
      <p className="text-xs sm:text-sm text-on-surface-variant">
        Resultado por mês de batismo na janela de retenção selecionada.
      </p>

      <ul className="divide-y divide-outline-variant/40">
        {cohorts.map((cohort) => {
          const withoutOpportunity = cohort.members.filter(
            (member) =>
              (member.observedEligibleMeetingsCount ?? member.eligibleMeetingsCount) === 0
          ).length;

          const rowContent = (
            <div className="space-y-1.5 py-2.5 w-full text-left">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-on-surface">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">{cohort.monthName}</span>
                  {cohort.totalBaptized < 5 && (
                    <StatusChip label="Amostra pequena" variant="neutral" size="sm" />
                  )}
                </div>
                <div className="flex items-center gap-1.5 tabular-nums">
                  <span>
                    {cohort.activeCount}/{cohort.totalBaptized} ativos ·{" "}
                    <strong>{cohort.retentionRate}%</strong>
                  </span>
                  {onSelectCohort && (
                    <MaterialSymbol
                      name="chevron_right"
                      size={18}
                      className="text-on-surface-variant"
                    />
                  )}
                </div>
              </div>
              <progress
                value={cohort.activeCount}
                max={Math.max(1, cohort.totalBaptized)}
                aria-label={`Membros ativos dos batizados em ${cohort.monthName}`}
                className="block h-2 w-full overflow-hidden rounded-full bg-surface-container accent-primary
                  [&::-webkit-progress-bar]:bg-surface-container [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
              />
              {withoutOpportunity > 0 && (
                <p className="text-xs text-on-surface-variant">
                  {withoutOpportunity} sem base nominal observada na janela recente
                </p>
              )}
            </div>
          );

          return (
            <li key={cohort.cohort}>
              {onSelectCohort ? (
                <button
                  type="button"
                  onClick={() => onSelectCohort(cohort)}
                  className="block w-full min-h-[44px] rounded-lg px-1 hover:bg-surface-container-low/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  {rowContent}
                </button>
              ) : (
                rowContent
              )}
            </li>
          );
        })}
      </ul>

      {hasMatureFollowUp && (
        <AppAccordion
          title="Acompanhamento após o batismo"
          subtitle="Presença nos meses seguintes ao batismo"
          defaultOpen={defaultOpenMatrix}
          headingLevel="h3"
        >
          <p className="text-xs text-on-surface-variant mb-2.5">
            Cada coluna mostra o mês completo após o batismo e quantos recém-conversos compareceram
            ao menos uma vez entre os observados naquele mês.
          </p>
          <table className="w-full table-fixed text-center text-xs text-on-surface">
            <caption className="sr-only">
              Presença observada por mês de batismo e meses seguintes
            </caption>
            <thead>
              <tr className="border-b border-outline-variant/40 text-on-surface-variant">
                <th scope="col" className="w-1/3 py-2 text-left font-semibold">
                  Batismo
                </th>
                {sampleOffsets.map((offset) => (
                  <th key={offset} scope="col" className="py-2 font-semibold">
                    {offset}º mês
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {cohorts.map((cohort) => {
                const cells = cohort.extendedFollowUp ?? cohort.followUp ?? [];
                return (
                  <tr key={cohort.cohort}>
                    <th scope="row" className="py-2 text-left font-medium">
                      {cohort.label}
                    </th>
                    {cells.map((cell) => (
                      <td key={cell.offset} className="py-1.5 tabular-nums">
                        {cell.observedMembers > 0 ? (
                          <span
                            className={`inline-block rounded-md px-1.5 py-0.5 font-semibold ${getCellTone(
                              cell.attendees,
                              cell.observedMembers
                            )}`}
                          >
                            {cell.attendees}/{cell.observedMembers}
                          </span>
                        ) : (
                          <>
                            <span aria-hidden="true" className="text-on-surface-variant">
                              —
                            </span>
                            <span className="sr-only">
                              {cell.mature ? "Sem base observada" : "Mês em aberto"}
                            </span>
                          </>
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="pt-2 text-xs text-on-surface-variant">
            Traço indica mês ainda em aberto ou sem base nominal observada.
          </p>
        </AppAccordion>
      )}
    </div>
  );
}
