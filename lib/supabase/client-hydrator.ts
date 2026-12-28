import type { SupabaseClient } from '@supabase/supabase-js';
import type { DbData } from '@/lib/storage';
import { db } from '@/lib/storage';
import type {
  AttendanceRecord,
  AttendanceSession,
  FamilyMemberLink,
  FamilyRole,
  Member,
  Stake,
  StakeIndicatorSettings,
  Unit,
  UnitCalling,
  UnitFamily,
  UnitGroup,
  UnitMeeting,
  UnitProfile,
  UnitType,
  User,
  UserAccount,
  UserAccountPermissions,
} from '@/lib/types';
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
  status: 'pending' | 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

interface UserUnitDelegationRowRaw {
  unit_id: string;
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
  delegatedUnitIds?: string[];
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
  'id, stake_id, unit_id, group_id, session_date, visitors_count, identified_visitor_ids, numeric_count, online_count, no_sacrament, is_stake_conference, status, justification_reason, notes, call_list_count_at_meeting, roster_snapshot, created_at, updated_at';
const ATTENDANCE_RECORD_COLUMNS =
  'id, stake_id, unit_id, session_id, member_id, present, member_name_snapshot, member_gender_snapshot, member_birth_year_snapshot, member_birth_month_snapshot, member_adult_organization_snapshot, attendance_group_snapshot';
const UNIT_FAMILY_COLUMNS = 'id, stake_id, unit_id, leader_member_id, name, created_at, updated_at';
const UNIT_FAMILY_MEMBER_COLUMNS = 'family_id, member_id, role, added_at';
const UNIT_CALLING_COLUMNS =
  'id, stake_id, unit_id, member_id, scope, organization, subtopic, title, member_name, member_unit_id, member_unit_name, date_assigned, display_order, is_custom, same_as_bispo, designation, created_at, updated_at';
const STAKE_INDICATOR_SETTINGS_COLUMNS = 'stake_id, settings, updated_at';
const USER_PROFILE_COLUMNS =
  'id, stake_id, unit_id, member_id, username, email, role, calling_title, access_mode, unit_access_scope, unit_full_access, status, created_at, updated_at';
const USER_UNIT_DELEGATION_COLUMNS = 'unit_id';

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
  const delegatedUnitIds = rows.delegatedUnitIds ?? session.delegatedUnitIds ?? [];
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

    const isCurrentSession = profile.id === session.userId;
    const isRestrictedHighCouncil =
      isCurrentSession &&
      profile.role === 'estaca' &&
      profile.access_mode === 'restrito' &&
      Boolean(firstDelegatedUnitId);

    accountsById.set(profile.id, {
      id: profile.id,
      memberId: profile.member_id || '',
      memberName: profile.calling_title || profile.username,
      memberUnitId: profile.unit_id || '',
      memberUnitName: profile.unit_id ? unitNameById.get(profile.unit_id) || '' : '',
      username: profile.username,
      accessArea: profile.role,
      callingTitle:
        profile.calling_title || defaultCallingTitleForRole(profile.role, profile.access_mode),
      stakeId: profile.stake_id,
      unitId: profile.unit_id || undefined,
      email: profile.email || undefined,
      status: profile.status,
      permissions: buildEmptyPermissions(
        profile.access_mode,
        Boolean(profile.unit_full_access),
        profile.unit_access_scope
      ),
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
      memberName: session.callingTitle || session.username,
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
      permissions: buildEmptyPermissions(
        sessionAccessMode,
        Boolean(session.unitFullAccess),
        session.unitAccessScope
      ),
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

  return {
    users: Array.from(usersById.values()),
    stakes,
    units,
    groups,
    members,
    sessions,
    records,
    unitProfiles,
    stakeOrganizations: [],
    stakeCallings: [],
    stakeAssignments: [],
    stakeCouncilMeetings: [],
    stakeCouncilSchedules: [],
    stakeSpeakingPrograms: [],
    stakeSpeakingAssignments: [],
    stakeConferences: [],
    stakeConferenceSessions: [],
    stakeConferenceSessionSpeakers: [],
    conferenceAssignments: [],
    conferenceAttendances: [],
    stakeConferenceTransmissions: [],
    stakeConferenceContents: [],
    stakeMissionCoordinations: [],
    stakeSumoProfiles: [],
    missionaryCoordinationMeetings: [],
    missionaryCoordinationStatuses: [],
    missionaryActions: [],
    unitCallings,
    stakeLeadershipCallings,
    retroactivePermissions: [],
    userAccounts: Array.from(accountsById.values()),
    userInvites: [],
    passwordResetTokens: [],
    families,
    unitReorganizations: [],
    unitConferences: [],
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
        fetchSecondaryRows<MemberRowRaw>(
          client
            .from('members')
            .select(MEMBER_COLUMNS)
            .eq('stake_id', session.stakeId)
            .is('archived_at', null)
            .order('full_name', { ascending: true })
        ),
        fetchSecondaryRows<AttendanceSessionRowRaw>(
          client
            .from('attendance_sessions')
            .select(ATTENDANCE_SESSION_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('session_date', { ascending: false })
        ),
        fetchSecondaryRows<AttendanceRecordRowRaw>(
          client
            .from('attendance_records')
            .select(ATTENDANCE_RECORD_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchSecondaryRows<UnitFamilyRowRaw>(
          client
            .from('unit_families')
            .select(UNIT_FAMILY_COLUMNS)
            .eq('stake_id', session.stakeId)
            .order('name', { ascending: true })
        ),
        fetchSecondaryRows<UnitFamilyMemberRowRaw>(
          client
            .from('unit_family_members')
            .select(UNIT_FAMILY_MEMBER_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchSecondaryRows<UnitCallingRowRaw>(
          client
            .from('unit_callings')
            .select(UNIT_CALLING_COLUMNS)
            .eq('stake_id', session.stakeId)
            .is('archived_at', null)
        ),
        fetchSecondaryRows<StakeIndicatorSettingsRowRaw>(
          client
            .from('stake_indicator_settings')
            .select(STAKE_INDICATOR_SETTINGS_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        fetchSecondaryRows<UserProfileRowRaw>(
          client
            .from('user_profiles')
            .select(USER_PROFILE_COLUMNS)
            .eq('stake_id', session.stakeId)
        ),
        session.delegatedUnitIds === undefined
          ? fetchSecondaryRows<UserUnitDelegationRowRaw>(
              client
                .from('user_unit_delegations')
                .select(USER_UNIT_DELEGATION_COLUMNS)
                .eq('user_id', session.userId)
            )
          : Promise.resolve(
              session.delegatedUnitIds.map((unit_id) => ({ unit_id }))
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
        delegatedUnitIds: delegationRows.map((d) => d.unit_id),
      });

      const store = options?.store ?? db;
      store.replaceWithRemoteSnapshot(snapshot);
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
