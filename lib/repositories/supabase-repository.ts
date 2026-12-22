import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
  Unit,
} from '@/lib/types';
import {
  mapMemberRowToDomain,
  mapSacramentalMinuteRowToDomain,
  mapSessionRowToDomain,
  mapUnitRowToDomain,
  type AttendanceSessionRow,
  type MemberRow,
  type SacramentalMinuteRow,
  type UnitRow,
} from './mappers';
import {
  ConflictError,
  RepositoryError,
  type DataRepositories,
  type SaveSessionAtomicInput,
  type SaveSessionAtomicResult,
} from './types';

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
          .select('id, stake_id, legacy_id, name, active')
          .eq('stake_id', stakeId)
          .order('name', { ascending: true });
        if (error) throw translateSupabaseError(error);
        return ((data || []) as UnitRow[]).map((row) => mapUnitRowToDomain(row));
      },

      async getById(unitId: string): Promise<Unit | null> {
        const { data, error } = await client
          .from('units')
          .select('id, stake_id, legacy_id, name, active')
          .eq('id', unitId)
          .maybeSingle();
        if (error) throw translateSupabaseError(error);
        return data ? mapUnitRowToDomain(data as UnitRow) : null;
      },
    },

    members: {
      async listByUnit(unitId: string): Promise<Member[]> {
        const { data, error } = await client
          .from('members')
          .select('*')
          .eq('unit_id', unitId)
          .is('archived_at', null)
          .order('full_name', { ascending: true });
        if (error) throw translateSupabaseError(error);
        return ((data || []) as MemberRow[]).map((row) => mapMemberRowToDomain(row));
      },

      async createWithHistory(input): Promise<string> {
        const { data, error } = await client.rpc('create_member_with_history', {
          p_stake_id: input.stakeId,
          p_unit_id: input.unitId,
          p_full_name: input.fullName,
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
      async listSessionsByUnit(unitId: string): Promise<AttendanceSession[]> {
        const { data, error } = await client
          .from('attendance_sessions')
          .select('*')
          .eq('unit_id', unitId)
          .order('session_date', { ascending: false });
        if (error) throw translateSupabaseError(error);
        return ((data || []) as AttendanceSessionRow[]).map((row) => mapSessionRowToDomain(row));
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
      async listByUnit(unitId: string): Promise<SacramentalMeetingRecord[]> {
        const { data, error } = await client
          .from('sacramental_minutes')
          .select('*')
          .eq('unit_id', unitId)
          .order('meeting_date', { ascending: false });
        if (error) throw translateSupabaseError(error);
        return ((data || []) as SacramentalMinuteRow[]).map((row) =>
          mapSacramentalMinuteRowToDomain(row)
        );
      },
    },
  };
}
