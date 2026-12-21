import type { AttendanceComparison } from './attendance-comparison';
import type { StakeAnalyticsResult } from './stake-metrics';

export type InsightActionTarget =
  | { type: 'tab'; tab: 'overview' | 'frequency' | 'care' | 'quality'; anchor?: string }
  | {
      type: 'sheet';
      sheet:
        | 'attention_drop'
        | 'attention_absent'
        | 'period_only_first'
        | 'callings_unassigned'
        | 'aaronic_awaiting'
        | 'retention'
        | 'quality_calendar';
    };

export interface AnalyticalInsight {
  id: string;
  title: string;
  description: string;
  intent: 'info' | 'success' | 'warning' | 'error';
  icon: string;
  categoryLabel?: string;
  metricHighlight?: string;
  actionLabel?: string;
  action?: InsightActionTarget;
}

export interface UnitInsightsInput {
  pendingLocations: number;
  observedSundays: number;
  hasPendingBannerAbove?: boolean;
  comparison?: AttendanceComparison;
  periodInsights?: {
    onlyFirst: number;
    continuityPercent: number | null;
    completeSundaysCount?: number;
    activeOnlyFirstCount?: number;
  } | null;
  dropRecentCount?: number;
  withoutPriesthoodCount?: number;
  presentWithoutCallingCount: number;
}

/**
 * Gera até 3 destaques determinísticos e verificáveis estritamente sobre o período selecionado na Unidade.
 * Situação atual de ministração (sem presença, queda, retornos, sacerdócio) fica concentrada em FollowUpNowCard.
 */
export function generateUnitInsights(input: UnitInsightsInput): AnalyticalInsight[] {
  const candidates: AnalyticalInsight[] = [];

  if (
    input.comparison &&
    input.comparison.pairCount >= 2 &&
    input.comparison.percentChange !== null &&
    Math.abs(input.comparison.percentChange) >= 5 &&
    input.comparison.currentAverage !== null &&
    input.comparison.previousAverage !== null
  ) {
    const pct = input.comparison.percentChange;
    const isUp = pct > 0;
    candidates.push({
      id: 'unit-comparable-trend',
      categoryLabel: 'Tendência',
      metricHighlight: `${isUp ? '+' : ''}${pct}%`,
      title: isUp
        ? `Participação cresceu ${pct}% em domingos comparáveis`
        : `Participação caiu ${Math.abs(pct)}% em domingos comparáveis`,
      description: `Média de ${Math.round(input.comparison.currentAverage)} ante ${Math.round(input.comparison.previousAverage)} em ${input.comparison.pairCount} ${input.comparison.pairCount === 1 ? 'domingo comparável' : 'domingos comparáveis'}.`,
      intent: isUp ? 'success' : 'warning',
      icon: isUp ? 'trending_up' : 'trending_down',
    });
  }

  if (
    input.periodInsights &&
    (input.periodInsights.completeSundaysCount ?? 4) >= 4 &&
    (input.periodInsights.activeOnlyFirstCount ?? input.periodInsights.onlyFirst) >= 3 &&
    input.periodInsights.continuityPercent !== null
  ) {
    const count = input.periodInsights.activeOnlyFirstCount ?? input.periodInsights.onlyFirst;
    candidates.push({
      id: 'unit-period-halves',
      categoryLabel: 'Continuidade',
      metricHighlight: String(count),
      title: `${count} membros não retornaram na 2ª metade`,
      description: `Continuidade de ${input.periodInsights.continuityPercent}% entre a primeira e a segunda metade dos domingos completos.`,
      intent: input.periodInsights.continuityPercent < 70 ? 'warning' : 'info',
      icon: 'history_toggle_off',
      actionLabel: 'Ver quem parou',
      action: { type: 'sheet', sheet: 'period_only_first' },
    });
  }

  if (input.presentWithoutCallingCount >= 5) {
    candidates.push({
      id: 'unit-callings-opportunity',
      categoryLabel: 'Serviço',
      metricHighlight: String(input.presentWithoutCallingCount),
      title: `${input.presentWithoutCallingCount} participantes ativos sem chamado`,
      description: 'Membros frequentes no período disponíveis para oportunidades de serviço e designação.',
      intent: 'info',
      icon: 'assignment_ind',
      actionLabel: 'Ver disponíveis',
      action: { type: 'sheet', sheet: 'callings_unassigned' },
    });
  }

  if (input.pendingLocations > 0 && !input.hasPendingBannerAbove) {
    candidates.push({
      id: 'unit-coverage-pending',
      categoryLabel: 'Qualidade',
      metricHighlight: String(input.pendingLocations),
      title: `${input.pendingLocations} ${input.pendingLocations === 1 ? 'lançamento pendente' : 'lançamentos pendentes'} no período`,
      description: 'Registros incompletos podem distorcer a média observada e a comparação entre períodos.',
      intent: 'warning',
      icon: 'pending_actions',
      actionLabel: 'Revisar qualidade',
      action: { type: 'tab', tab: 'quality' },
    });
  }

  return candidates.slice(0, 3);
}

/**
 * Gera até 3 destaques determinísticos e verificáveis estritamente sobre o período selecionado na Estaca.
 * Situação atual de ministração fica concentrada em FollowUpNowCard.
 */
export function generateStakeInsights(
  analytics: StakeAnalyticsResult,
  options?: { hasPendingBannerAbove?: boolean }
): AnalyticalInsight[] {
  const candidates: AnalyticalInsight[] = [];
  const pending = Math.max(
    0,
    analytics.quality.expectedLocations - analytics.quality.recordedLocations
  );

  if (
    analytics.comparison.pairCount >= 2 &&
    analytics.comparison.percentChange !== null &&
    Math.abs(analytics.comparison.percentChange) >= 5 &&
    analytics.comparison.currentAverage !== null &&
    analytics.comparison.previousAverage !== null
  ) {
    const pct = analytics.comparison.percentChange;
    const isUp = pct > 0;
    candidates.push({
      id: 'stake-comparable-trend',
      categoryLabel: 'Tendência',
      metricHighlight: `${isUp ? '+' : ''}${pct}%`,
      title: isUp
        ? `Estaca cresceu ${pct}% em domingos comparáveis`
        : `Estaca caiu ${Math.abs(pct)}% em domingos comparáveis`,
      description: `Média comparável de ${Math.round(analytics.comparison.currentAverage)} ante ${Math.round(analytics.comparison.previousAverage)} em ${analytics.comparison.pairCount} domingos completos.`,
      intent: isUp ? 'success' : 'warning',
      icon: isUp ? 'trending_up' : 'trending_down',
    });
  }

  if (
    analytics.periodInsights &&
    analytics.periodInsights.firstDates.length + analytics.periodInsights.secondDates.length >= 4 &&
    analytics.periodInsights.onlyFirst >= 5 &&
    analytics.periodInsights.continuityPercent !== null
  ) {
    candidates.push({
      id: 'stake-period-halves',
      categoryLabel: 'Continuidade',
      metricHighlight: `${analytics.periodInsights.continuityPercent}%`,
      title: `Continuidade de ${analytics.periodInsights.continuityPercent}% entre as metades`,
      description: `${analytics.periodInsights.onlyFirst} membros participaram apenas da 1ª metade dos domingos completos do período.`,
      intent: analytics.periodInsights.continuityPercent < 70 ? 'warning' : 'info',
      icon: 'history_toggle_off',
      actionLabel: 'Ver detalhes',
      action: { type: 'tab', tab: 'frequency' },
    });
  }

  if (analytics.unitCallings.presentWithoutCallingCount >= 10) {
    const topUnits = [...analytics.unitCallings.byUnit]
      .filter((u) => u.presentWithoutCallingCount > 0)
      .sort((a, b) => b.presentWithoutCallingCount - a.presentWithoutCallingCount)
      .slice(0, 2)
      .map((u) => `${u.unitName} (${u.presentWithoutCallingCount})`);

    candidates.push({
      id: 'stake-callings-opportunity',
      categoryLabel: 'Serviço',
      metricHighlight: String(analytics.unitCallings.presentWithoutCallingCount),
      title: `${analytics.unitCallings.presentWithoutCallingCount} participantes ativos sem chamado`,
      description:
        topUnits.length > 0
          ? `Maior disponibilidade em: ${topUnits.join(' e ')}.`
          : 'Membros frequentes disponíveis para oportunidades de serviço nas unidades.',
      intent: 'info',
      icon: 'assignment_ind',
      actionLabel: 'Ver por unidade',
      action: { type: 'sheet', sheet: 'callings_unassigned' },
    });
  }

  if (pending > 0 && !options?.hasPendingBannerAbove) {
    candidates.push({
      id: 'stake-coverage-pending',
      categoryLabel: 'Qualidade',
      metricHighlight: String(pending),
      title: `${pending} ${pending === 1 ? 'lançamento pendente' : 'lançamentos pendentes'} nas unidades`,
      description:
        analytics.summary.incompleteSundaysCount > 0 && analytics.summary.completeAvg !== null
          ? `Em domingos completos, a média da Estaca é ${analytics.summary.completeAvg} (contra ${analytics.summary.avg} considerando domingos parciais).`
          : 'Existem domingos sem registro completo que reduzem a precisão da leitura consolidada.',
      intent: 'warning',
      icon: 'pending_actions',
      actionLabel: 'Ver qualidade',
      action: { type: 'tab', tab: 'quality' },
    });
  }

  return candidates.slice(0, 3);
}
