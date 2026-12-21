import type { User } from '../../types';
import { db } from '../../storage';
import { requireActiveStake } from '../stake-organizations';
import { getUserMissionaryPermissions } from '../stake-mission-coordination';
import type { MissionaryQualityMetrics } from './types';

/**
 * Calcula os indicadores de qualidade e acompanhamento para o Sumo Conselheiro e Líderes.
 * Avalia cobertura de reuniões, execução no mês, efetividade sobre ações avaliadas e estoque vivo
 * de pendências, sem atribuir notas espirituais a membros.
 */
export function getMissionaryQualityMetrics(
  stakeId: string,
  targetYear?: number,
  targetMonth?: number,
  user?: User | null
): MissionaryQualityMetrics {
  requireActiveStake(stakeId);

  const now = new Date();
  const year = targetYear || now.getFullYear();
  const month = targetMonth || (now.getMonth() + 1);

  const perms = getUserMissionaryPermissions(user || null, stakeId);
  const allUnits = db.getUnitsByStake(stakeId).filter(u => u.active !== false);

  const visibleUnits = perms.canEditAll
    ? allUnits
    : allUnits.filter(u => perms.editableUnitIds.includes(u.id));

  const allActions = db.getMissionaryActions(stakeId);
  const allStakeMeetings = db.getMissionaryCoordinationMeetings(stakeId);
  const draftMeetingIds = new Set(allStakeMeetings.filter(m => m.isDraft).map(m => m.id));
  const meetings = allStakeMeetings.filter(
    m => !m.isDraft && m.month === month && (m.date.startsWith(`${year}-`) || (m as any).year === year)
  );

  let totalMeetingsMonth = 0;
  let activeUnitsCount = 0;
  let totalPlannedActions = 0;
  let totalCompletedActions = 0;
  let totalPendingActions = 0;
  let monthNotCompletedCount = 0;
  let totalReviewedActions = 0;
  let achievedOutcomeCount = 0;
  let continuedOutcomeCount = 0;
  let needsAdjustmentCount = 0;
  let unassessedOutcomeCount = 0;
  let activePendingActionsTotal = 0;
  let overdueNotCompletedCount = 0;

  // Contabiliza total de ações revisadas nas reuniões finalizadas do período
  for (const m of meetings) {
    if (visibleUnits.some(u => u.id === m.unitId)) {
      const revCount = m.summarySnapshot?.actionsReviewed ?? (m.reviewedActionUpdates?.length || 0);
      totalReviewedActions += revCount;
    }
  }

  const unitSupportNeeds: Array<{ unitId: string; unitName: string; need: string; notes?: string }> = [];
  const unitSummaries: MissionaryQualityMetrics['unitSummaries'] = [];

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const periodMeetingIds = new Set(meetings.map(m => m.id));

  for (const unit of visibleUnits) {
    const unitMeetings = meetings.filter(m => m.unitId === unit.id);
    totalMeetingsMonth += unitMeetings.length;
    if (unitMeetings.length > 0) activeUnitsCount++;

    const unitActions = allActions.filter(a => {
      if (a.unitId !== unit.id) return false;
      if (a.meetingId) {
        return periodMeetingIds.has(a.meetingId);
      }
      return (a.dueDate || a.createdAt || '').startsWith(monthPrefix);
    });

    // Estoque vivo atual de pendências abertas da unidade (independente do mês selecionado, excluindo rascunhos)
    const unitLivePending = allActions.filter(a => {
      if (a.unitId !== unit.id) return false;
      if (a.meetingId && draftMeetingIds.has(a.meetingId)) return false;
      return (
        a.status === 'planned' ||
        a.status === 'in_progress' ||
        a.status === 'not_completed' ||
        a.status === 'unverified' ||
        (a.status as any) === 'nao_realizada'
      );
    });
    const unitNotCompletedLive = unitLivePending.filter(
      a => a.status === 'not_completed' || (a.status as any) === 'nao_realizada'
    ).length;

    activePendingActionsTotal += unitLivePending.length;
    overdueNotCompletedCount += unitNotCompletedLive;

    let uPlanned = 0;
    let uCompleted = 0;
    let uPending = 0;
    let uAchieved = 0;
    let uContinued = 0;
    let uNeedsAdj = 0;
    let uUnassessed = 0;

    for (const a of unitActions) {
      if (a.status === 'cancelled') {
        // Ações canceladas são descartadas de conclusões e pendências
        continue;
      }

      if (a.status === 'completed' || a.status === 'reviewed') {
        uCompleted++;
        totalCompletedActions++;
        if (a.outcome === 'achieved') {
          uAchieved++;
          achievedOutcomeCount++;
        } else if (a.outcome === 'needs_follow_up') {
          uContinued++;
          continuedOutcomeCount++;
        } else if (a.outcome === 'change_approach') {
          uNeedsAdj++;
          needsAdjustmentCount++;
        } else if (a.outcome === 'unassessed' || !a.outcome) {
          uUnassessed++;
          unassessedOutcomeCount++;
        }
      } else if (
        a.status === 'planned' ||
        a.status === 'in_progress' ||
        a.status === 'not_completed' ||
        a.status === 'unverified' ||
        (a.status as any) === 'nao_realizada'
      ) {
        uPending++;
        totalPendingActions++;
        if (a.status === 'not_completed' || (a.status as any) === 'nao_realizada') {
          monthNotCompletedCount++;
        }
      }
      uPlanned++;
      totalPlannedActions++;
    }

    // Coleta necessidades de apoio sinalizadas nas reuniões do mês
    for (const m of unitMeetings) {
      if (m.generalTopics?.stakeSupportNeeded === 'sim') {
        unitSupportNeeds.push({
          unitId: unit.id,
          unitName: unit.name,
          need: 'Apoio ou treinamento solicitado da Estaca',
          notes: m.generalTopics.stakeSupportNeededDetail || m.notes,
        });
      }
    }

    unitSummaries.push({
      unitId: unit.id,
      unitName: unit.name,
      totalMeetingsMonth: unitMeetings.length,
      actionsPlanned: uPlanned,
      actionsCompleted: uCompleted,
      actionsPending: uPending,
      achievedCount: uAchieved,
      continuedCount: uContinued,
      evaluatedCount: uAchieved + uContinued + uNeedsAdj,
      unassessedCount: uUnassessed,
      needsAdjustment: uNeedsAdj,
      activePendingTotal: unitLivePending.length,
      notCompletedCount: unitNotCompletedLive,
    });
  }

  // Ordena unidades priorizando atenção: Sem reuniões -> Requer atenção -> Sem metas -> Regulares
  const getSummaryTier = (u: MissionaryQualityMetrics['unitSummaries'][number]): number => {
    if (u.totalMeetingsMonth === 0) return 0;
    if (u.notCompletedCount > 0 || u.needsAdjustment > 0 || u.activePendingTotal > 5) return 1;
    if (u.actionsPlanned === 0) return 2;
    return 3;
  };

  unitSummaries.sort((a, b) => {
    const tierDiff = getSummaryTier(a) - getSummaryTier(b);
    if (tierDiff !== 0) return tierDiff;
    if (b.activePendingTotal !== a.activePendingTotal) {
      return b.activePendingTotal - a.activePendingTotal;
    }
    return a.unitName.localeCompare(b.unitName, 'pt-BR');
  });

  const evaluatedOutcomeCount =
    achievedOutcomeCount + continuedOutcomeCount + needsAdjustmentCount;

  return {
    year,
    month,
    totalMeetingsMonth,
    activeUnitsCount,
    totalUnitsCount: visibleUnits.length,
    totalPlannedActions,
    totalCompletedActions,
    totalPendingActions,
    monthNotCompletedCount,
    totalReviewedActions,
    evaluatedOutcomeCount,
    achievedOutcomeCount,
    continuedOutcomeCount,
    needsAdjustmentCount,
    unassessedOutcomeCount,
    activePendingActionsTotal,
    overdueNotCompletedCount,
    unitSupportNeeds,
    unitSummaries,
  };
}
