'use client';

import React, { useMemo, useState } from 'react';
import { Card, MaterialSymbol, StatusChip } from '@/components/design-system';
import type { MissionaryQualityMetrics } from '@/lib/services/missionary-guided-service';

export interface MissionaryPlanningQualityCardProps {
  metrics: MissionaryQualityMetrics;
  monthName: string;
  scopeMode?: 'estaca' | 'unidade';
  headerControls?: React.ReactNode;
}

export function MissionaryPlanningQualityCard({
  metrics,
  monthName,
  scopeMode = 'estaca',
  headerControls,
}: MissionaryPlanningQualityCardProps) {
  const [isDiagnosisOpen, setIsDiagnosisOpen] = useState(false);
  const [isCriteriaOpen, setIsCriteriaOpen] = useState(false);
  const isUnitScope = scopeMode === 'unidade';

  const formattedPeriod = `${monthName || String(metrics.month).padStart(2, '0')}/${metrics.year}`;
  const isMonthEmpty = metrics.totalMeetingsMonth === 0 && metrics.totalPlannedActions === 0;

  const {
    completionRate,
    effectivenessRate,
    positiveOutcomeCount,
    openInMonthCount,
    attentionInMonthCount,
    adjustmentAndSupportCount,
  } = useMemo(() => {
    const compRate =
      metrics.totalPlannedActions > 0
        ? Math.round((metrics.totalCompletedActions / metrics.totalPlannedActions) * 100)
        : null;

    const effRate =
      metrics.evaluatedOutcomeCount > 0
        ? Math.round((metrics.achievedOutcomeCount / metrics.evaluatedOutcomeCount) * 100)
        : null;

    const positiveCount = metrics.achievedOutcomeCount + metrics.continuedOutcomeCount;
    const attentionCount = metrics.needsAdjustmentCount + metrics.monthNotCompletedCount;
    const openCount = Math.max(0, metrics.totalPendingActions - metrics.monthNotCompletedCount);

    return {
      completionRate: compRate,
      effectivenessRate: effRate,
      positiveOutcomeCount: positiveCount,
      openInMonthCount: openCount,
      attentionInMonthCount: attentionCount,
      adjustmentAndSupportCount: metrics.needsAdjustmentCount + metrics.unitSupportNeeds.length,
    };
  }, [metrics]);

  const segments = useMemo(() => {
    if (metrics.totalPlannedActions <= 0) return [];
    const total = metrics.totalPlannedActions;
    const items = [
      {
        key: 'positive',
        label: 'Avanço positivo',
        count: positiveOutcomeCount,
        pct: (positiveOutcomeCount / total) * 100,
        barClass: 'bg-success',
        dotClass: 'bg-success',
      },
      {
        key: 'unassessed',
        label: 'A avaliar',
        count: metrics.unassessedOutcomeCount,
        pct: (metrics.unassessedOutcomeCount / total) * 100,
        barClass: 'bg-primary',
        dotClass: 'bg-primary',
      },
      {
        key: 'open',
        label: 'Em aberto no mês',
        count: openInMonthCount,
        pct: (openInMonthCount / total) * 100,
        barClass: 'bg-outline-variant',
        dotClass: 'bg-outline-variant',
      },
      {
        key: 'attention',
        label: 'Ajuste / não realizada',
        count: attentionInMonthCount,
        pct: (attentionInMonthCount / total) * 100,
        barClass: 'bg-error',
        dotClass: 'bg-error',
      },
    ];
    return items.filter(item => item.count > 0);
  }, [
    metrics.totalPlannedActions,
    metrics.unassessedOutcomeCount,
    positiveOutcomeCount,
    openInMonthCount,
    attentionInMonthCount,
  ]);

  const resolveUnitDiagnostic = (
    u: MissionaryQualityMetrics['unitSummaries'][number]
  ): { variant: 'error' | 'warning' | 'neutral' | 'success'; label: string } => {
    if (u.totalMeetingsMonth === 0) {
      return { variant: 'error', label: 'Sem reuniões' };
    }
    if (u.notCompletedCount > 0 || u.needsAdjustment > 0 || u.activePendingTotal > 5) {
      return { variant: 'warning', label: 'Requer atenção' };
    }
    if (u.actionsPlanned === 0) {
      return { variant: 'neutral', label: 'Sem metas' };
    }
    return { variant: 'success', label: 'Ativa e regular' };
  };

  return (
    <section aria-label="Indicadores de Qualidade do Planejamento">
      <Card className="p-4 sm:p-6 border border-primary/20 bg-surface-container-lowest space-y-4 rounded-2xl shadow-xs">
        {/* Cabeçalho com período, cobertura real e controles acessíveis */}
        <div className="pb-3 border-b border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-primary-container text-on-primary-container">
              <MaterialSymbol name="insights" size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                Qualidade do Planejamento
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                {isUnitScope
                  ? `${formattedPeriod} · ${metrics.totalMeetingsMonth} ${
                      metrics.totalMeetingsMonth === 1 ? 'reunião no mês' : 'reuniões no mês'
                    }`
                  : `${formattedPeriod} · ${metrics.activeUnitsCount} de ${metrics.totalUnitsCount} ${
                      metrics.totalUnitsCount === 1 ? 'unidade com reunião' : 'unidades com reunião'
                    }`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {headerControls}
            <button
              type="button"
              aria-expanded={isCriteriaOpen}
              onClick={() => setIsCriteriaOpen(prev => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl border text-xs font-semibold transition cursor-pointer select-none ${
                isCriteriaOpen
                  ? 'bg-primary-container text-on-primary-container border-primary'
                  : 'bg-surface text-on-surface-variant border-outline-variant hover:bg-surface-container-low hover:text-on-surface'
              }`}
              title="Ver como os indicadores são calculados"
            >
              <MaterialSymbol name="help_outline" size={16} />
              <span>Critérios</span>
            </button>

            {!isUnitScope && metrics.unitSummaries.length > 0 && (
              <button
                type="button"
                aria-expanded={isDiagnosisOpen}
                onClick={() => setIsDiagnosisOpen(prev => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-xl text-xs font-semibold text-on-primary-container bg-primary-container hover:bg-primary-container/80 transition cursor-pointer select-none"
              >
                <MaterialSymbol name="table_chart" size={16} />
                <span>{isDiagnosisOpen ? 'Ocultar unidades' : 'Ver por unidade'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Nota metodológica sob demanda (transparência de fórmula e grão temporal) */}
        {isCriteriaOpen && (
          <div className="p-3.5 rounded-xl bg-primary-container/55 border border-primary/25 text-on-primary-container text-xs space-y-1.5">
            <p className="font-bold">Como estes dados são extraídos:</p>
            <ul className="space-y-1 list-disc list-inside leading-relaxed">
              <li>
                <strong>Execução no mês:</strong> ações criadas nas reuniões finalizadas de {formattedPeriod} (rascunhos e ações canceladas não entram).
              </li>
              <li>
                <strong>Efetividade:</strong> percentual com objetivo alcançado considerando somente ações já avaliadas (exclui itens ainda marcados como <em>a avaliar</em>).
              </li>
              <li>
                <strong>Pendências ativas:</strong> {isUnitScope ? 'total real em aberto hoje na unidade' : 'total real em aberto hoje nas unidades'} (inclui pendências de meses anteriores até serem concluídas).
              </li>
            </ul>
          </div>
        )}

        {/* Estado vazio honesto quando nenhuma reunião foi finalizada no mês */}
        {isMonthEmpty ? (
          <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-neutral-container text-on-neutral-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="event_upcoming" size={18} />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-bold text-on-surface">
                    Nenhuma reunião guiada finalizada em {formattedPeriod}
                  </p>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Os índices mensais de execução e efetividade serão preenchidos assim que a primeira ata do período for concluída.
                  </p>
                </div>
              </div>

              {metrics.activePendingActionsTotal > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <StatusChip
                    size="sm"
                    variant="primary"
                    icon="pending_actions"
                    label={`${metrics.activePendingActionsTotal} ${
                      metrics.activePendingActionsTotal === 1
                        ? 'pendência ativa hoje'
                        : 'pendências ativas hoje'
                    }`}
                  />
                  {metrics.overdueNotCompletedCount > 0 && (
                    <StatusChip
                      size="sm"
                      variant="error"
                      icon="priority_high"
                      label={`${metrics.overdueNotCompletedCount} não realizada${
                        metrics.overdueNotCompletedCount > 1 ? 's' : ''
                      }`}
                    />
                  )}
                </div>
              ) : (
                <StatusChip size="sm" variant="neutral" label="Sem pendências anteriores" />
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Bloco Focal: Execução e Composição das Metas do Mês */}
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-on-surface-variant block">
                    Execução das metas de {formattedPeriod}
                  </span>
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="text-3xl font-bold text-on-surface tracking-tight tabular-nums leading-none">
                      {completionRate !== null ? `${completionRate}%` : '—'}
                    </span>
                    <span className="text-xs font-semibold text-on-surface-variant tabular-nums">
                      {metrics.totalPlannedActions > 0
                        ? `${metrics.totalCompletedActions} de ${metrics.totalPlannedActions} ${
                            metrics.totalPlannedActions === 1 ? 'meta concluída' : 'metas concluídas'
                          }`
                        : `${metrics.totalMeetingsMonth} ${
                            metrics.totalMeetingsMonth === 1 ? 'reunião' : 'reuniões'
                          } sem metas formais`}
                    </span>
                  </div>
                </div>

                <span className="text-xs text-on-surface-variant font-medium tabular-nums">
                  {metrics.totalMeetingsMonth}{' '}
                  {metrics.totalMeetingsMonth === 1 ? 'ata finalizada' : 'atas finalizadas'} no mês
                </span>
              </div>

              {segments.length > 0 && (
                <div className="space-y-2">
                  <div
                    className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden flex gap-0.5"
                    role="img"
                    aria-label={segments.map(s => `${s.label}: ${s.count}`).join('; ')}
                  >
                    {segments.map(seg => (
                      <div
                        key={seg.key}
                        className={`${seg.barClass} h-full first:rounded-l-full last:rounded-r-full transition-all`}
                        style={{ width: `${Math.max(seg.pct, 3)}%` }}
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant tabular-nums">
                    {segments.map(seg => (
                      <span key={seg.key} className="inline-flex items-center gap-1.5">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                        <span>
                          {seg.label}: <strong className="text-on-surface">{seg.count}</strong>
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Grade Secundária de 3 Métricas (superfícies neutras com destaque semântico apenas quando há sinal) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* 1. Efetividade (calculada sobre avaliadas) */}
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-on-surface">Efetividade (avaliadas)</span>
                  {effectivenessRate !== null && (
                    <StatusChip
                      size="sm"
                      variant={effectivenessRate >= 70 ? 'success' : 'warning'}
                      label={effectivenessRate >= 70 ? 'Forte' : 'Atenção'}
                    />
                  )}
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-on-surface tabular-nums leading-none">
                    {effectivenessRate !== null ? `${effectivenessRate}%` : '—'}
                  </span>
                  <span className="text-xs text-on-surface-variant tabular-nums">
                    {metrics.evaluatedOutcomeCount > 0
                      ? `${metrics.achievedOutcomeCount} de ${metrics.evaluatedOutcomeCount} avaliadas`
                      : 'Sem avaliações'}
                  </span>
                </div>

                <p className="text-xs text-on-surface-variant leading-snug tabular-nums">
                  {metrics.unassessedOutcomeCount > 0
                    ? `${metrics.unassessedOutcomeCount} concluída(s) aguardando avaliação na próxima reunião`
                    : metrics.continuedOutcomeCount > 0
                      ? `${metrics.continuedOutcomeCount} seguem em continuidade`
                      : 'Resultados confirmados pelos líderes'}
                </p>
              </div>

              {/* 2. Pendências Ativas Reais (estoque atual hoje) */}
              <div
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  metrics.overdueNotCompletedCount > 0
                    ? 'bg-error-container/30 border-error-border'
                    : 'bg-surface-container-low border-outline-variant/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-on-surface">Pendências ativas (hoje)</span>
                  {metrics.overdueNotCompletedCount > 0 && (
                    <StatusChip
                      size="sm"
                      variant="error"
                      icon="priority_high"
                      label={`${metrics.overdueNotCompletedCount} não realizada${
                        metrics.overdueNotCompletedCount > 1 ? 's' : ''
                      }`}
                    />
                  )}
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-on-surface tabular-nums leading-none">
                    {metrics.activePendingActionsTotal}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    {metrics.activePendingActionsTotal === 1 ? 'ação em aberto' : 'ações em aberto'}
                  </span>
                </div>

                <p className="text-xs text-on-surface-variant leading-snug">
                  {metrics.activePendingActionsTotal === 0
                    ? 'Nenhuma designação aguardando acompanhamento'
                    : 'Estoque atual aberto para revisão na próxima reunião'}
                </p>
              </div>

              {/* 3. Ajustes e Apoio */}
              <div
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  adjustmentAndSupportCount > 0
                    ? 'bg-warning-container/60 border-warning-border text-on-warning-container'
                    : 'bg-surface-container-low border-outline-variant/30 text-on-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">Ajustes e apoio</span>
                  {adjustmentAndSupportCount > 0 && (
                    <StatusChip size="sm" variant="warning" label="Acompanhar" />
                  )}
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold tabular-nums leading-none">
                    {adjustmentAndSupportCount}
                  </span>
                  <span className="text-xs font-medium opacity-85">
                    {adjustmentAndSupportCount === 1 ? 'ponto no mês' : 'pontos no mês'}
                  </span>
                </div>

                <p className="text-xs opacity-90 leading-snug tabular-nums">
                  {metrics.needsAdjustmentCount} nova abordagem ·{' '}
                  {metrics.unitSupportNeeds.length}{' '}
                  {isUnitScope ? 'apoio solicitado à Estaca' : 'pedido(s) à Estaca'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Solicitações de Apoio da Estaca registradas nas reuniões do mês */}
        {metrics.unitSupportNeeds.length > 0 && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-warning-container/70 border border-warning-border text-on-warning-container space-y-2">
            <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider">
              <MaterialSymbol name="campaign" size={18} />
              <span>
                Solicitações de Apoio da Estaca ({metrics.unitSupportNeeds.length})
              </span>
            </div>
            <div className="space-y-1.5 text-xs">
              {metrics.unitSupportNeeds.map((item, idx) => (
                <div
                  key={`${item.unitId}-${idx}`}
                  className="p-2.5 rounded-lg bg-surface/90 text-on-surface border border-warning-border/60"
                >
                  <strong className="font-bold text-primary">{item.unitName}:</strong>{' '}
                  <span>{item.notes || item.need}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Diagnóstico Comparativo por Unidade (somente modo Estaca) */}
        {!isUnitScope && isDiagnosisOpen && metrics.unitSummaries.length > 0 && (
          <div className="pt-3 border-t border-outline-variant/20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Saúde do Planejamento por Unidade ({metrics.unitSummaries.length})
              </span>
              <span className="text-xs text-on-surface-variant">
                Ordenado por prioridade de acompanhamento
              </span>
            </div>

            {/* Mobile: cards empilhados limpos (320px–639px) */}
            <div className="space-y-2.5 sm:hidden">
              {metrics.unitSummaries.map(u => {
                const diag = resolveUnitDiagnostic(u);
                const pct =
                  u.actionsPlanned > 0
                    ? Math.round((u.actionsCompleted / u.actionsPlanned) * 100)
                    : null;

                return (
                  <div
                    key={u.unitId}
                    className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-on-surface truncate">
                        {u.unitName}
                      </span>
                      <StatusChip size="sm" variant={diag.variant} label={diag.label} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div>
                        <span className="text-on-surface-variant block">Reuniões</span>
                        <span className="font-bold text-on-surface">{u.totalMeetingsMonth}</span>
                      </div>
                      <div>
                        <span className="text-on-surface-variant block">No mês</span>
                        <span className="font-bold text-on-surface">
                          {pct !== null ? `${u.actionsCompleted}/${u.actionsPlanned}` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-on-surface-variant block">Pend. ativas</span>
                        <span
                          className={`font-bold ${
                            u.notCompletedCount > 0 ? 'text-on-error-container' : 'text-on-surface'
                          }`}
                        >
                          {u.activePendingTotal}
                          {u.notCompletedCount > 0 ? ` (${u.notCompletedCount} atras.)` : ''}
                        </span>
                      </div>
                    </div>

                    {pct !== null && (
                      <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                        <div
                          className="h-full rounded-full bg-success transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop: tabela compacta com mini-barra inline na célula */}
            <div className="hidden sm:block w-full overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/20 text-on-surface-variant font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3">Unidade</th>
                    <th className="py-2.5 px-3 text-center">Reuniões no mês</th>
                    <th className="py-2.5 px-3">Execução no mês</th>
                    <th className="py-2.5 px-3 text-center">Pendências ativas</th>
                    <th className="py-2.5 px-3 text-center">Diagnóstico</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/10">
                  {metrics.unitSummaries.map(u => {
                    const diag = resolveUnitDiagnostic(u);
                    const pct =
                      u.actionsPlanned > 0
                        ? Math.round((u.actionsCompleted / u.actionsPlanned) * 100)
                        : null;

                    return (
                      <tr key={u.unitId} className="hover:bg-surface-container-low/50">
                        <td className="py-2.5 px-3 font-semibold text-on-surface">{u.unitName}</td>
                        <td className="py-2.5 px-3 text-center font-bold tabular-nums">
                          {u.totalMeetingsMonth}
                        </td>
                        <td className="py-2.5 px-3 min-w-[150px]">
                          {pct !== null ? (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2 tabular-nums">
                                <span className="font-semibold text-on-surface">{pct}%</span>
                                <span className="text-on-surface-variant">
                                  {u.actionsCompleted}/{u.actionsPlanned}
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-success transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-on-surface-variant">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center tabular-nums">
                          <span className="font-semibold text-on-surface">{u.activePendingTotal}</span>
                          {u.notCompletedCount > 0 && (
                            <span className="ml-1.5 text-on-error-container font-bold">
                              ({u.notCompletedCount} não real.)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <StatusChip size="sm" variant={diag.variant} label={diag.label} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
