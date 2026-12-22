import type {
  Address,
  AttendanceRecord,
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
  Stake,
  Unit,
  UnitGroup,
} from '@/lib/types';

export function normalizeIsoDate(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function normalizeAddressJson(address: Address | string | undefined | null): Address {
  if (!address) return {};
  if (typeof address === 'string') {
    const clean = address.trim();
    return clean ? { street: clean } : {};
  }
  return address;
}

export interface StakeRow {
  id: string;
  legacy_id: string | null;
  name: string;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface UnitRow {
  id: string;
  stake_id: string;
  legacy_id: string | null;
  name: string;
  active: boolean;
}

export interface UnitGroupRow {
  id: string;
  stake_id: string;
  responsible_unit_id: string;
  legacy_id: string | null;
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

export interface MemberRow {
  id: string;
  stake_id: string;
  unit_id: string;
  assigned_group_id: string | null;
  legacy_id: string | null;
  full_name: string;
  gender: 'M' | 'F';
  birth_date: string | Date | null;
  birth_day: number | null;
  birth_month: number | null;
  birth_year: number | null;
  age_range: Member['ageRange'] | null;
  address: Address | null;
  adult_organization_manual: Member['adultOrganizationManual'] | null;
  attendance_group: Member['attendanceGroup'] | null;
  phone: string | null;
  contact_availability: string | null;
  participates_in_attendance: boolean;
  is_friend_of_church: boolean;
  baptism_date: string | Date | null;
  member_status: 'amigo_da_igreja' | 'novo_membro' | 'membro';
  friend_info: Member['friendInfo'] | null;
  ministration_notes: string | null;
  has_aaronic_priesthood: boolean;
  aaronic_priesthood_date: string | Date | null;
  covenant_progress: Member['covenantProgress'] | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface AttendanceSessionRow {
  id: string;
  stake_id: string;
  unit_id: string;
  group_id: string | null;
  legacy_id: string | null;
  session_date: string | Date;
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
  created_at: string | Date;
  updated_at: string | Date;
}

export interface AttendanceRecordRow {
  id: string;
  stake_id: string;
  unit_id: string;
  session_id: string;
  member_id: string;
  legacy_id: string | null;
  present: boolean;
  member_name_snapshot: string;
  member_gender_snapshot: 'M' | 'F' | null;
  member_birth_year_snapshot: number | null;
  member_birth_month_snapshot: number | null;
  member_adult_organization_snapshot: 'elders_quorum' | 'relief_society' | null;
  attendance_group_snapshot: AttendanceRecord['attendanceGroupSnapshot'] | null;
}

export interface SacramentalMinuteRow {
  id: string;
  stake_id: string;
  unit_id: string;
  group_id: string | null;
  legacy_id: string | null;
  meeting_date: string | Date;
  content: Record<string, unknown>;
  version: number;
  created_at: string | Date;
  updated_at: string | Date;
}

function dateValueToIso(value: string | Date | null | undefined): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return normalizeIsoDate(value) ?? undefined;
}

function timestampToIso(value: string | Date | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  if (value instanceof Date) return value.toISOString();
  return value;
}

export function mapStakeRowToDomain(row: StakeRow): Stake {
  return {
    id: row.legacy_id || row.id,
    name: row.name,
    status: row.status,
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
  };
}

export function mapUnitRowToDomain(row: UnitRow, stakeLegacyId?: string): Unit {
  return {
    id: row.legacy_id || row.id,
    name: row.name,
    active: row.active,
    stakeId: stakeLegacyId || row.stake_id,
  };
}

export function mapUnitGroupRowToDomain(row: UnitGroupRow, unitLegacyId?: string): UnitGroup {
  return {
    id: row.legacy_id || row.id,
    name: row.name,
    responsibleUnitId: unitLegacyId || row.responsible_unit_id,
    dayOfWeek: row.day_of_week || '',
    time: row.meeting_time || '',
    location: row.location || '',
    locationDetails: row.location_details || undefined,
    onlineUrl: row.online_url || undefined,
    status: row.status,
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
    inactivatedAt: row.inactivated_at || undefined,
  };
}

export function mapMemberRowToDomain(
  row: MemberRow,
  maps?: { unitLegacyById?: Map<string, string>; groupLegacyById?: Map<string, string> }
): Member {
  return {
    id: row.legacy_id || row.id,
    unitId: maps?.unitLegacyById?.get(row.unit_id) || row.unit_id,
    assignedGroupId: row.assigned_group_id
      ? maps?.groupLegacyById?.get(row.assigned_group_id) || row.assigned_group_id
      : undefined,
    fullName: row.full_name,
    gender: row.gender,
    birthDate: dateValueToIso(row.birth_date),
    birthDay: row.birth_day,
    birthMonth: row.birth_month,
    birthYear: row.birth_year,
    ageRange: row.age_range || undefined,
    address: row.address || undefined,
    adultOrganizationManual: row.adult_organization_manual || null,
    attendanceGroup: row.attendance_group || undefined,
    phone: row.phone || undefined,
    contactAvailability: row.contact_availability || undefined,
    participatesInAttendance: row.participates_in_attendance,
    isFriendOfChurch: row.is_friend_of_church,
    baptismDate: dateValueToIso(row.baptism_date),
    memberStatus: row.member_status,
    friendInfo: row.friend_info || undefined,
    ministrationNotes: row.ministration_notes || undefined,
    hasAaronicPriesthood: row.has_aaronic_priesthood,
    aaronicPriesthoodDate: dateValueToIso(row.aaronic_priesthood_date),
    covenantProgress: row.covenant_progress || undefined,
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
  };
}

export function mapSessionRowToDomain(
  row: AttendanceSessionRow,
  maps?: {
    unitLegacyById?: Map<string, string>;
    groupLegacyById?: Map<string, string>;
    memberLegacyById?: Map<string, string>;
  }
): AttendanceSession {
  return {
    id: row.legacy_id || row.id,
    unitId: maps?.unitLegacyById?.get(row.unit_id) || row.unit_id,
    groupId: row.group_id
      ? maps?.groupLegacyById?.get(row.group_id) || row.group_id
      : undefined,
    sessionDate: dateValueToIso(row.session_date) || '',
    visitorsCount: Number(row.visitors_count || 0),
    identifiedVisitorIds: (row.identified_visitor_ids || []).map(
      (id) => maps?.memberLegacyById?.get(id) || id
    ),
    numericCount: row.numeric_count ?? undefined,
    onlineCount: row.online_count ?? undefined,
    noSacrament: row.no_sacrament,
    isStakeConference: row.is_stake_conference,
    status: row.status,
    justificationReason: row.justification_reason || undefined,
    notes: row.notes || undefined,
    callListCountAtMeeting: row.call_list_count_at_meeting ?? undefined,
    rosterSnapshot: (row.roster_snapshot || []).map(
      (id) => maps?.memberLegacyById?.get(id) || id
    ),
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
  };
}

export function mapRecordRowToDomain(
  row: AttendanceRecordRow,
  maps?: {
    sessionLegacyById?: Map<string, string>;
    memberLegacyById?: Map<string, string>;
  }
): AttendanceRecord {
  return {
    id: row.legacy_id || row.id,
    sessionId: maps?.sessionLegacyById?.get(row.session_id) || row.session_id,
    memberId: maps?.memberLegacyById?.get(row.member_id) || row.member_id,
    present: row.present,
    memberNameSnapshot: row.member_name_snapshot,
    memberGenderSnapshot: row.member_gender_snapshot || undefined,
    memberBirthYearSnapshot: row.member_birth_year_snapshot ?? null,
    memberBirthMonthSnapshot: row.member_birth_month_snapshot ?? null,
    memberAdultOrganizationSnapshot: row.member_adult_organization_snapshot ?? null,
    attendanceGroupSnapshot: row.attendance_group_snapshot || undefined,
  };
}

export function mapSacramentalMinuteRowToDomain(
  row: SacramentalMinuteRow,
  maps?: { unitLegacyById?: Map<string, string>; groupLegacyById?: Map<string, string> }
): SacramentalMeetingRecord {
  const base = (row.content || {}) as Record<string, unknown>;
  return {
    ...(base as unknown as SacramentalMeetingRecord),
    id: row.legacy_id || row.id,
    unitId: maps?.unitLegacyById?.get(row.unit_id) || row.unit_id,
    groupId: row.group_id
      ? maps?.groupLegacyById?.get(row.group_id) || row.group_id
      : undefined,
    date: dateValueToIso(row.meeting_date) || '',
    _version: row.version,
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
  };
}
