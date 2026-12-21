import { StakeCouncilMeeting } from '../types';
import { db } from '../storage';
import { requireActiveStake, listStakeOrganizations } from './stake-organizations';
import { listStakeCallings } from './stake-callings';
import { listStakeAssignments } from './stake-assignments';
import { listStakeCouncilMeetings } from './stake-council';
import { formatLocalDate } from '../utils/local-date';

export type StakeSummaryStore = Pick<
  typeof db,
  | 'getStake'
  | 'getStakeOrganizations'
  | 'getStakeOrganization'
  | 'saveStakeOrganization'
  | 'getUnit'
  | 'getMember'
  | 'getStakeCallings'
  | 'getStakeCalling'
  | 'saveStakeCalling'
  | 'getStakeAssignments'
  | 'getStakeAssignment'
  | 'saveStakeAssignment'
  | 'getStakeCouncilMeetings'
  | 'getStakeCouncilMeeting'
  | 'saveStakeCouncilMeeting'
>;

export interface StakeDashboardMetrics {
  activeOrganizationsCount: number;
  activeCallingsCount: number;
  activeAssignmentsCount: number;
  nextScheduledMeeting?: StakeCouncilMeeting;
}

/**
 * Obtém os indicadores consolidados do painel executivo do SUMO.
 * Executa todas as consultas de forma centralizada e pura na camada de serviço.
 */
export function getStakeDashboardMetrics(
  stakeId: string,
  store: StakeSummaryStore = db
): StakeDashboardMetrics {
  requireActiveStake(stakeId, store);

  const activeOrganizations = listStakeOrganizations(stakeId, { status: 'active' }, store);
  const activeCallings = listStakeCallings(stakeId, { status: 'active' }, store);
  const activeAssignments = listStakeAssignments(stakeId, { status: 'active' }, store);
  const scheduledMeetings = listStakeCouncilMeetings(stakeId, { status: 'scheduled' }, store);

  let nextScheduledMeeting: StakeCouncilMeeting | undefined;
  if (scheduledMeetings.length > 0) {
    const todayIso = formatLocalDate(new Date());
    const upcoming = scheduledMeetings
      .filter(m => m.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date));

    nextScheduledMeeting = upcoming.length > 0
      ? upcoming[0]
      : scheduledMeetings.slice().sort((a, b) => a.date.localeCompare(b.date))[0];
  }

  return {
    activeOrganizationsCount: activeOrganizations.length,
    activeCallingsCount: activeCallings.length,
    activeAssignmentsCount: activeAssignments.length,
    nextScheduledMeeting,
  };
}

/**
 * Formata a data ISO (AAAA-MM-DD) para exibição institucional (DD/MM/AAAA).
 */
export function formatMeetingDateDisplay(dateStr?: string): string {
  if (!dateStr) return 'Sem reuniões agendadas';
  const parts = dateStr.trim().split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  return dateStr;
}
