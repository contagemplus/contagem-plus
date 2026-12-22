import type {
  CreateMemberWithHistoryInput,
  SaveSessionAtomicInput,
  SaveSessionAtomicResult,
} from '@/lib/repositories/types';

export type OutboxOperationType = 'save_attendance_session' | 'create_member_with_history';

export type OutboxItemStatus =
  | 'pending'
  | 'syncing'
  | 'conflict'
  | 'auth_required'
  | 'failed';

export type OutboxPayloadMap = {
  save_attendance_session: SaveSessionAtomicInput;
  create_member_with_history: CreateMemberWithHistoryInput;
};

export interface OutboxItem<T extends OutboxOperationType = OutboxOperationType> {
  id: string;
  userId: string;
  operation: T;
  idempotencyKey: string;
  payload: OutboxPayloadMap[T];
  status: OutboxItemStatus;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
  serverVersion?: number;
  lastAttemptAt?: string;
}

export interface SyncSummary {
  userId: string;
  total: number;
  pendingCount: number;
  syncingCount: number;
  conflictCount: number;
  authRequiredCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SyncTransport {
  saveAttendanceSession(input: SaveSessionAtomicInput): Promise<SaveSessionAtomicResult>;
  createMemberWithHistory(input: CreateMemberWithHistoryInput): Promise<string>;
}

export interface LogoutCleanupResult {
  cleared: boolean;
  preservedPendingCount: number;
  storageKey: string;
}

export interface FlushResult {
  processed: number;
  synced: number;
  conflicts: number;
  authRequired: number;
  retriedLater: number;
  failed: number;
  skippedBusy?: boolean;
}
