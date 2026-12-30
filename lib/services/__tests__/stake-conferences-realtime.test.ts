import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '@/lib/storage';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';
import {
  CONFERENCE_VISITORS_UNIT_ID,
  createStakeConference,
  createStakeConferenceSession,
  recordStakeConferenceAttendanceBatch,
  saveStakeConferenceTransmission,
  summarizeConferenceSessionContributions,
} from '@/lib/services/stake-conferences';
import {
  flushRemoteMutationQueue,
  getPendingConferenceBatchCount,
  getRemoteMutationQueueSummary,
  initSupabaseRemoteSyncBridge,
  stopSupabaseRemoteSyncBridge,
  waitForRemoteSyncIdleForTest,
} from '@/lib/supabase/remote-sync-bridge';
import type { StorageLike } from '@/lib/sync/types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('Stake Conferences — lotes auditáveis, idempotência e fila offline', () => {
  beforeEach(() => {
    stopSupabaseRemoteSyncBridge();
    db.resetDemoData();
  });

  it('agrega contribuições de múltiplos líderes sem sobrescrita e deduplica por clientOperationId', () => {
    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Teste',
      year: 2026,
      month: 11,
    });
    const session = createStakeConferenceSession(conf.id, {
      type: 'general_session',
      title: 'Sessão Geral',
      date: '2026-11-15',
    });

    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const unitA = units[0];
    const unitB = units[1];
    assert.ok(unitA && unitB);

    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: unitB.id,
      isTransmission: true,
    });

    // Líder 1 no Corredor Esquerdo
    const b1 = recordStakeConferenceAttendanceBatch({
      conferenceId: conf.id,
      sessionId: session.id,
      recordedByName: 'Líder A',
      sectorLabel: 'Corredor Esquerdo',
      deltas: [
        { unitId: unitA.id, delta: 20, clientOperationId: 'op-1-a' },
        { unitId: unitB.id, delta: 12, clientOperationId: 'op-1-b' },
        { unitId: CONFERENCE_VISITORS_UNIT_ID, delta: 3, clientOperationId: 'op-1-v' },
      ],
    });
    assert.equal(b1.insertedCount, 3);
    assert.equal(b1.totals[unitA.id], 20);
    assert.equal(b1.totals[CONFERENCE_VISITORS_UNIT_ID], 3);

    // Reenvio idempotente do mesmo batch
    const b1Replay = recordStakeConferenceAttendanceBatch({
      conferenceId: conf.id,
      sessionId: session.id,
      recordedByName: 'Líder A',
      sectorLabel: 'Corredor Esquerdo',
      deltas: [
        { unitId: unitA.id, delta: 20, clientOperationId: 'op-1-a' },
        { unitId: unitB.id, delta: 12, clientOperationId: 'op-1-b' },
      ],
    });
    assert.equal(b1Replay.insertedCount, 0);
    assert.equal(b1Replay.replayedCount, 2);

    // Líder 2 no Corredor Direito
    const b2 = recordStakeConferenceAttendanceBatch({
      conferenceId: conf.id,
      sessionId: session.id,
      recordedByName: 'Líder B',
      sectorLabel: 'Corredor Direito',
      deltas: [
        { unitId: unitA.id, delta: 15, clientOperationId: 'op-2-a' },
        { unitId: CONFERENCE_VISITORS_UNIT_ID, delta: -10, clientOperationId: 'op-2-v' },
      ],
    });
    assert.equal(b2.totals[unitA.id], 35);
    assert.equal(b2.totals[CONFERENCE_VISITORS_UNIT_ID], 0); // clamped em 0

    // Resumo de contribuições por líder/setor
    const entries = db.getConferenceAttendanceEntries(conf.id, session.id);
    const summary = summarizeConferenceSessionContributions(entries);
    assert.equal(summary.length, 2);
    const leaderA = summary.find((s) => s.recordedByName === 'Líder A');
    const leaderB = summary.find((s) => s.recordedByName === 'Líder B');
    assert.equal(leaderA?.totalAdded, 35);
    assert.equal(leaderA?.sectorLabel, 'Corredor Esquerdo');
    assert.equal(leaderB?.totalAdded, 12); // +15 - 3 (clamped)

    // Sincronização dominical local: Sede -> numericCount, Transmissão -> onlineCount, visitantes excluídos
    const sessA = db.getSessionByDate(unitA.id, '2026-11-15');
    const sessB = db.getSessionByDate(unitB.id, '2026-11-15');
    assert.equal(sessA?.numericCount, 35);
    assert.equal(sessA?.onlineCount, 0);
    assert.equal(sessB?.numericCount, 0);
    assert.equal(sessB?.onlineCount, 12);
    assert.equal(db.getSessionByDate(CONFERENCE_VISITORS_UNIT_ID, '2026-11-15'), undefined);
  });

  it('enfileira lote em falha temporária de rede e reenvia com idempotência ao reconectar', async () => {
    const storage = createMemoryStorage();
    const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    let shouldFailTransient = true;

    const fakeClient = {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        rpcCalls.push({ fn, args });
        if (shouldFailTransient) {
          return { data: null, error: { status: 503, message: 'Failed to fetch' } };
        }
        return {
          data: {
            conference_id: args.p_conference_id,
            session_id: args.p_session_id,
            batch_operation_id: args.p_batch_operation_id,
            inserted_count: 1,
            replayed_count: 0,
            idempotent_replay: false,
            sunday_synced_units: 1,
            totals: [
              {
                attendance_id: 'att-canon-1',
                unit_id: (args.p_entries as Array<{ unit_id: string }>)[0].unit_id,
                quantity: 42,
              },
            ],
          },
          error: null,
        };
      },
      from: () => ({
        update: () => ({
          eq: () => ({
            eq: async () => ({ error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const conf = createStakeConference(CONTAGEM_STAKE_ID, { title: 'Conf Offline', year: 2026, month: 5 });
    const session = createStakeConferenceSession(conf.id, {
      type: 'general_session',
      title: 'Sessão Geral',
      date: '2026-05-17',
    });
    const unitA = db.getUnitsByStake(CONTAGEM_STAKE_ID)[0];
    assert.ok(unitA);

    const prevBackend = process.env.NEXT_PUBLIC_DATA_BACKEND;
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_DATA_BACKEND = 'supabase';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-sintetica';
    try {
      initSupabaseRemoteSyncBridge(
        { userId: 'u-test-1', stakeId: CONTAGEM_STAKE_ID },
        { client: fakeClient, storage }
      );

      recordStakeConferenceAttendanceBatch({
        conferenceId: conf.id,
        sessionId: session.id,
        recordedByName: 'Líder Offline',
        sectorLabel: 'Galeria',
        deltas: [{ unitId: unitA.id, delta: 14, clientOperationId: 'op-offline-1' }],
      });

      await waitForRemoteSyncIdleForTest();

      assert.equal(getPendingConferenceBatchCount('u-test-1', conf.id, storage), 1);
      assert.equal(getRemoteMutationQueueSummary('u-test-1', storage).pendingCount, 1);

      // Recupera conexão e realiza flush
      shouldFailTransient = false;
      const flushRes = await flushRemoteMutationQueue('u-test-1', {
        client: fakeClient,
        storage,
      });
      assert.equal(flushRes.synced, 1);
      assert.equal(getPendingConferenceBatchCount('u-test-1', conf.id, storage), 0);

      // Confirma que a RPC foi chamada duas vezes com exatamente o mesmo client_operation_id
      assert.equal(rpcCalls.length, 2);
      assert.equal(rpcCalls[0].fn, 'record_conference_attendance_batch');
      const firstEntries = rpcCalls[0].args.p_entries as Array<{ client_operation_id: string }>;
      const secondEntries = rpcCalls[1].args.p_entries as Array<{ client_operation_id: string }>;
      assert.equal(firstEntries[0].client_operation_id, secondEntries[0].client_operation_id);
    } finally {
      if (prevBackend === undefined) delete process.env.NEXT_PUBLIC_DATA_BACKEND;
      else process.env.NEXT_PUBLIC_DATA_BACKEND = prevBackend;
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
    }
  });
});
