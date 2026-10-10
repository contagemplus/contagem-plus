import React from 'react';
import { MaterialSymbol } from '@/components/design-system';
import { MemberAttendanceTimelineItem } from '@/lib/analytics/member-attendance';
import { parseISO, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export interface MemberAttendanceEvolutionCardProps {
  presenceRate?: number;
  currentStreak?: number;
  meetingsSinceLastPresence?: number | null;
  presentCount?: number;
  totalMeetings?: number;
  absentCount?: number;
  recentTimeline?: MemberAttendanceTimelineItem[];
  className?: string;
}

export function MemberAttendanceEvolutionCard({
  presenceRate,
  currentStreak = 0,
  meetingsSinceLastPresence = null,
  presentCount,
  totalMeetings,
  absentCount,
  recentTimeline = [],
  className = '',
}: MemberAttendanceEvolutionCardProps) {
  // Inferência segura e consistente de métricas
  const computedTotal = totalMeetings ?? (recentTimeline.length > 0 ? recentTimeline.length : 0);
  const computedPresent = presentCount ?? recentTimeline.filter((t) => t.present).length;
  const computedAbsent = absentCount ?? Math.max(0, computedTotal - computedPresent);
  const computedRate =
    presenceRate !== undefined
      ? presenceRate
      : computedTotal > 0
      ? Math.round((computedPresent / computedTotal) * 100)
      : 0;

  // Estado e badge contextual
  const getRateStatus = (rate: number, total: number) => {
    if (total === 0) {
      return {
        label: 'Sem reuniões',
        textColor: 'text-on-surface-variant',
        bgBadge: 'bg-surface-container text-on-surface-variant border-outline-variant/30',
        barColor: 'bg-outline-variant',
      };
    }
    if (rate >= 75) {
      return {
        label: 'Frequência Alta',
        textColor: 'text-emerald-700 dark:text-emerald-400',
        bgBadge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
        barColor: 'bg-emerald-600 dark:bg-emerald-500',
      };
    }
    if (rate >= 50) {
      return {
        label: 'Frequência Regular',
        textColor: 'text-sky-700 dark:text-sky-400',
        bgBadge: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20',
        barColor: 'bg-sky-600 dark:bg-sky-500',
      };
    }
    if (rate > 0) {
      return {
        label: 'Frequência Baixa',
        textColor: 'text-amber-700 dark:text-amber-400',
        bgBadge: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
        barColor: 'bg-amber-500',
      };
    }
    return {
      label: 'Sem Presenças',
      textColor: 'text-rose-700 dark:text-rose-400',
      bgBadge: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
      barColor: 'bg-rose-500',
    };
  };

  const status = getRateStatus(computedRate, computedTotal);

  // Reuniões recentes para a régua visual (até 5 reuniões)
  // A timeline vem da mais recente (índice 0) para a mais antiga.
  // Invertemos para exibir cronologicamente da esquerda (passada) para a direita (mais recente).
  const displayRecent = recentTimeline.slice(0, 5).slice().reverse();

  const formatShortDate = (item: MemberAttendanceTimelineItem) => {
    const rawDate = (item as any).date || item.session?.sessionDate;
    if (!rawDate) return '';
    try {
      return format(parseISO(rawDate), 'dd/MM', { locale: ptBR });
    } catch {
      return rawDate.slice(5, 10).replace('-', '/');
    }
  };

  return (
    <section
      className={`rounded-2xl border border-outline-variant/30 bg-surface-container-low/60 p-4 sm:p-5 space-y-4 shadow-sm ${className}`}
      aria-label="Evolução de acompanhamento"
    >
      {/* Cabeçalho do Card */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <MaterialSymbol name="monitoring" size={18} />
          </span>
          <h3 className="text-sm font-bold text-on-surface tracking-tight">
            Evolução de acompanhamento
          </h3>
        </div>

        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${status.bgBadge}`}
        >
          {status.label}
        </span>
      </div>

      {/* Barra de Progresso com Percentual */}
      <div className="space-y-1.5 bg-surface-container-lowest p-3 rounded-xl border border-outline-variant/20">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-medium text-on-surface-variant">Taxa de Presença</span>
          <span className="text-base font-extrabold text-on-surface">
            {computedRate}%
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-surface-container-highest overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out ${status.barColor}`}
            style={{ width: `${Math.min(100, Math.max(0, computedRate))}%` }}
          />
        </div>
        <p className="text-[11px] text-on-surface-variant">
          {computedPresent} {computedPresent === 1 ? 'presença' : 'presenças'} em{' '}
          {computedTotal} {computedTotal === 1 ? 'reunião elegível' : 'reuniões elegíveis'}
        </p>
      </div>

      {/* Grid de 3 Métricas Detalhadas */}
      <div className="grid grid-cols-3 gap-2">
        {/* Presença */}
        <div className="flex flex-col justify-between p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20">
          <div className="flex items-center gap-1 text-on-surface-variant mb-1">
            <MaterialSymbol name="check_circle" size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-[11px] font-semibold uppercase tracking-wider truncate">Presenças</span>
          </div>
          <span className="text-lg font-bold text-on-surface">
            {computedPresent}
          </span>
          <span className="text-[10px] text-on-surface-variant mt-0.5 truncate">
            {computedTotal > 0 ? `${computedRate}% do total` : 'Sem registros'}
          </span>
        </div>

        {/* Sequência Atual */}
        <div className="flex flex-col justify-between p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20">
          <div className="flex items-center gap-1 text-on-surface-variant mb-1">
            <MaterialSymbol
              name={currentStreak > 0 ? 'local_fire_department' : 'sync'}
              size={14}
              className={currentStreak > 0 ? 'text-amber-500 shrink-0' : 'text-on-surface-variant shrink-0'}
            />
            <span className="text-[11px] font-semibold uppercase tracking-wider truncate">Sequência</span>
          </div>
          <span className="text-lg font-bold text-on-surface">
            {currentStreak}
          </span>
          <span className="text-[10px] text-on-surface-variant mt-0.5 truncate">
            {currentStreak > 0 ? 'Seguidas ativas' : 'Interrompida'}
          </span>
        </div>

        {/* Faltas no Período */}
        <div className="flex flex-col justify-between p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20">
          <div className="flex items-center gap-1 text-on-surface-variant mb-1">
            <MaterialSymbol name="event_busy" size={14} className="text-rose-500 shrink-0" />
            <span className="text-[11px] font-semibold uppercase tracking-wider truncate">Faltas</span>
          </div>
          <span className="text-lg font-bold text-on-surface">
            {computedAbsent}
          </span>
          <span className="text-[10px] text-on-surface-variant mt-0.5 truncate" title={
            meetingsSinceLastPresence === 0
              ? 'Presente no último domingo'
              : meetingsSinceLastPresence !== null
              ? `Ausente há ${meetingsSinceLastPresence} ${meetingsSinceLastPresence === 1 ? 'reunião' : 'reuniões'}`
              : 'Sem registros'
          }>
            {meetingsSinceLastPresence === 0
              ? 'Presente recente'
              : meetingsSinceLastPresence !== null
              ? `Ausente há ${meetingsSinceLastPresence} sem.`
              : 'Sem presenças'}
          </span>
        </div>
      </div>

      {/* Régua Histórica das Últimas Reuniões */}
      {displayRecent.length > 0 && (
        <div className="pt-2 border-t border-outline-variant/20 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
            <span className="font-semibold uppercase tracking-wider">Histórico recente</span>
            <span>Mais recente à direita →</span>
          </div>
          <div className="flex items-center gap-2 justify-between">
            {displayRecent.map((item, index) => {
              const isLast = index === displayRecent.length - 1;
              const dateLabel = formatShortDate(item);

              return (
                <div key={index} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className={`h-7 w-full max-w-[48px] rounded-lg flex items-center justify-center transition-colors ${
                      item.present
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-bold'
                        : 'bg-surface-container-highest text-on-surface-variant/70 border border-outline-variant/30'
                    }`}
                    title={`${dateLabel}: ${item.present ? 'Presente' : 'Ausente'}${isLast ? ' (Última reunião)' : ''}`}
                  >
                    <MaterialSymbol
                      name={item.present ? 'check' : 'remove'}
                      size={16}
                    />
                  </div>
                  <span
                    className={`text-[10px] leading-tight ${
                      isLast ? 'font-bold text-primary' : 'text-on-surface-variant'
                    }`}
                  >
                    {dateLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
