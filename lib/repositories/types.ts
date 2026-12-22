export class RepositoryError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, options?: { code?: string; status?: number }) {
    super(message);
    this.name = 'RepositoryError';
    this.code = options?.code ?? 'REPOSITORY_ERROR';
    this.status = options?.status ?? 500;
  }
}

export class ConflictError extends RepositoryError {
  readonly expectedVersion?: number;
  readonly currentVersion?: number;

  constructor(
    message: string,
    options?: { expectedVersion?: number; currentVersion?: number }
  ) {
    super(message, { code: 'OCC_CONFLICT', status: 409 });
    this.name = 'ConflictError';
    this.expectedVersion = options?.expectedVersion;
    this.currentVersion = options?.currentVersion;
  }
}

export interface SaveSessionAtomicInput {
  stakeId: string;
  unitId: string;
  sessionDate: string;
  groupId?: string | null;
  visitorsCount?: number;
  numericCount?: number | null;
  onlineCount?: number | null;
  status?: 'completed' | 'no_meeting' | 'not_recorded';
  notes?: string | null;
  expectedVersion?: number | null;
  idempotencyKey?: string | null;
  retroactivePermissionId?: string | null;
  allowEmptyRecords?: boolean;
  records: Array<{
    memberId: string;
    present: boolean;
    memberNameSnapshot: string;
    memberGenderSnapshot?: 'M' | 'F' | null;
    attendanceGroupSnapshot?: string | null;
  }>;
}

export interface SaveSessionAtomicResult {
  sessionId: string;
  version: number;
  recordsSaved: number;
  idempotentReplay: boolean;
}

import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
  Unit,
} from '@/lib/types';

export interface ListPageOptions {
  limit?: number;
  offset?: number;
}

export interface ListAttendanceSessionsOptions extends ListPageOptions {
  fromDate?: string;
  toDate?: string;
}

export interface UnitsRepository {
  listByStake(stakeId: string): Promise<Unit[]>;
  getById(unitId: string): Promise<Unit | null>;
}

export interface CreateMemberWithHistoryInput {
  stakeId: string;
  unitId: string;
  fullName: string;
  gender: 'M' | 'F';
  startDate: string;
  memberStatus?: 'amigo_da_igreja' | 'novo_membro' | 'membro';
  legacyId?: string;
}

export interface MembersRepository {
  listByUnit(unitId: string, options?: ListPageOptions): Promise<Member[]>;
  createWithHistory(input: CreateMemberWithHistoryInput): Promise<string>;
}

export interface AttendanceRepository {
  listSessionsByUnit(
    unitId: string,
    options?: ListAttendanceSessionsOptions
  ): Promise<AttendanceSession[]>;
  listRecordsBySessionIds(sessionIds: string[]): Promise<Record<string, AttendanceRecord[]>>;
  saveSessionAtomic(input: SaveSessionAtomicInput): Promise<SaveSessionAtomicResult>;
}

export interface SacramentalMinutesRepository {
  listByUnit(unitId: string, options?: ListPageOptions): Promise<SacramentalMeetingRecord[]>;
}

export interface DataRepositories {
  backend: 'local' | 'supabase';
  units: UnitsRepository;
  members: MembersRepository;
  attendance: AttendanceRepository;
  sacramentalMinutes: SacramentalMinutesRepository;
}
