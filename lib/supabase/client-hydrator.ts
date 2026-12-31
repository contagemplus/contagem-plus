import type { SupabaseClient } from '@supabase/supabase-js';
import type { DbData } from '@/lib/storage';
import { db } from '@/lib/storage';
import type {
  AttendanceRecord,
  AttendanceSession,
  ConferenceAssignment,
  ConferenceAttendance,
  ConferenceAttendanceEntry,
  CouncilCallingAction,
  CouncilMeetingScheduleItem,
  CouncilMeetingTopicItem,
  FamilyMemberLink,
  FamilyRole,
  Member,
  MissionaryCoordinationAction,
  MissionaryCoordinationMeeting,
  MissionaryCoordinationStatus,
  MissionaryCoordinationWeekStatus,
  MissionaryGeneralTopics,
  MissionaryMeetingParticipant,
  MissionaryPersonDiscussion,
  RetroactivePermission,
  SacramentalMeetingRecord,
  Stake,
  StakeAssignment,
  StakeCalling,
  StakeConference,
  StakeConferenceSession,
  StakeConferenceTransmissionUnit,
  StakeCouncilMeeting,
  StakeCouncilRegularSchedule,
  StakeIndicatorSettings,
  StakeOrganization,
  StakeScheduleTopic,
  StakeSpeakingAssignment,
  StakeSpeakingProgram,
  StakeSumoProfile,
  StakeSumoResponsibility,
  Unit,
  UnitCalling,
  UnitConference,
  UnitFamily,
  UnitGroup,
  UnitMeeting,
  UnitProfile,
  UnitType,
  User,
  UserAccount,
  UserAccountPermissions,
  UserInvite,
  WelcomeMemberTemplates,
} from '@/lib/types';
import {
  SacramentalMinutesService,
  WelcomeMemberTemplatesService,
} from '@/lib/services/sacramental-minutes';
import { normalizeAddressJson, normalizeIsoDate } from '@/lib/repositories/mappers';
import { createSupabaseBrowserClient } from './browser';

export interface SupabaseHydrationSession {
  userId: string;
  username: string;
  email?: string | null;
  role: 'estaca' | 'unidade';
  stakeId: string;
  unitId?: string | null;
  accessMode?: 'geral' | 'restrito';
  unitAccessScope?: 'full' | 'missionary_coordination' | null;
  unitFullAccess?: boolean;
  delegatedUnitIds?: string[];
  callingTitle?: string | null;
  memberName?: string | null;
  permissionsOverride?: {
    modules?: {
      conselho?: Record<string, UserAccountPermissions['modules']['conselho'][string]>;
      gestao?: Record<string, UserAccountPermissions['modules']['gestao'][string]>;
    };
    highCouncilUnitScope?: 'assigned_unit' | 'all_units';
    highCouncilMissionaryScope?: 'assigned_unit' | 'all_units';
  } | null;
}

export type SupabaseHydrationResult =
  | { ok: true; fromCache: boolean }
  | { ok: false; error: string };

interface StakeRowRaw {
  id: string;
  name: string;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

interface UnitRowRaw {
  id: string;
  stake_id: string;
  name: string;
  active: boolean;
}

interface UnitGroupRowRaw {
  id: string;
  stake_id: string;
  responsible_unit_id: string;
  name: string;
  day_of_week: string | null;
  meeting_time: string | null;
  location: string | null;
  location_details: UnitGroup['locationDetails'] | null;
  online_url: string | null;
  status: 'active' | 'inactive';
  inactivated_at: string | null;
  created_at: string;
  updated_at: string;
}

interface UnitProfileRowRaw {
  unit_id: string;
  stake_id: string;
  unit_type: UnitType;
  parent_unit_name: string | null;
  location: UnitProfile['location'] | null;
  sacrament_meeting: Partial<UnitProfile['sacramentMeeting']> | null;
  missionary_coordination: UnitProfile['missionaryCoordination'] | null;
  other_meetings: UnitMeeting[] | null;
  social_links: UnitProfile['socialLinks'] | null;
  updated_at: string;
}

interface MemberRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  assigned_group_id: string | null;
  full_name: string;
  gender: 'M' | 'F';
  birth_date: string | null;
  birth_day: number | null;
  birth_month: number | null;
  birth_year: number | null;
  age_range: Member['ageRange'] | null;
  address: Member['address'] | string | null;
  adult_organization_manual: Member['adultOrganizationManual'] | null;
  attendance_group: Member['attendanceGroup'] | null;
  phone: string | null;
  contact_availability: string | null;
  participates_in_attendance: boolean;
  is_friend_of_church: boolean;
  baptism_date: string | null;
  member_status: 'amigo_da_igreja' | 'novo_membro' | 'membro';
  friend_info: Member['friendInfo'] | null;
  ministration_notes: string | null;
  has_aaronic_priesthood: boolean;
  aaronic_priesthood_date: string | null;
  covenant_progress: Member['covenantProgress'] | null;
  created_at: string;
  updated_at: string;
}

interface AttendanceSessionRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  group_id: string | null;
  session_date: string;
  visitors_count: number;
  identified_visitor_ids: string[] | null;
  numeric_count: number | null;
  online_count: number | null;
  no_sacrament: boolean;
  is_stake_conference: boolean;
  status: 'completed' | 'no_meeting' | 'not_recorded';
  justification_reason: string | null;
  notes: string | null;
  call_list_count_at_meeting: number | null;
  roster_snapshot: string[] | null;
  version?: number;
  created_at: string;
  updated_at: string;
}

interface AttendanceRecordRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  session_id: string;
  member_id: string;
  present: boolean;
  member_name_snapshot: string;
  member_gender_snapshot: 'M' | 'F' | null;
  member_birth_year_snapshot: number | null;
  member_birth_month_snapshot: number | null;
  member_adult_organization_snapshot: 'elders_quorum' | 'relief_society' | null;
  attendance_group_snapshot: AttendanceRecord['attendanceGroupSnapshot'] | null;
}

interface UnitFamilyRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  leader_member_id: string | null;
  name: string;
  created_at: string;
  updated_at: string;
}

interface UnitFamilyMemberRowRaw {
  family_id: string;
  member_id: string;
  role: FamilyRole;
  added_at: string;
}

interface UnitCallingRowRaw {
  id: string;
  stake_id: string;
  unit_id: string | null;
  member_id: string | null;
  scope: 'unit' | 'stake';
  organization: string;
  subtopic: string | null;
  title: string;
  member_name: string | null;
  member_unit_id: string | null;
  member_unit_name: string | null;
  date_assigned: string | null;
  display_order: number | null;
  is_custom: boolean | null;
  same_as_bispo: boolean | null;
  designation: string | null;
  created_at: string;
  updated_at: string;
}

interface StakeIndicatorSettingsRowRaw {
  stake_id: string;
  settings: Record<string, unknown> | null;
  updated_at: string;
}

interface UserProfileRowRaw {
  id: string;
  stake_id: string;
  unit_id: string | null;
  member_id: string | null;
  username: string;
  email: string;
  role: 'estaca' | 'unidade';
  calling_title: string | null;
  access_mode: 'geral' | 'restrito';
  unit_access_scope: 'full' | 'missionary_coordination' | null;
  unit_full_access: boolean;
  permissions_override?: {
    modules?: {
      conselho?: Record<string, UserAccountPermissions['modules']['conselho'][string]>;
      gestao?: Record<string, UserAccountPermissions['modules']['gestao'][string]>;
    };
    highCouncilUnitScope?: 'assigned_unit' | 'all_units';
    highCouncilMissionaryScope?: 'assigned_unit' | 'all_units';
  } | null;
  status: 'pending' | 'active' | 'inactive';
  is_system_admin?: boolean;
  created_at: string;
  updated_at: string;
}

interface UserUnitDelegationRowRaw {
  user_id?: string;
  unit_id: string;
}

interface UserInviteRowRaw {
  id: string;
  stake_id: string;
  profile_id: string;
  expires_at: string;
  status: 'Pendente' | 'Utilizado' | 'Expirado' | 'Cancelado';
  used_at: string | null;
  created_at: string;
}

interface SacramentalMinuteRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  group_id: string | null;
  meeting_date: string;
  content: Record<string, unknown> | null;
  version: number;
  created_at: string;
  updated_at: string;
}

interface WelcomeTemplateRowRaw {
  unit_id: string;
  stake_id: string;
  templates: WelcomeMemberTemplates | Record<string, unknown> | null;
  updated_at: string;
}

interface UnitConferenceRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  conference_date: string;
  payload: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

interface MissionaryStatusRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  month: number;
  year: number;
  week1: boolean;
  week2: boolean;
  week3: boolean;
  week4: boolean;
  week5: boolean;
  week6: boolean;
  updated_at: string;
}

interface MissionaryMeetingRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  meeting_date: string;
  month: number;
  week_number: number;
  format: 'presencial' | 'online';
  is_draft: boolean;
  participants: MissionaryMeetingParticipant[] | null;
  reviewed_action_updates: MissionaryCoordinationMeeting['reviewedActionUpdates'] | null;
  discussions: MissionaryPersonDiscussion[] | null;
  general_topics: MissionaryGeneralTopics | null;
  new_action_item_ids: string[] | null;
  summary_snapshot: MissionaryCoordinationMeeting['summarySnapshot'] | null;
  created_by_user_id: string | null;
  created_at: string;
  updated_at: string;
}

interface MissionaryActionRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  meeting_id: string | null;
  what: string;
  who: string | null;
  who_id: string | null;
  how: string | null;
  when_text: string | null;
  due_date: string | null;
  who_follows_up: string | null;
  related_person_id: string | null;
  related_category: 'amigo' | 'novo_membro' | 'retornando' | 'geral';
  status: 'pendente' | 'em_andamento' | 'concluido' | 'cancelado';
  outcome: string | null;
  created_at: string;
  updated_at: string;
}

interface StakeCouncilScheduleRowRaw {
  stake_id: string;
  items: CouncilMeetingScheduleItem[] | null;
  default_online_url: string | null;
  updated_at: string;
}

interface StakeCouncilMeetingRowRaw {
  id: string;
  stake_id: string;
  meeting_date: string;
  meeting_time: string | null;
  location: string | null;
  online_url: string | null;
  meeting_format: 'presencial' | 'online' | 'hibrida' | null;
  status: 'agendada' | 'realizada' | 'cancelada';
  attendee_member_ids: string[] | null;
  minute_topics: CouncilMeetingTopicItem[] | null;
  callings_sustained: CouncilCallingAction[] | null;
  callings_released: CouncilCallingAction[] | null;
  presided_by: string | null;
  conducted_by: string | null;
  created_at: string;
  updated_at: string;
}

interface StakeSpeakingProgramRowRaw {
  id: string;
  stake_id: string;
  program_date: string;
  status: 'draft' | 'published' | 'completed';
  topics: StakeScheduleTopic[] | null;
  special_type: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

interface StakeSpeakingAssignmentRowRaw {
  id: string;
  stake_id: string;
  program_id: string;
  responsible_unit_id: string | null;
  group_id: string | null;
  speaker_leader_id: string | null;
  speaker_member_id: string | null;
  speaker_name: string | null;
  status: 'pending' | 'confirmed' | 'completed' | 'replaced';
  is_ward_conference: boolean;
  created_at: string;
  updated_at: string;
}

interface StakeOrganizationRowRaw {
  id: string;
  stake_id: string;
  name: string;
  org_type: string;
  status: 'active' | 'inactive';
  display_order: number;
  created_at: string;
  updated_at: string;
}

interface StakeCallingRowRaw {
  id: string;
  stake_id: string;
  organization_id: string | null;
  member_id: string | null;
  title: string;
  status: 'active' | 'released';
  sustained_at: string | null;
  released_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface StakeSumoProfileRowRaw {
  id: string;
  stake_id: string;
  member_id: string | null;
  unit_id: string | null;
  responsibilities: StakeSumoResponsibility[] | null;
  is_auditor: boolean;
  report_sunday: number | null;
  support_date: string | null;
  quorum_type: string | null;
  stake_leader_id: string | null;
  created_at: string;
  updated_at: string;
}

interface StakeAssignmentRowRaw {
  id: string;
  stake_id: string;
  member_id: string | null;
  title: string;
  responsibility_type: string | null;
  related_unit_ids: string[] | null;
  related_organization_id: string | null;
  start_date: string | null;
  end_date: string | null;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

interface StakeConferenceRowRaw {
  id: string;
  stake_id: string;
  title: string;
  conference_year: number;
  conference_month: number;
  semester: number | null;
  unit_colors: Record<string, string> | null;
  transmissions?: unknown;
  status: 'draft' | 'active' | 'completed' | 'archived';
  created_at: string;
  updated_at: string;
}

interface StakeConferenceSessionRowRaw {
  id: string;
  stake_id: string;
  conference_id: string;
  session_type: StakeConferenceSession['type'];
  title: string;
  session_date: string;
  start_time: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

interface ConferencePayloadRowRaw {
  id: string;
  stake_id: string;
  conference_id: string;
  unit_id: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

interface ConferenceAttendanceEntryRowRaw {
  id: string;
  stake_id: string;
  conference_id: string;
  session_id: string;
  unit_id: string | null;
  is_visitors: boolean;
  recorded_by_user_id: string | null;
  recorded_by_name: string | null;
  sector_label: string | null;
  delta: number;
  client_operation_id: string;
  batch_operation_id: string;
  created_at: string;
  updated_at: string;
}

interface RetroactivePermissionRowRaw {
  id: string;
  stake_id: string;
  unit_id: string;
  target_sunday: string;
  reason: string | null;
  status: 'active' | 'used' | 'expired' | 'revoked';
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

export interface SupabaseHydrationRows {
  stakes: StakeRowRaw[];
  units: UnitRowRaw[];
  groups?: UnitGroupRowRaw[];
  unitProfiles?: UnitProfileRowRaw[];
  members?: MemberRowRaw[];
  sessions?: AttendanceSessionRowRaw[];
  records?: AttendanceRecordRowRaw[];
  families?: UnitFamilyRowRaw[];
  familyMembers?: UnitFamilyMemberRowRaw[];
  callings?: UnitCallingRowRaw[];
  indicatorSettings?: StakeIndicatorSettingsRowRaw[];
  userProfiles?: UserProfileRowRaw[];
  userDelegations?: Array<{ user_id: string; unit_id: string }>;
  userInvites?: UserInviteRowRaw[];
  delegatedUnitIds?: string[];
  unitConferences?: UnitConferenceRowRaw[];
  missionaryStatuses?: MissionaryStatusRowRaw[];
  missionaryMeetings?: MissionaryMeetingRowRaw[];
  missionaryActions?: MissionaryActionRowRaw[];
  councilSchedules?: StakeCouncilScheduleRowRaw[];
  councilMeetings?: StakeCouncilMeetingRowRaw[];
  speakingPrograms?: StakeSpeakingProgramRowRaw[];
  speakingAssignments?: StakeSpeakingAssignmentRowRaw[];
  stakeOrganizations?: StakeOrganizationRowRaw[];
  stakeCallings?: StakeCallingRowRaw[];
  stakeSumoProfiles?: StakeSumoProfileRowRaw[];
  stakeAssignments?: StakeAssignmentRowRaw[];
  stakeConferences?: StakeConferenceRowRaw[];
  stakeConferenceSessions?: StakeConferenceSessionRowRaw[];
  conferenceAssignments?: ConferencePayloadRowRaw[];
  conferenceAttendances?: ConferencePayloadRowRaw[];
  conferenceAttendanceEntries?: ConferenceAttendanceEntryRowRaw[];
  retroactivePermissions?: RetroactivePermissionRowRaw[];
}

const STAKE_COLUMNS = 'id, name, status, created_at, updated_at';
const UNIT_COLUMNS = 'id, stake_id, name, active';
const UNIT_GROUP_COLUMNS =
  'id, stake_id, responsible_unit_id, name, day_of_week, meeting_time, location, location_details, online_url, status, inactivated_at, created_at, updated_at';
const UNIT_PROFILE_COLUMNS =
  'unit_id, stake_id, unit_type, parent_unit_name, location, sacrament_meeting, missionary_coordination, other_meetings, social_links, updated_at';
const MEMBER_COLUMNS =
  'id, stake_id, unit_id, assigned_group_id, full_name, gender, birth_date, birth_day, birth_month, birth_year, age_range, address, adult_organization_manual, attendance_group, phone, contact_availability, participates_in_attendance, is_friend_of_church, baptism_date, member_status, friend_info, ministration_notes, has_aaronic_priesthood, aaronic_priesthood_date, covenant_progress, created_at, updated_at';
const ATTENDANCE_SESSION_COLUMNS =
  'id, stake_id, unit_id, group_id, session_date, visitors_count, identified_visitor_ids, numeric_count, online_count, no_sacrament, is_stake_conference, status, justification_reason, notes, call_list_count_at_meeting, roster_snapshot, version, created_at, updated_at';
const ATTENDANCE_RECORD_COLUMNS =
  'id, stake_id, unit_id, session_id, member_id, present, member_name_snapshot, member_gender_snapshot, member_birth_year_snapshot, member_birth_month_snapshot, member_adult_organization_snapshot, attendance_group_snapshot';
const UNIT_FAMILY_COLUMNS = 'id, stake_id, unit_id, leader_member_id, name, created_at, updated_at';
const UNIT_FAMILY_MEMBER_COLUMNS = 'family_id, member_id, role, added_at';
const UNIT_CALLING_COLUMNS =
  'id, stake_id, unit_id, member_id, scope, organization, subtopic, title, member_name, member_unit_id, member_unit_name, date_assigned, display_order, is_custom, same_as_bispo, designation, created_at, updated_at';
const STAKE_INDICATOR_SETTINGS_COLUMNS = 'stake_id, settings, updated_at';
const USER_PROFILE_COLUMNS =
  'id, stake_id, unit_id, member_id, username, email, role, calling_title, access_mode, unit_access_scope, unit_full_access, permissions_override, status, is_system_admin, created_at, updated_at';
const USER_UNIT_DELEGATION_COLUMNS = 'user_id, unit_id';
const USER_INVITE_COLUMNS = 'id, stake_id, profile_id, expires_at, status, used_at, created_at';
const SACRAMENTAL_MINUTE_COLUMNS =
  'id, stake_id, unit_id, group_id, meeting_date, content, version, created_at, updated_at';
const WELCOME_TEMPLATE_COLUMNS = 'unit_id, stake_id, templates, updated_at';
const UNIT_CONFERENCE_COLUMNS =
  'id, stake_id, unit_id, conference_date, payload, created_at, updated_at';
const MISSIONARY_STATUS_COLUMNS =
  'id, stake_id, unit_id, month, year, week1, week2, week3, week4, week5, week6, updated_at';
const MISSIONARY_MEETING_COLUMNS =
  'id, stake_id, unit_id, meeting_date, month, week_number, format, is_draft, participants, reviewed_action_updates, discussions, general_topics, new_action_item_ids, summary_snapshot, created_by_user_id, created_at, updated_at';
const MISSIONARY_ACTION_COLUMNS =
  'id, stake_id, unit_id, meeting_id, what, who, who_id, how, when_text, due_date, who_follows_up, related_person_id, related_category, status, outcome, created_at, updated_at';
const STAKE_COUNCIL_SCHEDULE_COLUMNS = 'stake_id, items, default_online_url, updated_at';
const STAKE_COUNCIL_MEETING_COLUMNS =
  'id, stake_id, meeting_date, meeting_time, location, online_url, meeting_format, status, attendee_member_ids, minute_topics, callings_sustained, callings_released, presided_by, conducted_by, created_at, updated_at';
const STAKE_SPEAKING_PROGRAM_COLUMNS =
  'id, stake_id, program_date, status, topics, special_type, published_at, created_at, updated_at';
const STAKE_SPEAKING_ASSIGNMENT_COLUMNS =
  'id, stake_id, program_id, responsible_unit_id, group_id, speaker_leader_id, speaker_member_id, speaker_name, status, is_ward_conference, created_at, updated_at';
const STAKE_ORGANIZATION_COLUMNS =
  'id, stake_id, name, org_type, status, display_order, created_at, updated_at';
const STAKE_CALLING_COLUMNS =
  'id, stake_id, organization_id, member_id, title, status, sustained_at, released_at, notes, created_at, updated_at';
const STAKE_SUMO_PROFILE_COLUMNS =
  'id, stake_id, member_id, unit_id, responsibilities, is_auditor, report_sunday, support_date, quorum_type, stake_leader_id, created_at, updated_at';
const STAKE_ASSIGNMENT_COLUMNS =
  'id, stake_id, member_id, title, responsibility_type, related_unit_ids, related_organization_id, start_date, end_date, status, created_at, updated_at';
const STAKE_CONFERENCE_COLUMNS =
  'id, stake_id, title, conference_year, conference_month, semester, unit_colors, transmissions, status, created_at, updated_at';
const STAKE_CONFERENCE_SESSION_COLUMNS =
  'id, stake_id, conference_id, session_type, title, session_date, start_time, payload, created_at, updated_at';
const CONFERENCE_PAYLOAD_COLUMNS = 'id, stake_id, conference_id, unit_id, payload, created_at, updated_at';
const CONFERENCE_ATTENDANCE_ENTRY_COLUMNS =
  'id, stake_id, conference_id, session_id, unit_id, is_visitors, recorded_by_user_id, recorded_by_name, sector_label, delta, client_operation_id, batch_operation_id, created_at, updated_at';
const RETROACTIVE_PERMISSION_COLUMNS =
  'id, stake_id, unit_id, target_sunday, reason, status, expires_at, used_at, created_at';
const CONFERENCE_VISITORS_UNIT_KEY = '__conference_visitors__';

function mapConferenceTransmissionsFromRaw(
  raw: unknown,
  conferenceId: string,
  nowIso: string
): StakeConferenceTransmissionUnit[] {
  if (!Array.isArray(raw)) return [];
  const result: StakeConferenceTransmissionUnit[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const unitId = typeof obj.unitId === 'string' ? obj.unitId.trim() : '';
    if (!unitId) continue;
    result.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `conf_trans_${conferenceId}_${unitId}`,
      conferenceId,
      sessionId: typeof obj.sessionId === 'string' ? obj.sessionId : undefined,
      unitId,
      isTransmission: Boolean(obj.isTransmission),
      responsibleLeaderId:
        typeof obj.responsibleLeaderId === 'string' ? obj.responsibleLeaderId : undefined,
      responsibleLeaderName:
        typeof obj.responsibleLeaderName === 'string' ? obj.responsibleLeaderName : undefined,
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : nowIso,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : nowIso,
    });
  }
  return result;
}

function mapConferenceAttendanceEntryRow(
  row: ConferenceAttendanceEntryRowRaw,
  nowIso: string
): ConferenceAttendanceEntry {
  return {
    id: row.id,
    stakeId: row.stake_id,
    conferenceId: row.conference_id,
    sessionId: row.session_id,
    unitId: row.is_visitors || !row.unit_id ? CONFERENCE_VISITORS_UNIT_KEY : row.unit_id,
    isVisitors: Boolean(row.is_visitors),
    recordedByUserId: row.recorded_by_user_id || undefined,
    recordedByName: row.recorded_by_name || 'Líder da Estaca',
    sectorLabel: row.sector_label || undefined,
    delta: Number(row.delta || 0),
    clientOperationId: row.client_operation_id,
    batchOperationId: row.batch_operation_id,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  };
}

function mapWeekBoolean(completed: boolean): MissionaryCoordinationWeekStatus {
  return completed ? 'completed' : 'not_informed';
}

function mapActionStatusFromDb(
  status: MissionaryActionRowRaw['status']
): MissionaryCoordinationAction['status'] {
  if (status === 'em_andamento') return 'in_progress';
  if (status === 'concluido') return 'completed';
  if (status === 'cancelado') return 'cancelled';
  return 'planned';
}

function mapCouncilStatusFromDb(
  status: StakeCouncilMeetingRowRaw['status']
): StakeCouncilMeeting['status'] {
  if (status === 'realizada') return 'completed';
  if (status === 'cancelada') return 'canceled';
  return 'scheduled';
}

function mapSpeakingAssignmentStatusFromDb(
  status: StakeSpeakingAssignmentRowRaw['status']
): StakeSpeakingAssignment['status'] {
  if (status === 'completed') return 'completed';
  if (status === 'replaced') return 'canceled';
  return 'scheduled';
}

function mapStakeConferenceStatusFromDb(
  status: StakeConferenceRowRaw['status']
): StakeConference['status'] {
  if (status === 'active') return 'scheduled';
  if (status === 'completed') return 'completed';
  if (status === 'archived') return 'canceled';
  return 'draft';
}

function formatIsoDateToBr(iso?: string | null): string | undefined {
  const normalized = normalizeIsoDate(iso);
  if (!normalized) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (!match) return undefined;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function buildEmptyPermissions(
  accessMode: 'geral' | 'restrito',
  unitFullAccess: boolean,
  unitAccessScope?: 'full' | 'missionary_coordination' | null
): UserAccountPermissions {
  return {
    accessMode,
    modules: {
      conselho: {},
      gestao: {},
    },
    unitFullAccess,
    ...(unitAccessScope ? { unitAccessScope } : {}),
  };
}

function defaultCallingTitleForRole(
  role: 'estaca' | 'unidade',
  accessMode: 'geral' | 'restrito'
): string {
  if (role === 'estaca') {
    return accessMode === 'geral' ? 'Presidente da Estaca' : 'Sumo Conselheiro';
  }
  return 'Bispo';
}

export function buildDbDataFromSupabaseRows(
  session: SupabaseHydrationSession,
  rows: SupabaseHydrationRows
): DbData {
  const nowIso = new Date().toISOString();

  const stakes: Stake[] = (rows.stakes || []).map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const units: Unit[] = (rows.units || []).map((row) => ({
    id: row.id,
    name: row.name,
    active: row.active,
    stakeId: row.stake_id,
  }));

  const unitNameById = new Map<string, string>();
  for (const unit of units) {
    unitNameById.set(unit.id, unit.name);
  }

  const groups: UnitGroup[] = (rows.groups || []).map((row) => ({
    id: row.id,
    name: row.name,
    responsibleUnitId: row.responsible_unit_id,
    dayOfWeek: row.day_of_week || '',
    time: row.meeting_time || '',
    location: row.location || '',
    locationDetails: row.location_details || undefined,
    onlineUrl: row.online_url || undefined,
    status: row.status,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
    inactivatedAt: row.inactivated_at || undefined,
  }));

  const unitProfiles: UnitProfile[] = (rows.unitProfiles || []).map((row) => {
    const meeting = row.sacrament_meeting || {};
    return {
      unitId: row.unit_id,
      unitType: row.unit_type,
      parentUnitName: row.parent_unit_name || undefined,
      location: row.location && typeof row.location === 'object' ? row.location : {},
      sacramentMeeting: {
        dayOfWeek: typeof meeting.dayOfWeek === 'string' ? meeting.dayOfWeek : 'Domingo',
        time: typeof meeting.time === 'string' ? meeting.time : '',
        location: typeof meeting.location === 'string' ? meeting.location : undefined,
        onlineUrl: typeof meeting.onlineUrl === 'string' ? meeting.onlineUrl : undefined,
      },
      missionaryCoordination:
        row.missionary_coordination && typeof row.missionary_coordination === 'object'
          ? row.missionary_coordination
          : undefined,
      otherMeetings: Array.isArray(row.other_meetings) ? row.other_meetings : [],
      socialLinks:
        row.social_links && typeof row.social_links === 'object' ? row.social_links : undefined,
      leadership: [],
      updatedAt: row.updated_at || nowIso,
    };
  });

  const members: Member[] = (rows.members || []).map((row) => ({
    id: row.id,
    unitId: row.unit_id,
    assignedGroupId: row.assigned_group_id || undefined,
    fullName: row.full_name,
    gender: row.gender,
    birthDate: normalizeIsoDate(row.birth_date) || undefined,
    birthDay: row.birth_day,
    birthMonth: row.birth_month,
    birthYear: row.birth_year,
    ageRange: row.age_range || undefined,
    address: normalizeAddressJson(row.address),
    adultOrganizationManual: row.adult_organization_manual || null,
    attendanceGroup: row.attendance_group || undefined,
    phone: row.phone || undefined,
    contactAvailability: row.contact_availability || undefined,
    participatesInAttendance: row.participates_in_attendance,
    isFriendOfChurch: row.is_friend_of_church,
    baptismDate: normalizeIsoDate(row.baptism_date) || undefined,
    memberStatus: row.member_status,
    friendInfo: row.friend_info || undefined,
    ministrationNotes: row.ministration_notes || undefined,
    hasAaronicPriesthood: row.has_aaronic_priesthood,
    aaronicPriesthoodDate: normalizeIsoDate(row.aaronic_priesthood_date) || undefined,
    covenantProgress: row.covenant_progress || undefined,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const sessions: AttendanceSession[] = (rows.sessions || []).map((row) => ({
    id: row.id,
    unitId: row.unit_id,
    groupId: row.group_id || undefined,
    sessionDate: normalizeIsoDate(row.session_date) || '',
    visitorsCount: Number(row.visitors_count || 0),
    identifiedVisitorIds: Array.isArray(row.identified_visitor_ids)
      ? row.identified_visitor_ids
      : [],
    numericCount: row.numeric_count ?? undefined,
    onlineCount: row.online_count ?? undefined,
    noSacrament: row.no_sacrament,
    isStakeConference: row.is_stake_conference,
    status: row.status,
    justificationReason: row.justification_reason || undefined,
    notes: row.notes || undefined,
    callListCountAtMeeting: row.call_list_count_at_meeting ?? undefined,
    rosterSnapshot: Array.isArray(row.roster_snapshot) ? row.roster_snapshot : [],
    _version: typeof row.version === 'number' && row.version >= 1 ? row.version : undefined,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const records: AttendanceRecord[] = (rows.records || []).map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    memberId: row.member_id,
    present: row.present,
    memberNameSnapshot: row.member_name_snapshot,
    memberGenderSnapshot: row.member_gender_snapshot || undefined,
    memberBirthYearSnapshot: row.member_birth_year_snapshot ?? null,
    memberBirthMonthSnapshot: row.member_birth_month_snapshot ?? null,
    memberAdultOrganizationSnapshot: row.member_adult_organization_snapshot ?? null,
    attendanceGroupSnapshot: row.attendance_group_snapshot || undefined,
  }));

  const familyMembersByFamilyId = new Map<string, FamilyMemberLink[]>();
  for (const link of rows.familyMembers || []) {
    const list = familyMembersByFamilyId.get(link.family_id) || [];
    list.push({
      memberId: link.member_id,
      role: link.role,
      addedAt: link.added_at || undefined,
    });
    familyMembersByFamilyId.set(link.family_id, list);
  }

  const families: UnitFamily[] = (rows.families || []).map((row) => ({
    id: row.id,
    unitId: row.unit_id,
    name: row.name,
    leaderMemberId: row.leader_member_id || undefined,
    members: familyMembersByFamilyId.get(row.id) || [],
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const unitCallings: UnitCalling[] = [];
  const stakeLeadershipCallings: UnitCalling[] = [];
  for (const row of rows.callings || []) {
    const mapped: UnitCalling = {
      id: row.id,
      unitId: row.scope === 'unit' ? row.unit_id || '' : row.stake_id,
      organization: row.organization,
      subtopic: row.subtopic || undefined,
      title: row.title,
      memberId: row.member_id || undefined,
      memberName: row.member_name || undefined,
      memberUnitId: row.member_unit_id || undefined,
      memberUnitName: row.member_unit_name || undefined,
      dateAssigned: normalizeIsoDate(row.date_assigned) || undefined,
      order: row.display_order ?? undefined,
      isCustom: Boolean(row.is_custom),
      sameAsBispo: Boolean(row.same_as_bispo),
      designation: row.designation || undefined,
      createdAt: row.created_at || nowIso,
      updatedAt: row.updated_at || nowIso,
    };
    if (row.scope === 'stake') {
      stakeLeadershipCallings.push(mapped);
    } else {
      unitCallings.push(mapped);
    }
  }

  const stakeIndicatorSettings: StakeIndicatorSettings[] = (rows.indicatorSettings || []).map(
    (row) => {
      const settingsObj = row.settings && typeof row.settings === 'object' ? row.settings : {};
      const rawWindow = Number(settingsObj.activityMeetingsWindow);
      return {
        stakeId: row.stake_id,
        activityMeetingsWindow: Number.isFinite(rawWindow) && rawWindow > 0 ? rawWindow : 12,
        updatedAt: row.updated_at || nowIso,
      };
    }
  );

  const usersById = new Map<string, User>();
  const accountsById = new Map<string, UserAccount>();
  const membersById = new Map<string, Member>();
  for (const m of members) {
    membersById.set(m.id, m);
  }
  const sumoByMemberId = new Map<string, StakeSumoProfileRowRaw>();
  for (const sp of rows.stakeSumoProfiles || []) {
    if (sp.member_id) sumoByMemberId.set(sp.member_id, sp);
  }
  const delegatedUnitsByUserId = new Map<string, string[]>();
  for (const d of rows.userDelegations || []) {
    if (!d.user_id || !d.unit_id) continue;
    const list = delegatedUnitsByUserId.get(d.user_id) || [];
    if (!list.includes(d.unit_id)) list.push(d.unit_id);
    delegatedUnitsByUserId.set(d.user_id, list);
  }
  const delegatedUnitIds =
    rows.delegatedUnitIds ??
    delegatedUnitsByUserId.get(session.userId) ??
    session.delegatedUnitIds ??
    [];
  const firstDelegatedUnitId = delegatedUnitIds[0];
  const sessionAccessMode =
    session.accessMode ?? (session.role === 'estaca' ? 'geral' : 'restrito');

  for (const profile of rows.userProfiles || []) {
    if (profile.status === 'active') {
      usersById.set(profile.id, {
        id: profile.id,
        username: profile.username,
        role: profile.role,
        stakeId: profile.stake_id,
        unitId: profile.unit_id || undefined,
      });
    }

    const linkedMember = profile.member_id ? membersById.get(profile.member_id) : undefined;
    const linkedSumo = profile.member_id ? sumoByMemberId.get(profile.member_id) : undefined;
    const profileDelegatedUnits = delegatedUnitsByUserId.get(profile.id) || (
      profile.id === session.userId ? delegatedUnitIds : []
    );
    const resolvedResponsibleUnitId =
      linkedSumo?.unit_id || profileDelegatedUnits[0] || undefined;
    const isHighCouncilAccount =
      profile.role === 'estaca' &&
      (Boolean(resolvedResponsibleUnitId) ||
        Boolean(linkedSumo) ||
        (profile.calling_title || '').toLowerCase().includes('sumo'));

    const basePermissions = buildEmptyPermissions(
      profile.access_mode,
      Boolean(profile.unit_full_access),
      profile.unit_access_scope
    );
    const rawOverride = profile.permissions_override?.modules;
    if (profile.role === 'estaca') {
      if (rawOverride) {
        if (rawOverride.conselho && typeof rawOverride.conselho === 'object') {
          basePermissions.modules.conselho = { ...rawOverride.conselho };
        }
        if (rawOverride.gestao && typeof rawOverride.gestao === 'object') {
          basePermissions.modules.gestao = { ...rawOverride.gestao };
        }
      }
      const hcUnitScope = profile.permissions_override?.highCouncilUnitScope;
      if (hcUnitScope === 'all_units' || hcUnitScope === 'assigned_unit') {
        basePermissions.highCouncilUnitScope = hcUnitScope;
      }
      const hcMissionaryScope = profile.permissions_override?.highCouncilMissionaryScope;
      if (hcMissionaryScope === 'all_units' || hcMissionaryScope === 'assigned_unit') {
        basePermissions.highCouncilMissionaryScope = hcMissionaryScope;
      }
    }

    const resolvedMemberUnitId = linkedMember?.unitId || profile.unit_id || '';
    const resolvedMemberUnitName = resolvedMemberUnitId
      ? unitNameById.get(resolvedMemberUnitId) || ''
      : '';

    const supportDateBr = formatIsoDateToBr(linkedSumo?.support_date);

    const selfMemberName =
      profile.id === session.userId && session.memberName?.trim()
        ? session.memberName.trim()
        : undefined;

    accountsById.set(profile.id, {
      id: profile.id,
      memberId: profile.member_id || '',
      memberName:
        linkedMember?.fullName ||
        selfMemberName ||
        profile.calling_title ||
        profile.username,
      memberUnitId: resolvedMemberUnitId,
      memberUnitName: resolvedMemberUnitName,
      username: profile.username,
      phone: linkedMember?.phone || undefined,
      supportDate: supportDateBr,
      accessArea: profile.role,
      callingTitle:
        profile.calling_title || defaultCallingTitleForRole(profile.role, profile.access_mode),
      stakeId: profile.stake_id,
      unitId: profile.unit_id || undefined,
      email: profile.email || undefined,
      status: profile.status,
      isSystemAdmin: Boolean(profile.is_system_admin),
      permissions: basePermissions,
      ...(isHighCouncilAccount
        ? {
            highCouncilDetails: {
              responsibleUnitId: resolvedResponsibleUnitId || '',
              responsibleUnitName: resolvedResponsibleUnitId
                ? unitNameById.get(resolvedResponsibleUnitId) || ''
                : '',
              assignmentType:
                linkedSumo?.quorum_type === 'quorum_elderes' ? 'quorum_elderes' : 'unidade',
              responsibleCounselorTitle: linkedSumo?.stake_leader_id || '',
              responsibleCounselorName: '',
              responsibilities: Array.isArray(linkedSumo?.responsibilities)
                ? linkedSumo.responsibilities
                    .map((r) => (typeof r === 'string' ? r : r.code || r.label || ''))
                    .filter(Boolean)
                : [],
              isAuditor: Boolean(linkedSumo?.is_auditor),
            },
          }
        : {}),
      createdAt: profile.created_at || nowIso,
      updatedAt: profile.updated_at || nowIso,
    });
  }

  usersById.set(session.userId, {
    id: session.userId,
    username: session.username,
    role: session.role,
    stakeId: session.stakeId,
    unitId: session.unitId || undefined,
  });

  if (!accountsById.has(session.userId)) {
    const isRestrictedHighCouncil =
      session.role === 'estaca' &&
      sessionAccessMode === 'restrito' &&
      Boolean(firstDelegatedUnitId);

    accountsById.set(session.userId, {
      id: session.userId,
      memberId: '',
      memberName: session.memberName?.trim() || session.callingTitle || session.username,
      memberUnitId: session.unitId || '',
      memberUnitName: session.unitId ? unitNameById.get(session.unitId) || '' : '',
      username: session.username,
      accessArea: session.role,
      callingTitle:
        session.callingTitle || defaultCallingTitleForRole(session.role, sessionAccessMode),
      stakeId: session.stakeId,
      unitId: session.unitId || undefined,
      email: session.email || undefined,
      status: 'active',
      permissions: {
        ...buildEmptyPermissions(
          sessionAccessMode,
          Boolean(session.unitFullAccess),
          session.unitAccessScope
        ),
        ...(session.role === 'estaca' &&
        (session.permissionsOverride?.highCouncilUnitScope === 'all_units' ||
          session.permissionsOverride?.highCouncilUnitScope === 'assigned_unit')
          ? { highCouncilUnitScope: session.permissionsOverride.highCouncilUnitScope }
          : {}),
        ...(session.role === 'estaca' &&
        (session.permissionsOverride?.highCouncilMissionaryScope === 'all_units' ||
          session.permissionsOverride?.highCouncilMissionaryScope === 'assigned_unit')
          ? {
              highCouncilMissionaryScope:
                session.permissionsOverride.highCouncilMissionaryScope,
            }
          : {}),
      },
      ...(isRestrictedHighCouncil && firstDelegatedUnitId
        ? {
            highCouncilDetails: {
              responsibleUnitId: firstDelegatedUnitId,
              responsibleUnitName: unitNameById.get(firstDelegatedUnitId) || '',
              assignmentType: 'unidade',
              responsibleCounselorTitle: '',
              responsibleCounselorName: '',
              responsibilities: [],
              isAuditor: false,
            },
          }
        : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const stakeOrganizations: StakeOrganization[] = (rows.stakeOrganizations || []).map((row) => ({
    id: row.id,
    stakeId: row.stake_id,
    name: row.name,
    type: row.org_type,
    status: row.status,
    displayOrder: row.display_order,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const stakeCallings: StakeCalling[] = (rows.stakeCallings || []).map((row) => ({
    id: row.id,
    stakeId: row.stake_id,
    organizationId: row.organization_id || '',
    memberId: row.member_id || '',
    title: row.title,
    status: row.status,
    sustainedAt: normalizeIsoDate(row.sustained_at) || undefined,
    releasedAt: normalizeIsoDate(row.released_at) || undefined,
    notes: row.notes || undefined,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const stakeSumoProfiles: StakeSumoProfile[] = (rows.stakeSumoProfiles || []).map((row) => ({
    id: row.id,
    stakeId: row.stake_id,
    memberId: row.member_id || '',
    unitId: row.unit_id || undefined,
    responsibilities: Array.isArray(row.responsibilities) ? row.responsibilities : [],
    isAuditor: Boolean(row.is_auditor),
    reportSunday: row.report_sunday != null ? String(row.report_sunday) : undefined,
    supportDate: normalizeIsoDate(row.support_date) || undefined,
    quorumType: row.quorum_type || undefined,
    stakeLeaderId: row.stake_leader_id || undefined,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const stakeAssignments: StakeAssignment[] = (rows.stakeAssignments || []).map((row) => ({
    id: row.id,
    stakeId: row.stake_id,
    memberId: row.member_id || '',
    title: row.title,
    responsibilityType: row.responsibility_type || '',
    relatedUnitIds: Array.isArray(row.related_unit_ids) ? row.related_unit_ids : [],
    relatedOrganizationId: row.related_organization_id || undefined,
    startDate: normalizeIsoDate(row.start_date) || '',
    endDate: normalizeIsoDate(row.end_date) || undefined,
    status: row.status === 'inactive' ? 'completed' : 'active',
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const stakeCouncilSchedules: StakeCouncilRegularSchedule[] = (rows.councilSchedules || []).map(
    (row) => ({
      stakeId: row.stake_id,
      items: Array.isArray(row.items) ? row.items : [],
      defaultOnlineUrl: row.default_online_url || undefined,
      updatedAt: row.updated_at || nowIso,
    })
  );

  const stakeCouncilMeetings: StakeCouncilMeeting[] = (rows.councilMeetings || []).map((row) => ({
    id: row.id,
    stakeId: row.stake_id,
    date: normalizeIsoDate(row.meeting_date) || '',
    time: row.meeting_time || undefined,
    location: row.location || undefined,
    onlineUrl: row.online_url || undefined,
    meetingFormat:
      row.meeting_format === 'online'
        ? 'online'
        : row.meeting_format === 'presencial' || row.meeting_format === 'hibrida'
          ? 'in_person'
          : undefined,
    status: mapCouncilStatusFromDb(row.status),
    attendeeMemberIds: Array.isArray(row.attendee_member_ids) ? row.attendee_member_ids : [],
    minuteTopics: Array.isArray(row.minute_topics) ? row.minute_topics : [],
    callingsSustained: Array.isArray(row.callings_sustained) ? row.callings_sustained : [],
    callingsReleased: Array.isArray(row.callings_released) ? row.callings_released : [],
    presidedBy: row.presided_by || undefined,
    conductedBy: row.conducted_by || undefined,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const stakeSpeakingPrograms: StakeSpeakingProgram[] = (rows.speakingPrograms || []).map(
    (row) => ({
      id: row.id,
      stakeId: row.stake_id,
      date: normalizeIsoDate(row.program_date) || '',
      status: row.status,
      topics: Array.isArray(row.topics) ? row.topics : [],
      specialType:
        (row.special_type as StakeSpeakingProgram['specialType'] | null) || undefined,
      publishedAt: row.published_at || undefined,
      createdAt: row.created_at || nowIso,
      updatedAt: row.updated_at || nowIso,
    })
  );

  const stakeSpeakingAssignments: StakeSpeakingAssignment[] = (
    rows.speakingAssignments || []
  ).map((row) => ({
    id: row.id,
    programId: row.program_id,
    responsibleUnitId: row.responsible_unit_id || '',
    groupId: row.group_id || undefined,
    speakerLeaderId: row.speaker_leader_id || undefined,
    speakerMemberId: row.speaker_member_id || undefined,
    speakerName: row.speaker_name || undefined,
    status: mapSpeakingAssignmentStatusFromDb(row.status),
    isWardConference: Boolean(row.is_ward_conference),
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const missionaryCoordinationStatuses: MissionaryCoordinationStatus[] = (
    rows.missionaryStatuses || []
  ).map((row) => ({
    id: row.id,
    stakeId: row.stake_id,
    unitId: row.unit_id,
    month: row.month,
    year: row.year,
    week1: mapWeekBoolean(row.week1),
    week2: mapWeekBoolean(row.week2),
    week3: mapWeekBoolean(row.week3),
    week4: mapWeekBoolean(row.week4),
    week5: mapWeekBoolean(row.week5),
    week6: mapWeekBoolean(row.week6),
    updatedAt: row.updated_at || nowIso,
  }));

  const missionaryCoordinationMeetings: MissionaryCoordinationMeeting[] = (
    rows.missionaryMeetings || []
  ).map((row) => ({
    id: row.id,
    stakeId: row.stake_id,
    unitId: row.unit_id,
    date: normalizeIsoDate(row.meeting_date) || '',
    month: row.month,
    weekNumber: row.week_number,
    format: row.format,
    isDraft: Boolean(row.is_draft),
    participants: Array.isArray(row.participants) ? row.participants : [],
    reviewedActionUpdates: Array.isArray(row.reviewed_action_updates)
      ? row.reviewed_action_updates
      : [],
    discussions: Array.isArray(row.discussions) ? row.discussions : [],
    generalTopics: row.general_topics || undefined,
    newActionItemIds: Array.isArray(row.new_action_item_ids) ? row.new_action_item_ids : [],
    summarySnapshot: row.summary_snapshot || undefined,
    createdByUserId: row.created_by_user_id || undefined,
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const missionaryActions: MissionaryCoordinationAction[] = (rows.missionaryActions || []).map(
    (row) => ({
      id: row.id,
      stakeId: row.stake_id,
      unitId: row.unit_id,
      meetingId: row.meeting_id || undefined,
      what: row.what,
      who: row.who || '',
      whoId: row.who_id || undefined,
      how: row.how || undefined,
      when: row.when_text || '',
      dueDate: normalizeIsoDate(row.due_date) || undefined,
      whoFollowsUp: row.who_follows_up || undefined,
      relatedPersonId: row.related_person_id || undefined,
      relatedCategory: row.related_category,
      status: mapActionStatusFromDb(row.status),
      outcome: (row.outcome as MissionaryCoordinationAction['outcome'] | null) || undefined,
      createdAt: row.created_at || nowIso,
      updatedAt: row.updated_at || nowIso,
    })
  );

  const unitConferences: UnitConference[] = (rows.unitConferences || []).map((row) => {
    const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
    return {
      id: row.id,
      stakeId: row.stake_id,
      unitId: row.unit_id,
      date: normalizeIsoDate(row.conference_date) || '',
      time: typeof payload.time === 'string' ? payload.time : undefined,
      customLocation:
        typeof payload.customLocation === 'string' ? payload.customLocation : undefined,
      customOnlineUrl:
        typeof payload.customOnlineUrl === 'string' ? payload.customOnlineUrl : undefined,
      notes: typeof payload.notes === 'string' ? payload.notes : undefined,
      createdAt: row.created_at || nowIso,
      updatedAt: row.updated_at || nowIso,
    };
  });

  const stakeConferences: StakeConference[] = (rows.stakeConferences || []).map((row) => ({
    id: row.id,
    stakeId: row.stake_id,
    title: row.title,
    year: row.conference_year,
    month: row.conference_month,
    semester: row.semester === 1 ? 'first' : row.semester === 2 ? 'second' : undefined,
    unitColors:
      row.unit_colors && typeof row.unit_colors === 'object' ? row.unit_colors : undefined,
    status: mapStakeConferenceStatusFromDb(row.status),
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  }));

  const stakeConferenceSessions: StakeConferenceSession[] = (
    rows.stakeConferenceSessions || []
  ).map((row) => {
    const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
    return {
      ...(payload as Partial<StakeConferenceSession>),
      id: row.id,
      conferenceId: row.conference_id,
      type: row.session_type,
      title: row.title,
      date: normalizeIsoDate(row.session_date) || '',
      startTime: row.start_time || undefined,
      createdAt: row.created_at || nowIso,
      updatedAt: row.updated_at || nowIso,
    };
  });

  const conferenceAssignments: ConferenceAssignment[] = (rows.conferenceAssignments || []).map(
    (row) => {
      const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
      return {
        ...(payload as Partial<ConferenceAssignment>),
        id: row.id,
        conferenceId: row.conference_id,
        unitId: row.unit_id || undefined,
        type: typeof payload.type === 'string' ? payload.type : 'geral',
        createdAt: row.created_at || nowIso,
        updatedAt: row.updated_at || nowIso,
      };
    }
  );

  const conferenceAttendances: ConferenceAttendance[] = (rows.conferenceAttendances || []).map(
    (row) => {
      const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
      const payloadUnitId = typeof payload.unitId === 'string' ? payload.unitId.trim() : '';
      return {
        ...(payload as Partial<ConferenceAttendance>),
        id: row.id,
        conferenceId: row.conference_id,
        unitId: row.unit_id || payloadUnitId || CONFERENCE_VISITORS_UNIT_KEY,
        quantity: Number(payload.quantity || 0),
        createdAt: row.created_at || nowIso,
        updatedAt: row.updated_at || nowIso,
      };
    }
  );

  const conferenceAttendanceEntries: ConferenceAttendanceEntry[] = (
    rows.conferenceAttendanceEntries || []
  ).map((row) => mapConferenceAttendanceEntryRow(row, nowIso));

  const stakeConferenceTransmissions: StakeConferenceTransmissionUnit[] = (
    rows.stakeConferences || []
  ).flatMap((row) => mapConferenceTransmissionsFromRaw(row.transmissions, row.id, nowIso));

  const userInvites: UserInvite[] = (rows.userInvites || []).map((row) => {
    const acc = accountsById.get(row.profile_id);
    return {
      id: row.id,
      accountId: row.profile_id,
      username: acc?.username || '',
      memberName: acc?.memberName || '',
      token: '',
      createdAt: row.created_at || nowIso,
      expiresAt: row.expires_at,
      usedAt: row.used_at || undefined,
      status: row.status,
    };
  });

  const retroactivePermissions: RetroactivePermission[] = (
    rows.retroactivePermissions || []
  ).map((row) => ({
    id: row.id,
    token: '',
    stakeId: row.stake_id,
    unitId: row.unit_id,
    targetSunday: normalizeIsoDate(row.target_sunday) || '',
    reason: row.reason || 'Autorizado pela Estaca',
    createdAt: row.created_at || nowIso,
    expiresAt: row.expires_at || undefined,
    usedAt: row.used_at || undefined,
    status: row.status,
  }));

  return {
    users: Array.from(usersById.values()),
    stakes,
    units,
    groups,
    members,
    sessions,
    records,
    unitProfiles,
    stakeOrganizations,
    stakeCallings,
    stakeAssignments,
    stakeCouncilMeetings,
    stakeCouncilSchedules,
    stakeSpeakingPrograms,
    stakeSpeakingAssignments,
    stakeConferences,
    stakeConferenceSessions,
    stakeConferenceSessionSpeakers: [],
    conferenceAssignments,
    conferenceAttendances,
    conferenceAttendanceEntries,
    stakeConferenceTransmissions,
    stakeConferenceContents: [],
    stakeMissionCoordinations: [],
    stakeSumoProfiles,
    missionaryCoordinationMeetings,
    missionaryCoordinationStatuses,
    missionaryActions,
    unitCallings,
    stakeLeadershipCallings,
    retroactivePermissions,
    userAccounts: Array.from(accountsById.values()),
    userInvites,
    passwordResetTokens: [],
    families,
    unitReorganizations: [],
    unitConferences,
    stakeIndicatorSettings,
    conferenceConfirmationForms: [],
    conferenceConfirmationResponses: [],
    _remoteBackend: 'supabase',
  };
}

let cachedHydrationKey: string | null = null;
let inFlightHydrationKey: string | null = null;
let inFlightHydrationPromise: Promise<SupabaseHydrationResult> | null = null;

export function resetSupabaseHydrationCache(): void {
  cachedHydrationKey = null;
  inFlightHydrationKey = null;
  inFlightHydrationPromise = null;
}

export const SUPABASE_HYDRATION_PAGE_SIZE = 1000;
export const SUPABASE_HYDRATION_MAX_PAGES = 100;

type SecondaryQueryResult<T> = {
  data: T[] | null;
  error: { message?: string } | null;
};

type PaginatableSecondaryQuery<T> = PromiseLike<SecondaryQueryResult<T>> & {
  range?: (from: number, to: number) => PromiseLike<SecondaryQueryResult<T>>;
};

export async function fetchPaginatedSecondaryRows<T>(
  buildQuery: () => PaginatableSecondaryQuery<T>,
  options?: {
    pageSize?: number;
    maxPages?: number;
    getRowKey?: (row: T) => string | null;
  }
): Promise<T[]> {
  const pageSize = options?.pageSize ?? SUPABASE_HYDRATION_PAGE_SIZE;
  const maxPages = options?.maxPages ?? SUPABASE_HYDRATION_MAX_PAGES;
  const getRowKey =
    options?.getRowKey ??
    ((row: T) => {
      const id = (row as { id?: unknown } | null)?.id;
      return typeof id === 'string' && id.length > 0 ? id : null;
    });

  const firstQuery = buildQuery();
  if (typeof firstQuery.range !== 'function') {
    try {
      const result = await firstQuery;
      if (result.error || !Array.isArray(result.data)) {
        return [];
      }
      return result.data;
    } catch {
      return [];
    }
  }

  const collected: T[] = [];
  const seenKeys = new Set<string>();

  for (let page = 0; page < maxPages; page += 1) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const query = page === 0 ? firstQuery : buildQuery();
    let result: SecondaryQueryResult<T>;
    try {
      result = await query.range!(from, to);
    } catch (err) {
      if (page === 0) {
        return [];
      }
      throw err instanceof Error
        ? err
        : new Error('Erro de rede ao carregar página adicional.');
    }

    if (result.error || !Array.isArray(result.data)) {
      if (page === 0) {
        return [];
      }
      throw new Error(
        result.error?.message || 'Erro de rede ao carregar página adicional.'
      );
    }

    for (const row of result.data) {
      const key = getRowKey(row);
      if (key !== null) {
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
      }
      collected.push(row);
    }

    if (result.data.length < pageSize) {
      break;
    }
  }

  return collected;
}

async function fetchSecondaryRows<T>(
  queryPromise: PromiseLike<{ data: T[] | null; error: { message?: string } | null }>
): Promise<T[]> {
  try {
    const result = await queryPromise;
    if (result.error || !Array.isArray(result.data)) {
      return [];
    }
    return result.data;
  } catch {
    return [];
  }
}

export async function hydrateLocalStoreFromSupabase(
  session: SupabaseHydrationSession,
  options?: {
    client?: SupabaseClient;
    force?: boolean;
    store?: Pick<typeof db, 'replaceWithRemoteSnapshot'>;
  }
): Promise<SupabaseHydrationResult> {
  if (!session.userId || !session.stakeId) {
    return { ok: false, error: 'Não foi possível identificar a estaca vinculada a este usuário.' };
  }

  const key = `${session.userId}:${session.stakeId}`;
  if (!options?.force && cachedHydrationKey === key) {
    return { ok: true, fromCache: true };
  }
  if (!options?.force && inFlightHydrationPromise && inFlightHydrationKey === key) {
    return inFlightHydrationPromise;
  }

  const execute = async (): Promise<SupabaseHydrationResult> => {
    try {
      const client = options?.client ?? createSupabaseBrowserClient();

      const [
        stakesRes,
        unitsRes,
        groups,
        unitProfiles,
        members,
        sessions,
        records,
        families,
        familyMembers,
        callings,
        indicatorSettings,
        userProfiles,
        delegationRows,
        userInviteRows,
        sacramentalMinutesRows,
        welcomeTemplateRows,
        unitConferences,
        missionaryStatuses,
        missionaryMeetings,
        missionaryActions,
        councilSchedules,
        councilMeetings,
        speakingPrograms,
        speakingAssignments,
        stakeOrganizations,
        stakeCallings,
        stakeSumoProfiles,
        stakeAssignments,
        stakeConferences,
        stakeConferenceSessions,
        conferenceAssignments,
        conferenceAttendances,
        conferenceAttendanceEntries,
        retroactivePermissions,
      ] = await Promise.all([
        client
          .from('stakes')
          .select(STAKE_COLUMNS)
          .eq('id', session.stakeId),
        client
          .from('units')
          .select(UNIT_COLUMNS)
          .eq('stake_id', session.stakeId)
          .order('name', { ascending: true }),
        fetchSecondaryRows<UnitGroupRowRaw>(
          client
            .from('unit_groups')
            .select(UNIT_GROUP_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('name', { ascending: true })
        ),
        fetchSecondaryRows<UnitProfileRowRaw>(
          client
            .from('unit_profiles')
            .select(UNIT_PROFILE_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchPaginatedSecondaryRows<MemberRowRaw>(() =>
          client
            .from('members')
            .select(MEMBER_COLUMNS)
            .eq('stake_id', session.stakeId)
            .is('archived_at', null)
            .order('full_name', { ascending: true })
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<AttendanceSessionRowRaw>(() =>
          client
            .from('attendance_sessions')
            .select(ATTENDANCE_SESSION_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('session_date', { ascending: false })
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<AttendanceRecordRowRaw>(() =>
          client
            .from('attendance_records')
            .select(ATTENDANCE_RECORD_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<UnitFamilyRowRaw>(() =>
          client
            .from('unit_families')
            .select(UNIT_FAMILY_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('name', { ascending: true })
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<UnitFamilyMemberRowRaw>(
          () =>
            client
              .from('unit_family_members')
              .select(UNIT_FAMILY_MEMBER_COLUMNS)
              .eq('stake_id', session.stakeId)
              .order('family_id', { ascending: true })
              .order('member_id', { ascending: true }),
          {
            getRowKey: (row) => `${row.family_id}:${row.member_id}`,
          }
        ),
        fetchPaginatedSecondaryRows<UnitCallingRowRaw>(() =>
          client
            .from('unit_callings')
            .select(UNIT_CALLING_COLUMNS)
            .eq('stake_id', session.stakeId)
            .is('archived_at', null)
            .order('id', { ascending: true })
        ),
        fetchSecondaryRows<StakeIndicatorSettingsRowRaw>(
          client
            .from('stake_indicator_settings')
            .select(STAKE_INDICATOR_SETTINGS_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchPaginatedSecondaryRows<UserProfileRowRaw>(() =>
          client
            .from('user_profiles')
            .select(USER_PROFILE_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('id', { ascending: true })
        ),
        session.role === 'estaca' || session.delegatedUnitIds === undefined
          ? fetchPaginatedSecondaryRows<UserUnitDelegationRowRaw>(
              () =>
                client
                  .from('user_unit_delegations')
                  .select(USER_UNIT_DELEGATION_COLUMNS)
                  .eq('stake_id', session.stakeId)
                  .order('user_id', { ascending: true })
                  .order('unit_id', { ascending: true }),
              {
                getRowKey: (row) => `${row.user_id || ''}:${row.unit_id}`,
              }
            )
          : Promise.resolve(
              session.delegatedUnitIds.map((unit_id) => ({ user_id: session.userId, unit_id }))
            ),
        fetchPaginatedSecondaryRows<UserInviteRowRaw>(() =>
          client
            .from('user_invites')
            .select(USER_INVITE_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<SacramentalMinuteRowRaw>(() =>
          client
            .from('sacramental_minutes')
            .select(SACRAMENTAL_MINUTE_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('meeting_date', { ascending: false })
            .order('id', { ascending: true })
        ),
        fetchSecondaryRows<WelcomeTemplateRowRaw>(
          client
            .from('welcome_member_templates')
            .select(WELCOME_TEMPLATE_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchSecondaryRows<UnitConferenceRowRaw>(
          client
            .from('unit_conferences')
            .select(UNIT_CONFERENCE_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchSecondaryRows<MissionaryStatusRowRaw>(
          client
            .from('missionary_coordination_status')
            .select(MISSIONARY_STATUS_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchPaginatedSecondaryRows<MissionaryMeetingRowRaw>(() =>
          client
            .from('missionary_coordination_meetings')
            .select(MISSIONARY_MEETING_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('meeting_date', { ascending: false })
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<MissionaryActionRowRaw>(() =>
          client
            .from('missionary_coordination_actions')
            .select(MISSIONARY_ACTION_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('id', { ascending: true })
        ),
        fetchSecondaryRows<StakeCouncilScheduleRowRaw>(
          client
            .from('stake_council_schedules')
            .select(STAKE_COUNCIL_SCHEDULE_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchPaginatedSecondaryRows<StakeCouncilMeetingRowRaw>(() =>
          client
            .from('stake_council_meetings')
            .select(STAKE_COUNCIL_MEETING_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('meeting_date', { ascending: false })
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<StakeSpeakingProgramRowRaw>(() =>
          client
            .from('stake_speaking_programs')
            .select(STAKE_SPEAKING_PROGRAM_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('program_date', { ascending: false })
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<StakeSpeakingAssignmentRowRaw>(() =>
          client
            .from('stake_speaking_assignments')
            .select(STAKE_SPEAKING_ASSIGNMENT_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('id', { ascending: true })
        ),
        fetchSecondaryRows<StakeOrganizationRowRaw>(
          client
            .from('stake_organizations')
            .select(STAKE_ORGANIZATION_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchSecondaryRows<StakeCallingRowRaw>(
          client
            .from('stake_callings')
            .select(STAKE_CALLING_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchSecondaryRows<StakeSumoProfileRowRaw>(
          client
            .from('stake_sumo_profiles')
            .select(STAKE_SUMO_PROFILE_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchPaginatedSecondaryRows<StakeAssignmentRowRaw>(() =>
          client
            .from('stake_assignments')
            .select(STAKE_ASSIGNMENT_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('id', { ascending: true })
        ),
        fetchSecondaryRows<StakeConferenceRowRaw>(
          client
            .from('stake_conferences')
            .select(STAKE_CONFERENCE_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchSecondaryRows<StakeConferenceSessionRowRaw>(
          client
            .from('stake_conference_sessions')
            .select(STAKE_CONFERENCE_SESSION_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchPaginatedSecondaryRows<ConferencePayloadRowRaw>(() =>
          client
            .from('conference_assignments')
            .select(CONFERENCE_PAYLOAD_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<ConferencePayloadRowRaw>(() =>
          client
            .from('conference_attendances')
            .select(CONFERENCE_PAYLOAD_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<ConferenceAttendanceEntryRowRaw>(() =>
          client
            .from('conference_attendance_entries')
            .select(CONFERENCE_ATTENDANCE_ENTRY_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
        ),
        fetchPaginatedSecondaryRows<RetroactivePermissionRowRaw>(() =>
          client
            .from('retroactive_permissions')
            .select(RETROACTIVE_PERMISSION_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
        ),
      ]);

      if (stakesRes.error) {
        return {
          ok: false,
          error: 'Não foi possível carregar os dados da estaca no servidor.',
        };
      }
      if (unitsRes.error) {
        return {
          ok: false,
          error: 'Não foi possível carregar as unidades vinculadas à estaca.',
        };
      }

      const stakesData = (stakesRes.data || []) as unknown as StakeRowRaw[];
      const hasActiveStake = stakesData.some(
        (s) => s.id === session.stakeId && s.status === 'active'
      );
      if (!hasActiveStake) {
        return {
          ok: false,
          error: 'Não foi possível identificar uma estaca ativa vinculada a este usuário.',
        };
      }

      const snapshot = buildDbDataFromSupabaseRows(session, {
        stakes: stakesData,
        units: (unitsRes.data || []) as unknown as UnitRowRaw[],
        groups,
        unitProfiles,
        members,
        sessions,
        records,
        families,
        familyMembers,
        callings,
        indicatorSettings,
        userProfiles,
        userDelegations: delegationRows
          .filter((d): d is { user_id: string; unit_id: string } => Boolean(d.user_id && d.unit_id))
          .map((d) => ({ user_id: d.user_id, unit_id: d.unit_id })),
        userInvites: userInviteRows,
        delegatedUnitIds:
          session.delegatedUnitIds !== undefined
            ? session.delegatedUnitIds
            : delegationRows
                .filter((d) => !d.user_id || d.user_id === session.userId)
                .map((d) => d.unit_id),
        unitConferences,
        missionaryStatuses,
        missionaryMeetings,
        missionaryActions,
        councilSchedules,
        councilMeetings,
        speakingPrograms,
        speakingAssignments,
        stakeOrganizations,
        stakeCallings,
        stakeSumoProfiles,
        stakeAssignments,
        stakeConferences,
        stakeConferenceSessions,
        conferenceAssignments,
        conferenceAttendances,
        conferenceAttendanceEntries,
        retroactivePermissions,
      });

      const store = options?.store ?? db;
      store.replaceWithRemoteSnapshot(snapshot);

      const mappedMinutes: SacramentalMeetingRecord[] = sacramentalMinutesRows.map((row) => {
        const content = (row.content && typeof row.content === 'object' ? row.content : {}) as Partial<SacramentalMeetingRecord>;
        return {
          ...content,
          id: row.id,
          unitId: row.unit_id,
          groupId: row.group_id || undefined,
          date: normalizeIsoDate(row.meeting_date) || '',
          _version: row.version,
          createdAt: row.created_at || new Date().toISOString(),
          updatedAt: row.updated_at || new Date().toISOString(),
        };
      });
      SacramentalMinutesService.replaceWithRemoteMinutes(mappedMinutes);

      const templatesByUnit: Record<string, WelcomeMemberTemplates> = {};
      for (const row of welcomeTemplateRows) {
        if (row.templates && typeof row.templates === 'object' && !Array.isArray(row.templates)) {
          templatesByUnit[row.unit_id] = {
            ...(row.templates as WelcomeMemberTemplates),
            unitId: row.unit_id,
          };
        }
      }
      WelcomeMemberTemplatesService.replaceWithRemoteTemplates(templatesByUnit);

      cachedHydrationKey = key;
      return { ok: true, fromCache: false };
    } catch {
      return {
        ok: false,
        error: 'Falha de conexão ao carregar os dados da estaca.',
      };
    }
  };

  const promise = execute().finally(() => {
    if (inFlightHydrationKey === key) {
      inFlightHydrationKey = null;
      inFlightHydrationPromise = null;
    }
  });

  inFlightHydrationKey = key;
  inFlightHydrationPromise = promise;
  return promise;
}

/**
 * Atualização leve e direcionada de uma conferência específica (carregamento direto por URL
 * em um segundo dispositivo, reconexão ou evento Realtime em tempo real).
 * Não interfere em deltas pendentes locais no aparelho.
 */
export async function refreshConferenceAttendanceFromSupabase(
  conferenceId: string,
  client: SupabaseClient
): Promise<{ ok: true; stakeId: string } | { ok: false; error: string }> {
  if (!conferenceId?.trim()) {
    return { ok: false, error: 'Conferência inválida.' };
  }

  try {
    const nowIso = new Date().toISOString();
    const confRes = await client
      .from('stake_conferences')
      .select(STAKE_CONFERENCE_COLUMNS)
      .eq('id', conferenceId)
      .maybeSingle();

    if (confRes.error || !confRes.data) {
      return {
        ok: false,
        error: confRes.error
          ? 'Não foi possível carregar os dados desta conferência.'
          : 'Conferência não encontrada no servidor.',
      };
    }

    const confRow = confRes.data as unknown as StakeConferenceRowRaw;
    const [unitsRes, sessionsRows, attendancesRows, entriesRows] = await Promise.all([
      client
        .from('units')
        .select(UNIT_COLUMNS)
        .eq('stake_id', confRow.stake_id)
        .order('name', { ascending: true }),
      fetchSecondaryRows<StakeConferenceSessionRowRaw>(
        client
          .from('stake_conference_sessions')
          .select(STAKE_CONFERENCE_SESSION_COLUMNS)
          .eq('conference_id', confRow.id)
      ),
      fetchPaginatedSecondaryRows<ConferencePayloadRowRaw>(() =>
        client
          .from('conference_attendances')
          .select(CONFERENCE_PAYLOAD_COLUMNS)
          .eq('conference_id', confRow.id)
          .order('id', { ascending: true })
      ),
      fetchPaginatedSecondaryRows<ConferenceAttendanceEntryRowRaw>(() =>
        client
          .from('conference_attendance_entries')
          .select(CONFERENCE_ATTENDANCE_ENTRY_COLUMNS)
          .eq('conference_id', confRow.id)
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
      ),
    ]);

    const conference: StakeConference = {
      id: confRow.id,
      stakeId: confRow.stake_id,
      title: confRow.title,
      year: confRow.conference_year,
      month: confRow.conference_month,
      semester:
        confRow.semester === 1 ? 'first' : confRow.semester === 2 ? 'second' : undefined,
      unitColors:
        confRow.unit_colors && typeof confRow.unit_colors === 'object'
          ? confRow.unit_colors
          : undefined,
      status: mapStakeConferenceStatusFromDb(confRow.status),
      createdAt: confRow.created_at || nowIso,
      updatedAt: confRow.updated_at || nowIso,
    };

    const sessions: StakeConferenceSession[] = sessionsRows.map((row) => {
      const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
      return {
        ...(payload as Partial<StakeConferenceSession>),
        id: row.id,
        conferenceId: row.conference_id,
        type: row.session_type,
        title: row.title,
        date: normalizeIsoDate(row.session_date) || '',
        startTime: row.start_time || undefined,
        createdAt: row.created_at || nowIso,
        updatedAt: row.updated_at || nowIso,
      };
    });

    const attendances: ConferenceAttendance[] = attendancesRows.map((row) => {
      const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
      const payloadUnitId = typeof payload.unitId === 'string' ? payload.unitId.trim() : '';
      return {
        ...(payload as Partial<ConferenceAttendance>),
        id: row.id,
        conferenceId: row.conference_id,
        unitId: row.unit_id || payloadUnitId || CONFERENCE_VISITORS_UNIT_KEY,
        quantity: Number(payload.quantity || 0),
        createdAt: row.created_at || nowIso,
        updatedAt: row.updated_at || nowIso,
      };
    });

    const entries: ConferenceAttendanceEntry[] = entriesRows.map((row) =>
      mapConferenceAttendanceEntryRow(row, nowIso)
    );

    const transmissions = mapConferenceTransmissionsFromRaw(
      confRow.transmissions,
      confRow.id,
      nowIso
    );

    const units: Unit[] = ((unitsRes.data || []) as unknown as UnitRowRaw[]).map((u) => ({
      id: u.id,
      stakeId: u.stake_id,
      name: u.name,
      active: u.active,
    }));

    db.replaceConferenceSnapshot({
      conferenceId: confRow.id,
      conference,
      sessions,
      attendances,
      entries,
      transmissions,
      units,
    });

    return { ok: true, stakeId: confRow.stake_id };
  } catch {
    return {
      ok: false,
      error: 'Falha de conexão ao atualizar frequência da conferência.',
    };
  }
}
