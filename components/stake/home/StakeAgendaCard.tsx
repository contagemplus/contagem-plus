import React from 'react';
import Link from 'next/link';
import { Card, MaterialSymbol, StatusChip } from '@/components/design-system';
import type { StakeHomeOperationalInsights } from '@/lib/services/stake-home';

interface StakeAgendaCardProps {
  council: StakeHomeOperationalInsights['councilMeeting'];
  events: StakeHomeOperationalInsights['upcomingEvents'] | undefined;
  canManageCouncil: boolean;
}

export function StakeAgendaCard({
  council,
  events,
  canManageCouncil,
}: StakeAgendaCardProps) {
  const unitConferencesText =
    events && events.unitConferences.length > 0
      ? events.unitConferences
          .slice(0, 2)
          .map((c) => `${c.unitName} (${c.displayDate})`)
          .join(' · ') +
        (events.unitConferences.length > 2
          ? ` · +${events.unitConferences.length - 2}`
          : '')
      : 'Nenhuma conferência agendada';

  return (
    <Card
      id="card-proximos-eventos-estaca"
      className="p-4 sm:p-5 border border-outline-variant/40 bg-surface-container-lowest flex flex-col justify-between gap-3 h-full"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-on-surface">
            Agenda da Estaca
          </h2>
          <Link
            href="/estaca/sumo"
            className="inline-flex items-center min-h-[44px] -my-2 px-2.5 rounded-lg text-xs font-semibold text-management hover:bg-management/10 transition-colors shrink-0"
          >
            Conselho
          </Link>
        </div>

        {/* Destaque compacto da Reunião do Sumo Conselho quando ativa */}
        {council && (
          <div
            id="card-ata-sumo"
            className="rounded-xl bg-surface-container-low p-3 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusChip
                  icon={
                    council.mode === 'recent_minute'
                      ? 'check_circle'
                      : council.mode === 'upcoming'
                      ? 'event'
                      : 'edit_note'
                  }
                  variant={
                    council.mode === 'recent_minute'
                      ? 'success'
                      : council.mode === 'upcoming'
                      ? 'info'
                      : 'warning'
                  }
                  label={council.modeLabel}
                />
                {council.mode === 'upcoming' && council.relativeDays && (
                  <StatusChip
                    variant={council.relativeDays === 'Hoje' ? 'warning' : 'neutral'}
                    label={council.relativeDays}
                  />
                )}
              </div>
              <span className="text-xs font-semibold text-on-surface tabular-nums">
                {council.displayDate}
                {council.time ? ` · ${council.time}` : ''}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-on-surface">
                  Reunião do Sumo Conselho
                </p>
                <p className="text-xs text-on-surface-variant truncate">
                  {council.formatLabel === 'Online'
                    ? council.onlineUrl
                      ? 'Transmissão online disponível'
                      : 'Online'
                    : council.location || 'Sede da Estaca'}
                  {council.topicsCount + council.sustainedCount + council.releasedCount > 0
                    ? ` · ${council.topicsCount} assuntos · ${council.sustainedCount} apoios`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {council.mode === 'upcoming' &&
              council.formatLabel === 'Online' &&
              council.onlineUrl ? (
                <>
                  <a
                    href={council.onlineUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[115px] inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-xl font-medium text-xs sm:text-sm bg-primary text-on-primary hover:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <MaterialSymbol name="videocam" size={18} aria-hidden="true" />
                    <span>Entrar</span>
                  </a>
                  <Link
                    href={`/estaca/sumo/reunioes/${council.id}`}
                    className="flex-1 min-w-[115px] inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-xl font-medium text-xs sm:text-sm bg-surface border border-outline-variant/40 text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <MaterialSymbol name="menu_book" size={18} aria-hidden="true" />
                    <span>Ver ata</span>
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href={`/estaca/sumo/reunioes/${council.id}`}
                    className="flex-1 min-w-[115px] inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-xl font-medium text-xs sm:text-sm bg-primary text-on-primary hover:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <MaterialSymbol name="visibility" size={18} aria-hidden="true" />
                    <span>Ver ata</span>
                  </Link>
                  <Link
                    href="/estaca/sumo/reunioes"
                    className="flex-1 min-w-[115px] inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-xl font-medium text-xs sm:text-sm bg-surface border border-outline-variant/40 text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <MaterialSymbol name="calendar_month" size={18} aria-hidden="true" />
                    <span>Reuniões</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}

        <div className="divide-y divide-outline-variant/25 -mx-4 sm:-mx-5 border-t border-outline-variant/20">
          {!council && (
            <Link
              id="card-ata-sumo"
              href={canManageCouncil ? '/estaca/sumo/reunioes/nova' : '/estaca/sumo/reunioes'}
              className="min-h-[56px] flex items-center justify-between gap-3 px-4 sm:px-5 py-3 hover:bg-surface-container-low/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-on-surface">
                  Reunião do Sumo Conselho
                </p>
                <p className="text-xs text-on-surface-variant">
                  Nenhuma reunião ou ata registrada
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canManageCouncil && (
                  <span className="text-xs font-semibold text-management">
                    Agendar
                  </span>
                )}
                <MaterialSymbol
                  name="chevron_right"
                  size={18}
                  aria-hidden="true"
                  className="text-on-surface-variant/60"
                />
              </div>
            </Link>
          )}

          <Link
            href="/estaca/sumo/conferencias"
            className="min-h-[56px] flex items-center justify-between gap-3 px-4 sm:px-5 py-3 hover:bg-surface-container-low/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-on-surface truncate">
                {events?.stakeConference
                  ? events.stakeConference.title
                  : 'Conferência da Estaca'}
              </p>
              <p className="text-xs text-on-surface-variant">
                {events?.stakeConference
                  ? events.stakeConference.dateDisplay || 'Data a definir'
                  : 'Nenhuma conferência agendada'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {events?.stakeConference && (
                <StatusChip
                  variant="info"
                  label={events.stakeConference.statusLabel}
                />
              )}
              <MaterialSymbol
                name="chevron_right"
                size={18}
                aria-hidden="true"
                className="text-on-surface-variant/60"
              />
            </div>
          </Link>

          <Link
            href="/estaca/sumo/conferencias-unidades"
            className="min-h-[56px] flex items-center justify-between gap-3 px-4 sm:px-5 py-3 hover:bg-surface-container-low/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-on-surface">
                Conferências de Unidade
              </p>
              <p className="text-xs text-on-surface-variant leading-snug">
                {unitConferencesText}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {events && events.unitConferences.length > 0 && (
                <span className="text-sm font-bold text-on-surface tabular-nums">
                  {events.unitConferences.length}
                </span>
              )}
              <MaterialSymbol
                name="chevron_right"
                size={18}
                aria-hidden="true"
                className="text-on-surface-variant/60"
              />
            </div>
          </Link>

          <Link
            href="/estaca/sumo/escalas"
            className="min-h-[56px] flex items-center justify-between gap-3 px-4 sm:px-5 py-3 hover:bg-surface-container-low/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-on-surface">
                Escala do 4º Domingo
              </p>
              <p className="text-xs text-on-surface-variant">
                {events?.fourthSundaySchedule
                  ? `${events.fourthSundaySchedule.displayDate} · ${events.fourthSundaySchedule.statusLabel}`
                  : 'Programação mensal de oradores'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {events?.fourthSundaySchedule && (
                <StatusChip
                  variant={
                    events.fourthSundaySchedule.filledCount >=
                    events.fourthSundaySchedule.totalCount
                      ? 'success'
                      : 'warning'
                  }
                  label={`${events.fourthSundaySchedule.filledCount}/${events.fourthSundaySchedule.totalCount}`}
                />
              )}
              <MaterialSymbol
                name="chevron_right"
                size={18}
                aria-hidden="true"
                className="text-on-surface-variant/60"
              />
            </div>
          </Link>
        </div>
      </div>
    </Card>
  );
}
