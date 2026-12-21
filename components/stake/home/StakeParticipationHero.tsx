import React from 'react';
import Link from 'next/link';
import {
  Card,
  MaterialSymbol,
  StatusChip,
  SubtleNumber,
} from '@/components/design-system';
import type { StakeHomeSummary } from '@/lib/services/stake-home';
import { cn } from '@/lib/utils';

interface StakeParticipationHeroProps {
  summary: StakeHomeSummary;
  allUnitsLaunched: boolean;
  launchProgressPercent: number;
}

export function StakeParticipationHero({
  summary,
  allUnitsLaunched,
  launchProgressPercent,
}: StakeParticipationHeroProps) {
  const { participation } = summary;
  const recentSundays = participation.recentSundays ?? [];
  const maxRecentTotal = Math.max(1, ...recentSundays.map((item) => item.total));
  const conferenceSundays = recentSundays.filter(
    (item) => item.isStakeConference && item.total > 0
  );

  const comparisonLabel = participation.isPartialComparison
    ? `Mesma base (${participation.previousSundayDisplay}): ${
        participation.sameBaseDifferenceText ?? participation.differenceText
      }`
    : `Anterior (${participation.previousSundayDisplay.slice(0, 5)}): ${participation.previousTotal.toLocaleString(
        'pt-BR'
      )}`;

  const recentSummaryAria = recentSundays
    .map((item) =>
      item.total > 0
        ? `${item.shortLabel}: ${item.total}${item.isStakeConference ? ' (Conferência da Estaca)' : ''}`
        : `${item.shortLabel}: sem registro`
    )
    .join('; ');

  const isPureNumericConference =
    Boolean(participation.isStakeConference) &&
    (participation.numericOnlyCount ?? 0) > 0 &&
    (participation.membersCount ?? 0) === 0;

  return (
    <Card
      id="card-participacao-estaca"
      className="p-4 sm:p-5 border border-outline-variant/40 bg-surface-container-lowest flex flex-col justify-between gap-4 h-full"
    >
      <div className="space-y-3.5">
        {/* Cabeçalho em 1 linha: Título + Variação */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-on-surface text-balance">
            Participação da Estaca
          </h2>

          {participation.isPartialComparison ? (
            <StatusChip
              icon="hourglass_top"
              variant="info"
              label={`Parcial · ${summary.launchedUnitsCount}/${summary.totalUnitsCount}`}
            />
          ) : participation.trend === 'up' ? (
            <StatusChip
              icon="trending_up"
              variant="success"
              label={participation.differenceText}
            />
          ) : participation.trend === 'down' ? (
            <StatusChip
              icon="trending_down"
              variant="error"
              label={participation.differenceText}
            />
          ) : (
            <StatusChip
              icon="trending_flat"
              variant="neutral"
              label={participation.differenceText}
            />
          )}
        </div>

        {/* Número principal + comparação */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="flex items-baseline gap-2">
            <span className="text-4xl sm:text-5xl font-bold text-management tracking-tight tabular-nums leading-none">
              <SubtleNumber
                value={participation.currentTotal}
                format={(n) => n.toLocaleString('pt-BR')}
              />
            </span>
            <span className="text-xs font-medium text-on-surface-variant">
              participantes
            </span>
          </div>

          <span className="text-xs font-medium text-on-surface-variant tabular-nums">
            {comparisonLabel}
          </span>
        </div>

        {/* Composição em linha limpa (sem caixas internas) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant tabular-nums">
          {isPureNumericConference ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium text-on-attention-container">
                <span
                  className="inline-block size-2 rounded-full bg-attention"
                  aria-hidden="true"
                />
                Conferência da Estaca
              </span>
              {(participation.onlineCount ?? 0) > 0 && (
                <span>
                  <strong className="font-semibold text-on-surface">
                    {(participation.onlineCount ?? 0).toLocaleString('pt-BR')}
                  </strong>{' '}
                  Transmissão
                </span>
              )}
            </>
          ) : (
            <>
              <span>
                <strong className="font-semibold text-on-surface">
                  {(participation.membersCount ?? 0).toLocaleString('pt-BR')}
                </strong>{' '}
                Membros
              </span>
              <span aria-hidden="true" className="text-outline-variant">
                ·
              </span>
              <span>
                <strong className="font-semibold text-on-surface">
                  {(participation.visitorsCount ?? 0).toLocaleString('pt-BR')}
                </strong>{' '}
                Visitantes
              </span>
              <span aria-hidden="true" className="text-outline-variant">
                ·
              </span>
              <span>
                <strong className="font-semibold text-on-surface">
                  {(participation.onlineCount ?? 0).toLocaleString('pt-BR')}
                </strong>{' '}
                Transmissão
              </span>
            </>
          )}
        </div>

        {/* Barra de progresso aparece somente quando houver alas pendentes */}
        {summary.totalUnitsCount > 0 && !allUnitsLaunched && (
          <div className="space-y-1.5 pt-1" id="progress-preenchimento-estaca">
            <div className="h-1.5 w-full rounded-full bg-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-management transition-all duration-300"
                style={{ width: `${launchProgressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-on-surface-variant tabular-nums">
              <span>Envio das unidades</span>
              <span className="font-semibold text-on-surface">
                {summary.launchedUnitsCount}/{summary.totalUnitsCount} ({launchProgressPercent}%)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Tendência dos últimos 4 domingos integrada diretamente no card */}
      {recentSundays.length > 0 && (
        <div className="border-t border-outline-variant/25 pt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-on-surface-variant">
              Últimos 4 domingos
            </span>
            <Link
              href="/estaca/dados"
              className="inline-flex items-center gap-0.5 min-h-[44px] -my-2 px-2 rounded-lg text-xs font-semibold text-management hover:bg-management/10 transition-colors shrink-0"
            >
              <span>Indicadores</span>
              <MaterialSymbol name="chevron_right" size={16} aria-hidden="true" />
            </Link>
          </div>

          <div
            className="grid grid-cols-4 gap-2 items-end pt-1"
            role="img"
            aria-label={`Últimos 4 domingos: ${recentSummaryAria}`}
          >
            {recentSundays.map((item, idx) => {
              const isCurrent = idx === recentSundays.length - 1;
              const hasValue = item.total > 0;
              const isConf = Boolean(item.isStakeConference);
              const heightPct = hasValue
                ? Math.max(20, Math.round((item.total / maxRecentTotal) * 100))
                : 0;

              return (
                <div key={item.date} className="flex flex-col items-center gap-1 min-w-0">
                  <span
                    className={cn(
                      'text-xs font-bold tabular-nums',
                      isConf
                        ? 'text-on-attention-container'
                        : isCurrent && hasValue
                        ? 'text-management'
                        : 'text-on-surface-variant'
                    )}
                  >
                    {hasValue ? item.total.toLocaleString('pt-BR') : '—'}
                  </span>
                  <div className="w-full h-11 flex items-end justify-center px-2">
                    {hasValue ? (
                      <div
                        className={cn(
                          'w-full max-w-[32px] rounded-t-md transition-all',
                          isConf
                            ? 'bg-attention'
                            : isCurrent
                            ? 'bg-management'
                            : 'bg-management/30'
                        )}
                        style={{ height: `${heightPct}%` }}
                      />
                    ) : (
                      <div className="w-full max-w-[32px] border-b-2 border-dashed border-outline-variant/60" />
                    )}
                  </div>
                  <span className="text-xs font-medium text-on-surface-variant tabular-nums">
                    {item.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>

          {conferenceSundays.length > 0 && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-xs text-on-surface-variant">
              {conferenceSundays.map((item) => (
                <span key={`conf-mini-${item.date}`} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block size-2 rounded-full bg-attention"
                    aria-hidden="true"
                  />
                  {item.shortLabel} Conferência da Estaca
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
