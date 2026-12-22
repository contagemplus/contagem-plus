import { db } from '@/lib/storage';
import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';
import type {
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
  Unit,
} from '@/lib/types';
import {
  RepositoryError,
  type DataRepositories,
  type SaveSessionAtomicInput,
  type SaveSessionAtomicResult,
} from './types';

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
      async listByUnit(unitId: string): Promise<Member[]> {
        return db.getMembers(unitId);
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
      async listSessionsByUnit(unitId: string): Promise<AttendanceSession[]> {
        return db.getAllSessionsForUnit(unitId);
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
      async listByUnit(unitId: string): Promise<SacramentalMeetingRecord[]> {
        return SacramentalMinutesService.getAll(unitId);
      },
    },
  };
}
