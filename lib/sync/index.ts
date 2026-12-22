import type { DataRepositories } from '@/lib/repositories/types';
import type { SyncTransport } from './types';

export * from './types';
export * from './outbox-store';
export * from './sync-engine';

export function createRepositorySyncTransport(repos: DataRepositories): SyncTransport {
  return {
    saveAttendanceSession: (input) => repos.attendance.saveSessionAtomic(input),
    createMemberWithHistory: (input) => repos.members.createWithHistory(input),
  };
}
