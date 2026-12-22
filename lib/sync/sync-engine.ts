import { ConflictError, RepositoryError } from '@/lib/repositories/types';
import type {
  CreateMemberWithHistoryInput,
  SaveSessionAtomicInput,
} from '@/lib/repositories/types';
import {
  enqueueOutboxItem,
  getSyncSummary,
  listOutboxItems,
  removeOutboxItem,
  setLastSyncedAt,
  updateOutboxItem,
} from './outbox-store';
import type {
  FlushResult,
  OutboxItem,
  StorageLike,
  SyncSummary,
  SyncTransport,
} from './types';

function generateUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  throw new Error('Ambiente sem suporte a crypto.randomUUID().');
}

function extractServerVersion(message: string): number | undefined {
  const match = message.match(/atual\s+(\d+)/i);
  if (!match) return undefined;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : undefined;
}

function isAuthError(error: unknown): boolean {
  if (error instanceof RepositoryError && error.status === 401) return true;
  if (error && typeof error === 'object' && 'status' in error && (error as { status?: number }).status === 401) {
    return true;
  }
  return false;
}

function isConflictError(error: unknown): boolean {
  if (error instanceof ConflictError) return true;
  if (error instanceof RepositoryError && (error.status === 409 || error.code === '40001')) {
    return true;
  }
  if (error && typeof error === 'object') {
    const e = error as { status?: number; code?: string };
    if (e.status === 409 || e.code === '40001') return true;
  }
  return false;
}

function isTransientNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (error instanceof RepositoryError) {
    return error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504;
  }
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: number }).status;
    return status === 0 || status === 502 || status === 503 || status === 504;
  }
  return false;
}

export class OfflineSyncEngine {
  private readonly userId: string;
  private readonly transport: SyncTransport;
  private readonly storage?: StorageLike;
  private inFlight: Promise<FlushResult> | null = null;

  constructor(options: { userId: string; transport: SyncTransport; storage?: StorageLike }) {
    this.userId = options.userId.trim();
    this.transport = options.transport;
    this.storage = options.storage;
  }

  enqueueAttendanceSave(input: SaveSessionAtomicInput): OutboxItem<'save_attendance_session'> {
    const idempotencyKey = input.idempotencyKey || generateUuid();
    return enqueueOutboxItem<'save_attendance_session'>(
      this.userId,
      {
        id: generateUuid(),
        operation: 'save_attendance_session',
        idempotencyKey,
        payload: {
          ...input,
          idempotencyKey,
        },
      },
      this.storage
    );
  }

  enqueueMemberCreate(input: CreateMemberWithHistoryInput): OutboxItem<'create_member_with_history'> {
    const idempotencyKey = generateUuid();
    return enqueueOutboxItem<'create_member_with_history'>(
      this.userId,
      {
        id: generateUuid(),
        operation: 'create_member_with_history',
        idempotencyKey,
        payload: input,
      },
      this.storage
    );
  }

  listItems(): OutboxItem[] {
    return listOutboxItems(this.userId, this.storage);
  }

  getSummary(): SyncSummary {
    return getSyncSummary(this.userId, this.storage);
  }

  resolveConflictKeepRemote(itemId: string): boolean {
    return removeOutboxItem(this.userId, itemId, this.storage);
  }

  resolveConflictReapplyWithVersion(
    itemId: string,
    latestServerVersion: number
  ): OutboxItem | null {
    if (!Number.isInteger(latestServerVersion) || latestServerVersion < 1) {
      throw new Error('Versão do servidor inválida para reaplicação.');
    }
    const current = this.listItems().find((i) => i.id === itemId);
    if (!current || current.operation !== 'save_attendance_session') {
      return null;
    }
    const newKey = generateUuid();
    const attendancePayload = current.payload as SaveSessionAtomicInput;
    return updateOutboxItem(
      this.userId,
      itemId,
      {
        status: 'pending',
        idempotencyKey: newKey,
        lastError: undefined,
        serverVersion: latestServerVersion,
        payload: {
          ...attendancePayload,
          expectedVersion: latestServerVersion,
          idempotencyKey: newKey,
        },
      },
      this.storage
    );
  }

  async flush(options?: { includeAuthRequired?: boolean; includeFailed?: boolean }): Promise<FlushResult> {
    if (this.inFlight) {
      return {
        processed: 0,
        synced: 0,
        conflicts: 0,
        authRequired: 0,
        retriedLater: 0,
        failed: 0,
        skippedBusy: true,
      };
    }

    this.inFlight = this.runFlush(
      Boolean(options?.includeAuthRequired),
      Boolean(options?.includeFailed)
    );
    try {
      return await this.inFlight;
    } finally {
      this.inFlight = null;
    }
  }

  private async runFlush(includeAuthRequired: boolean, includeFailed: boolean): Promise<FlushResult> {
    const summary: FlushResult = {
      processed: 0,
      synced: 0,
      conflicts: 0,
      authRequired: 0,
      retriedLater: 0,
      failed: 0,
    };

    const items = listOutboxItems(this.userId, this.storage);
    const eligible = items.filter(
      (item) =>
        item.status === 'pending' ||
        (includeAuthRequired && item.status === 'auth_required') ||
        (includeFailed && item.status === 'failed')
    );

    for (const item of eligible) {
      summary.processed += 1;
      const attemptAt = new Date().toISOString();
      updateOutboxItem(
        this.userId,
        item.id,
        {
          status: 'syncing',
          attempts: item.attempts + 1,
          lastAttemptAt: attemptAt,
        },
        this.storage
      );

      try {
        if (item.operation === 'save_attendance_session') {
          const payload = item.payload as SaveSessionAtomicInput;
          await this.transport.saveAttendanceSession({
            ...payload,
            idempotencyKey: payload.idempotencyKey || item.idempotencyKey,
          });
        } else if (item.operation === 'create_member_with_history') {
          await this.transport.createMemberWithHistory(
            item.payload as CreateMemberWithHistoryInput
          );
        }

        removeOutboxItem(this.userId, item.id, this.storage);
        setLastSyncedAt(this.userId, new Date().toISOString(), this.storage);
        summary.synced += 1;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Erro desconhecido ao sincronizar.';

        if (isAuthError(error)) {
          updateOutboxItem(
            this.userId,
            item.id,
            { status: 'auth_required', lastError: 'Sessão expirada. Entre novamente para sincronizar.' },
            this.storage
          );
          summary.authRequired += 1;
          break;
        }

        if (isConflictError(error)) {
          updateOutboxItem(
            this.userId,
            item.id,
            {
              status: 'conflict',
              lastError: message,
              serverVersion: extractServerVersion(message),
            },
            this.storage
          );
          summary.conflicts += 1;
          continue;
        }

        if (isTransientNetworkError(error)) {
          updateOutboxItem(
            this.userId,
            item.id,
            { status: 'pending', lastError: message },
            this.storage
          );
          summary.retriedLater += 1;
          continue;
        }

        updateOutboxItem(
          this.userId,
          item.id,
          { status: 'failed', lastError: message },
          this.storage
        );
        summary.failed += 1;
      }
    }

    return summary;
  }
}
