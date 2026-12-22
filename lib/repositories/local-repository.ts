import { db } from '@/lib/storage';
import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
  Unit,
} from '@/lib/types';
import {
  RepositoryError,
  type DataRepositories,
  type ListAttendanceSessionsOptions,
  type ListPageOptions,
  type SaveSessionAtomicInput,
  type SaveSessionAtomicResult,
} from './types';

function applyLocalPage<T>(items: T[], options?: ListPageOptions): T[] {
  if (!options) return items;
  const offset =
    Number.isFinite(options.offset) && (options.offset ?? 0) >= 0
      ? Math.floor(options.offset ?? 0)
      : 0;
  if (options.limit === undefined) {
    return offset > 0 ? items.slice(offset) : items;
  }
  const limit =
    Number.isFinite(options.limit) && options.limit >= 1
      ? Math.min(Math.floor(options.limit), 1000)
      : 500;
  return items.slice(offset, offset + limit);
}

export function createLocalRepositories(): DataRepositories {
  return {
    backend: 'local',

    units: {
      async listByStake(stakeId: string): Promise<Unit[]> {
        return db.getUnitsByStake(stakeId);
      },
      async getById(unitId: string): Promise<Unit | null> {
        return db.getUnit(unitId) ?? null;
      },
    },

    members: {
      async listByUnit(unitId: string, options?: ListPageOptions): Promise<Member[]> {
        return applyLocalPage(db.getMembers(unitId), options);
      },
      async createWithHistory(input): Promise<string> {
        const now = new Date().toISOString();
        const id =
          input.legacyId ||
          (typeof globalThis.crypto?.randomUUID === 'function'
            ? globalThis.crypto.randomUUID()
            : `mem_${Date.now()}`);
        const member: Member = {
          id,
          unitId: input.unitId,
          fullName: input.fullName,
          gender: input.gender,
          participatesInAttendance: true,
          memberStatus: input.memberStatus || 'membro',
          unitHistory: [
            {
              unitId: input.unitId,
              startDate: input.startDate,
              notes: 'Registro inicial',
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        db.saveMember(member);
        return id;
      },
    },

    attendance: {
      async listSessionsByUnit(
        unitId: string,
        options?: ListAttendanceSessionsOptions
      ): Promise<AttendanceSession[]> {
        let sessions = db.getAllSessionsForUnit(unitId);
        if (options?.fromDate) {
          sessions = sessions.filter((s) => s.sessionDate >= options.fromDate!);
        }
        if (options?.toDate) {
          sessions = sessions.filter((s) => s.sessionDate <= options.toDate!);
        }
        return applyLocalPage(sessions, options);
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
        const grouped: Record<string, AttendanceRecord[]> = {};
        for (const id of uniqueIds) {
          grouped[id] = db.getRecordsForSession(id);
        }
        return grouped;
      },
      async saveSessionAtomic(input: SaveSessionAtomicInput): Promise<SaveSessionAtomicResult> {
        const now = new Date().toISOString();
        const existing = db
          .getAllSessionsForUnit(input.unitId)
          .find(
            (s) =>
              s.sessionDate === input.sessionDate &&
              (s.groupId || null) === (input.groupId || null)
          );

        const sessionId =
          existing?.id ||
          (typeof globalThis.crypto?.randomUUID === 'function'
            ? globalThis.crypto.randomUUID()
            : `sess_${Date.now()}`);

        const session: AttendanceSession = {
          id: sessionId,
          unitId: input.unitId,
          groupId: input.groupId || undefined,
          sessionDate: input.sessionDate,
          visitorsCount: input.visitorsCount ?? 0,
          numericCount: input.numericCount ?? undefined,
          onlineCount: input.onlineCount ?? undefined,
          status: input.status ?? 'completed',
          notes: input.notes ?? undefined,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };

        try {
          const records = input.records.map((r) => ({
            id: `${sessionId}_${r.memberId}`,
            sessionId,
            memberId: r.memberId,
            present: r.present,
            memberNameSnapshot: r.memberNameSnapshot,
            memberGenderSnapshot: r.memberGenderSnapshot || undefined,
            attendanceGroupSnapshot: undefined,
          }));
          db.saveSession(session, records);
          return {
            sessionId,
            version: (input.expectedVersion ?? 0) + 1,
            recordsSaved: records.length,
            idempotentReplay: false,
          };
        } catch (err) {
          throw new RepositoryError(
            err instanceof Error ? err.message : 'Falha ao salvar frequência local.'
          );
        }
      },
    },

    sacramentalMinutes: {
      async listByUnit(
        unitId: string,
        options?: ListPageOptions
      ): Promise<SacramentalMeetingRecord[]> {
        return applyLocalPage(SacramentalMinutesService.getAll(unitId), options);
      },
    },
  };
}
