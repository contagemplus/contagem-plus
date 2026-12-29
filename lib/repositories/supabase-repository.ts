import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
  Unit,
} from '@/lib/types';
import {
  mapMemberRowToDomain,
  mapRecordRowToDomain,
  mapSacramentalMinuteRowToDomain,
  mapSessionRowToDomain,
  mapUnitRowToDomain,
  type AttendanceRecordRow,
  type AttendanceSessionRow,
  type MemberRow,
  type SacramentalMinuteRow,
  type UnitRow,
} from './mappers';
import {
  ConflictError,
  RepositoryError,
  type DataRepositories,
  type ListAttendanceSessionsOptions,
  type ListPageOptions,
  type SaveSessionAtomicInput,
  type SaveSessionAtomicResult,
} from './types';
import { formatBrazilianPersonName } from '../utils/name-formatting';

export const UNIT_COLUMNS = 'id, stake_id, legacy_id, name, active';

export const MEMBER_COLUMNS = [
  'id',
  'stake_id',
  'unit_id',
  'assigned_group_id',
  'legacy_id',
  'full_name',
  'gender',
  'birth_date',
  'birth_day',
  'birth_month',
  'birth_year',
  'age_range',
  'address',
  'adult_organization_manual',
  'attendance_group',
  'phone',
  'contact_availability',
  'participates_in_attendance',
  'is_friend_of_church',
  'baptism_date',
  'member_status',
  'friend_info',
  'ministration_notes',
  'has_aaronic_priesthood',
  'aaronic_priesthood_date',
  'covenant_progress',
  'created_at',
  'updated_at',
].join(', ');

export const ATTENDANCE_SESSION_COLUMNS = [
  'id',
  'stake_id',
  'unit_id',
  'group_id',
  'legacy_id',
  'session_date',
  'visitors_count',
  'identified_visitor_ids',
  'numeric_count',
  'online_count',
  'no_sacrament',
  'is_stake_conference',
  'status',
  'justification_reason',
  'notes',
  'call_list_count_at_meeting',
  'roster_snapshot',
  'created_at',
  'updated_at',
].join(', ');

export const ATTENDANCE_RECORD_COLUMNS = [
  'id',
  'stake_id',
  'unit_id',
  'session_id',
  'member_id',
  'legacy_id',
  'present',
  'member_name_snapshot',
  'member_gender_snapshot',
  'member_birth_year_snapshot',
  'member_birth_month_snapshot',
  'member_adult_organization_snapshot',
  'attendance_group_snapshot',
].join(', ');

export const SACRAMENTAL_MINUTE_COLUMNS = [
  'id',
  'stake_id',
  'unit_id',
  'group_id',
  'legacy_id',
  'meeting_date',
  'content',
  'version',
  'created_at',
  'updated_at',
].join(', ');

const DEFAULT_PAGE_LIMIT = 500;
const MAX_PAGE_LIMIT = 1000;
const SESSION_BATCH_CHUNK_SIZE = 100;

function resolvePageRange(options?: ListPageOptions): { from: number; to: number } {
  const rawOffset = options?.offset ?? 0;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
  const rawLimit = options?.limit ?? (options ? DEFAULT_PAGE_LIMIT : MAX_PAGE_LIMIT);
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), MAX_PAGE_LIMIT)
      : DEFAULT_PAGE_LIMIT;
  return { from: offset, to: offset + limit - 1 };
}

function translateSupabaseError(error: { code?: string; message?: string }): Error {
  if (error.code === '40001' || (error.message || '').includes('OCC_CONFLICT')) {
    return new ConflictError(error.message || 'Conflito de versão ao salvar registro.');
  }
  const status = error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 500;
  return new RepositoryError(error.message || 'Erro ao acessar banco Supabase.', {
    code: error.code || 'SUPABASE_ERROR',
    status,
  });
}

export function createSupabaseRepositories(client: SupabaseClient): DataRepositories {
  return {
    backend: 'supabase',

    units: {
      async listByStake(stakeId: string): Promise<Unit[]> {
        const { data, error } = await client
          .from('units')
          .select(UNIT_COLUMNS)
          .eq('stake_id', stakeId)
          .order('name', { ascending: true });
        if (error) throw translateSupabaseError(error);
        return ((data || []) as unknown as UnitRow[]).map((row) => mapUnitRowToDomain(row));
      },

      async getById(unitId: string): Promise<Unit | null> {
        const { data, error } = await client
          .from('units')
          .select(UNIT_COLUMNS)
          .eq('id', unitId)
          .maybeSingle();
        if (error) throw translateSupabaseError(error);
        return data ? mapUnitRowToDomain(data as unknown as UnitRow) : null;
      },
    },

    members: {
      async listByUnit(unitId: string, options?: ListPageOptions): Promise<Member[]> {
        const { from, to } = resolvePageRange(options);
        const { data, error } = await client
          .from('members')
          .select(MEMBER_COLUMNS)
          .eq('unit_id', unitId)
          .is('archived_at', null)
          .order('full_name', { ascending: true })
          .range(from, to);
        if (error) throw translateSupabaseError(error);
        return ((data || []) as unknown as MemberRow[]).map((row) => mapMemberRowToDomain(row));
      },

      async createWithHistory(input): Promise<string> {
        const { data, error } = await client.rpc('create_member_with_history', {
          p_stake_id: input.stakeId,
          p_unit_id: input.unitId,
          p_full_name: formatBrazilianPersonName(input.fullName),
          p_gender: input.gender,
          p_start_date: input.startDate,
          p_member_status: input.memberStatus || 'membro',
          p_legacy_id: input.legacyId || null,
        });
        if (error) throw translateSupabaseError(error);
        return String(data);
      },
    },

    attendance: {
      async listSessionsByUnit(
        unitId: string,
        options?: ListAttendanceSessionsOptions
      ): Promise<AttendanceSession[]> {
        const { from, to } = resolvePageRange(options);
        let query = client
          .from('attendance_sessions')
          .select(ATTENDANCE_SESSION_COLUMNS)
          .eq('unit_id', unitId);

        if (options?.fromDate) {
          query = query.gte('session_date', options.fromDate);
        }
        if (options?.toDate) {
          query = query.lte('session_date', options.toDate);
        }

        const { data, error } = await query
          .order('session_date', { ascending: false })
          .range(from, to);
        if (error) throw translateSupabaseError(error);
        return ((data || []) as unknown as AttendanceSessionRow[]).map((row) =>
          mapSessionRowToDomain(row)
        );
      },

      async listRecordsBySessionIds(
        sessionIds: string[]
      ): Promise<Record<string, AttendanceRecord[]>> {
        const uniqueIds = Array.from(
          new Set(
            sessionIds
              .map((id) => (typeof id === 'string' ? id.trim() : ''))
              .filter(Boolean)
          )
        );
        if (uniqueIds.length === 0) {
          return {};
        }

        const grouped: Record<string, AttendanceRecord[]> = {};
        for (const id of uniqueIds) {
          grouped[id] = [];
        }

        for (let i = 0; i < uniqueIds.length; i += SESSION_BATCH_CHUNK_SIZE) {
          const chunk = uniqueIds.slice(i, i + SESSION_BATCH_CHUNK_SIZE);
          const pageSize = 1000;
          const seenRecordIds = new Set<string>();

          for (let page = 0; page < 100; page += 1) {
            const from = page * pageSize;
            const to = from + pageSize - 1;
            const baseQuery = client
              .from('attendance_records')
              .select(ATTENDANCE_RECORD_COLUMNS)
              .in('session_id', chunk) as unknown as {
              order?: (col: string, opts: { ascending: boolean }) => {
                range?: (f: number, t: number) => Promise<{
                  data: unknown[] | null;
                  error: Parameters<typeof translateSupabaseError>[0] | null;
                }>;
              } & PromiseLike<{
                data: unknown[] | null;
                error: Parameters<typeof translateSupabaseError>[0] | null;
              }>;
              range?: (f: number, t: number) => Promise<{
                data: unknown[] | null;
                error: Parameters<typeof translateSupabaseError>[0] | null;
              }>;
            } & PromiseLike<{
              data: unknown[] | null;
              error: Parameters<typeof translateSupabaseError>[0] | null;
            }>;

            const orderedQuery =
              typeof baseQuery.order === 'function'
                ? baseQuery.order('id', { ascending: true })
                : baseQuery;
            const canPaginate = typeof orderedQuery.range === 'function';
            const { data, error } = canPaginate
              ? await orderedQuery.range!(from, to)
              : await orderedQuery;
            if (error) throw translateSupabaseError(error);

            const rows = (data || []) as unknown as AttendanceRecordRow[];
            for (const row of rows) {
              if (row.id && seenRecordIds.has(row.id)) continue;
              if (row.id) seenRecordIds.add(row.id);
              const record = mapRecordRowToDomain(row);
              if (!grouped[record.sessionId]) {
                grouped[record.sessionId] = [];
              }
              grouped[record.sessionId].push(record);
            }

            if (!canPaginate || rows.length < pageSize) {
              break;
            }
          }
        }

        return grouped;
      },

      async saveSessionAtomic(input: SaveSessionAtomicInput): Promise<SaveSessionAtomicResult> {
        const { data, error } = await client.rpc('save_attendance_session_atomic', {
          p_stake_id: input.stakeId,
          p_unit_id: input.unitId,
          p_session_date: input.sessionDate,
          p_records: input.records.map((r) => ({
            member_id: r.memberId,
            present: r.present,
            member_name_snapshot: r.memberNameSnapshot,
            member_gender_snapshot: r.memberGenderSnapshot || null,
            attendance_group_snapshot: r.attendanceGroupSnapshot || null,
          })),
          p_group_id: input.groupId || null,
          p_visitors_count: input.visitorsCount ?? 0,
          p_numeric_count: input.numericCount ?? null,
          p_online_count: input.onlineCount ?? null,
          p_status: input.status ?? 'completed',
          p_notes: input.notes ?? null,
          p_expected_version: input.expectedVersion ?? null,
          p_idempotency_key: input.idempotencyKey ?? null,
          p_retroactive_permission_id: input.retroactivePermissionId ?? null,
          p_allow_empty_records: input.allowEmptyRecords ?? false,
        });

        if (error) throw translateSupabaseError(error);
        const res = (data || {}) as {
          session_id: string;
          version: number;
          records_saved?: number;
          idempotent_replay?: boolean;
        };

        return {
          sessionId: res.session_id,
          version: Number(res.version || 1),
          recordsSaved: Number(res.records_saved || 0),
          idempotentReplay: Boolean(res.idempotent_replay),
        };
      },
    },

    sacramentalMinutes: {
      async listByUnit(
        unitId: string,
        options?: ListPageOptions
      ): Promise<SacramentalMeetingRecord[]> {
        const { from, to } = resolvePageRange(options);
        const { data, error } = await client
          .from('sacramental_minutes')
          .select(SACRAMENTAL_MINUTE_COLUMNS)
          .eq('unit_id', unitId)
          .order('meeting_date', { ascending: false })
          .range(from, to);
        if (error) throw translateSupabaseError(error);
        return ((data || []) as unknown as SacramentalMinuteRow[]).map((row) =>
          mapSacramentalMinuteRowToDomain(row)
        );
      },
    },
  };
}
