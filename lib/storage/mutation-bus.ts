import type {
  AttendanceRecord,
  AttendanceSession,
  ConferenceAssignment,
  ConferenceAttendance,
  StakeConferenceTransmissionUnit,
  Member,
  MissionaryCoordinationAction,
  MissionaryCoordinationMeeting,
  MissionaryCoordinationStatus,
  SacramentalMeetingRecord,
  Stake,
  StakeAssignment,
  StakeCalling,
  StakeConference,
  StakeConferenceSession,
  StakeCouncilMeeting,
  StakeCouncilRegularSchedule,
  StakeIndicatorSettings,
  StakeOrganization,
  StakeSpeakingAssignment,
  StakeSpeakingProgram,
  StakeSumoProfile,
  Unit,
  UnitCalling,
  UnitConference,
  UnitFamily,
  UnitGroup,
  UnitProfile,
  WelcomeMemberTemplates,
} from '../types';

export type StorageMutationEvent =
  | { type: 'save_stake'; stake: Stake }
  | { type: 'save_unit'; unit: Unit }
  | { type: 'save_unit_profile'; profile: UnitProfile }
  | { type: 'save_group'; group: UnitGroup }
  | {
      type: 'save_member';
      member: Member;
      isNew: boolean;
      previousUnitId?: string;
      missionaryFieldsOnly?: boolean;
    }
  | { type: 'save_family'; family: UnitFamily }
  | { type: 'delete_family'; id: string; unitId?: string }
  | { type: 'save_unit_calling'; calling: UnitCalling; scope: 'unit' | 'stake' }
  | { type: 'delete_unit_calling'; id: string }
  | {
      type: 'save_session';
      session: AttendanceSession;
      records: AttendanceRecord[];
      retroactivePermissionId?: string;
    }
  | { type: 'delete_session'; id: string; unitId?: string; sessionDate?: string; groupId?: string }
  | { type: 'save_sacramental_minute'; record: SacramentalMeetingRecord }
  | { type: 'delete_sacramental_minute'; id: string }
  | { type: 'save_welcome_templates'; templates: WelcomeMemberTemplates }
  | { type: 'save_stake_indicator_settings'; settings: StakeIndicatorSettings }
  | { type: 'save_unit_conference'; conference: UnitConference }
  | { type: 'delete_unit_conference'; id: string }
  | { type: 'save_missionary_status'; item: MissionaryCoordinationStatus }
  | { type: 'save_missionary_meeting'; item: MissionaryCoordinationMeeting }
  | { type: 'delete_missionary_meeting'; id: string }
  | { type: 'save_missionary_action'; item: MissionaryCoordinationAction }
  | { type: 'delete_missionary_action'; id: string }
  | { type: 'save_stake_council_meeting'; meeting: StakeCouncilMeeting }
  | { type: 'delete_stake_council_meeting'; id: string }
  | { type: 'save_stake_council_schedule'; schedule: StakeCouncilRegularSchedule }
  | { type: 'save_stake_speaking_program'; program: StakeSpeakingProgram }
  | { type: 'save_stake_speaking_assignment'; assignment: StakeSpeakingAssignment }
  | { type: 'delete_stake_speaking_assignments_for_program'; programId: string }
  | { type: 'save_stake_organization'; org: StakeOrganization }
  | { type: 'save_stake_calling'; calling: StakeCalling }
  | { type: 'save_stake_sumo_profile'; profile: StakeSumoProfile }
  | { type: 'save_stake_assignment'; assignment: StakeAssignment }
  | { type: 'save_stake_conference'; conference: StakeConference }
  | { type: 'delete_stake_conference'; id: string }
  | { type: 'save_stake_conference_session'; session: StakeConferenceSession }
  | { type: 'delete_stake_conference_session'; sessionId: string }
  | { type: 'save_conference_assignment'; assignment: ConferenceAssignment }
  | { type: 'delete_conference_assignment'; assignmentId: string }
  | { type: 'save_conference_attendance'; attendance: ConferenceAttendance }
  | {
      type: 'record_conference_attendance_batch';
      conferenceId: string;
      sessionId: string;
      batchOperationId: string;
      recordedByName: string;
      sectorLabel?: string;
      entries: Array<{
        clientOperationId: string;
        unitId: string;
        delta: number;
      }>;
    }
  | {
      type: 'save_stake_conference_transmission';
      conferenceId: string;
      transmissions: StakeConferenceTransmissionUnit[];
    };

type StorageMutationHandler = (event: StorageMutationEvent) => void;

let mutationHandler: StorageMutationHandler | null = null;
let suspendDepth = 0;

export function registerStorageMutationHandler(handler: StorageMutationHandler | null): void {
  mutationHandler = handler;
}

export function setMutationBusSuspended(suspended: boolean): void {
  if (suspended) {
    suspendDepth += 1;
  } else {
    suspendDepth = Math.max(0, suspendDepth - 1);
  }
}

export function isMutationBusSuspended(): boolean {
  return suspendDepth > 0;
}

export function emitStorageMutation(event: StorageMutationEvent): void {
  if (suspendDepth > 0 || !mutationHandler) {
    return;
  }
  try {
    mutationHandler(event);
  } catch (err) {
    console.error('Erro no handler de mutação de storage:', err);
  }
}
