import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '@/lib/storage';
import {
  emitStorageMutation,
  registerStorageMutationHandler,
} from '@/lib/storage/mutation-bus';
import { buildDbDataFromSupabaseRows } from '@/lib/supabase/client-hydrator';
import {
  REMOTE_MUTATION_QUEUE_PREFIX,
  flushRemoteMutationQueue,
  getRemoteMutationQueueSummary,
  initSupabaseRemoteSyncBridge,
  isValidUuid,
  stopSupabaseRemoteSyncBridge,
  toSupabaseUuid,
  waitForRemoteSyncIdleForTest,
} from '@/lib/supabase/remote-sync-bridge';
import type { StorageLike } from '@/lib/sync/types';

const STAKE_ID = '20000000-0000-4000-8000-00000000000a';
const UNIT_ID = '30000000-0000-4000-8000-0000000000a1';
const USER_ID = '10000000-0000-4000-8000-000000000099';
const NOW = '2026-12-28T12:00:00.000Z';

function createMemoryStorage(): StorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

interface RecordedCall {
  kind: 'upsert' | 'insert' | 'update' | 'delete' | 'select' | 'rpc';
  target: string;
  payload?: unknown;
}

function createFakeSupabaseClient(options?: {
  onCall?: (call: RecordedCall) => void;
  existingByTable?: Record<string, unknown>;
  errorByTarget?: Record<string, { code?: string; status?: number; message?: string }>;
  delayMsByTarget?: Record<string, number>;
}): SupabaseClient {
  const makeBuilder = (table: string) => {
    let opKind: RecordedCall['kind'] = 'select';
    let opPayload: unknown;
    const execute = async () => {
      const delay = options?.delayMsByTarget?.[table] ?? 0;
      if (delay > 0) {
        await new Promise((r) => setTimeout(r, delay));
      }
      options?.onCall?.({ kind: opKind, target: table, payload: opPayload });
      const forcedError = options?.errorByTarget?.[table];
      if (forcedError && opKind !== 'select') {
        return { data: null, error: forcedError };
      }
      if (opKind === 'select') {
        const data = options?.existingByTable?.[table] ?? null;
        return { data, error: null };
      }
      return { data: { id: 'ok' }, error: null };
    };

    const builder = {
      select() {
        return builder;
      },
      eq() {
        return builder;
      },
      is() {
        return builder;
      },
      order() {
        return builder;
      },
      maybeSingle() {
        return execute();
      },
      upsert(payload: unknown) {
        opKind = 'upsert';
        opPayload = payload;
        return execute();
      },
      insert(payload: unknown) {
        opKind = 'insert';
        opPayload = payload;
        return execute();
      },
      update(payload: unknown) {
        opKind = 'update';
        opPayload = payload;
        return builder;
      },
      delete() {
        opKind = 'delete';
        return builder;
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
      ) {
        return execute().then(onfulfilled as never, onrejected);
      },
    };
    return builder;
  };

  return {
    from: (table: string) => makeBuilder(table),
    rpc: async (fnName: string, args: unknown) => {
      const delay = options?.delayMsByTarget?.[fnName] ?? 0;
      if (delay > 0) {
        await new Promise((r) => setTimeout(r, delay));
      }
      options?.onCall?.({ kind: 'rpc', target: fnName, payload: args });
      const forcedError = options?.errorByTarget?.[fnName];
      if (forcedError) {
        return { data: null, error: forcedError };
      }
      return {
        data: { session_id: '60000000-0000-4000-8000-0000000000aa', minute_id: '70000000-0000-4000-8000-0000000000aa', version: 2 },
        error: null,
      };
    },
  } as unknown as SupabaseClient;
}

afterEach(() => {
  stopSupabaseRemoteSyncBridge();
  db.clearRemoteSnapshot();
});

describe('Supabase write-through + fila offline FIFO (ponte UI → Supabase)', () => {
  it('1. toSupabaseUuid preserva UUIDs válidos e converte IDs legados de forma determinística', () => {
    const valid = '50000000-0000-4000-8000-000000000001';
    assert.equal(isValidUuid(valid), true);
    assert.equal(toSupabaseUuid(valid.toUpperCase()), valid);

    const legacyA = toSupabaseUuid('mem_legacy_123');
    const legacyB = toSupabaseUuid('mem_legacy_123');
    const legacyC = toSupabaseUuid('mem_legacy_456');
    assert.equal(isValidUuid(legacyA), true);
    assert.equal(legacyA, legacyB);
    assert.notEqual(legacyA, legacyC);
  });

  it('2. executa em ordem FIFO estrita: save_member finaliza antes de save_session referenciar o membro', async () => {
    const calls: RecordedCall[] = [];
    const storage = createMemoryStorage();
    const client = createFakeSupabaseClient({
      delayMsByTarget: { members: 25 },
      onCall: (call) => calls.push(call),
    });

    initSupabaseRemoteSyncBridge({ userId: USER_ID, stakeId: STAKE_ID }, { client, storage });

    emitStorageMutation({
      type: 'save_member',
      isNew: true,
      member: {
        id: 'mem_novo_fifo',
        unitId: UNIT_ID,
        fullName: 'Pessoa Ficticia Fifo',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
    emitStorageMutation({
      type: 'save_session',
      session: {
        id: 'sess_fifo',
        unitId: UNIT_ID,
        sessionDate: '2026-12-27',
        visitorsCount: 1,
        onlineCount: 2,
        status: 'completed',
        createdAt: NOW,
        updatedAt: NOW,
      },
      records: [
        {
          id: 'rec_1',
          sessionId: 'sess_fifo',
          memberId: 'mem_novo_fifo',
          present: true,
          memberNameSnapshot: 'Pessoa Ficticia Fifo',
        },
      ],
    });

    await waitForRemoteSyncIdleForTest();

    const memberUpsertIdx = calls.findIndex((c) => c.kind === 'upsert' && c.target === 'members');
    const sessionRpcIdx = calls.findIndex(
      (c) => c.kind === 'rpc' && c.target === 'save_attendance_session_atomic'
    );
    assert.ok(memberUpsertIdx >= 0, 'members.upsert deve ter sido chamado');
    assert.ok(sessionRpcIdx > memberUpsertIdx, 'save_attendance_session_atomic deve rodar após members.upsert');
    assert.equal(getRemoteMutationQueueSummary(USER_ID, storage).total, 0);
  });

  it('3. envia corretamente todas as entidades principais (sessão create/edit, família, chamado unit/stake, ata, perfil, grupo e settings)', async () => {
    const calls: RecordedCall[] = [];
    const storage = createMemoryStorage();
    const client = createFakeSupabaseClient({
      existingByTable: {
        sacramental_minutes: { id: '70000000-0000-4000-8000-0000000000a1', version: 3 },
      },
      onCall: (call) => calls.push(call),
    });

    initSupabaseRemoteSyncBridge({ userId: USER_ID, stakeId: STAKE_ID }, { client, storage });

    emitStorageMutation({
      type: 'save_session',
      session: {
        id: '60000000-0000-4000-8000-0000000000a1',
        unitId: UNIT_ID,
        sessionDate: '2026-12-27',
        visitorsCount: 2,
        numericCount: 10,
        onlineCount: 3,
        status: 'completed',
        _version: 2,
        createdAt: NOW,
        updatedAt: NOW,
      },
      records: [],
    });
    emitStorageMutation({
      type: 'save_family',
      family: {
        id: 'fam_1',
        unitId: UNIT_ID,
        name: 'Familia Teste',
        leaderMemberId: 'mem_1',
        members: [{ memberId: 'mem_1', role: 'pai' }],
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
    emitStorageMutation({
      type: 'save_unit_calling',
      scope: 'unit',
      calling: {
        id: 'call_u1',
        unitId: UNIT_ID,
        organization: 'Bispado',
        title: 'Bispo',
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
    emitStorageMutation({
      type: 'save_unit_calling',
      scope: 'stake',
      calling: {
        id: 'call_s1',
        unitId: STAKE_ID,
        organization: 'Presidência',
        title: 'Presidente',
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
    emitStorageMutation({
      type: 'save_sacramental_minute',
      record: {
        id: '70000000-0000-4000-8000-0000000000a1',
        unitId: UNIT_ID,
        date: '2026-12-27',
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
    emitStorageMutation({
      type: 'save_unit_profile',
      profile: {
        unitId: UNIT_ID,
        unitType: 'ala',
        location: {},
        sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
        otherMeetings: [],
        leadership: [],
        updatedAt: NOW,
      },
    });
    emitStorageMutation({
      type: 'save_group',
      group: {
        id: 'grp_1',
        name: 'Grupo Teste',
        responsibleUnitId: UNIT_ID,
        dayOfWeek: 'Domingo',
        time: '10:00',
        location: 'Capela',
        status: 'active',
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
    emitStorageMutation({
      type: 'save_stake_indicator_settings',
      settings: { stakeId: STAKE_ID, activityMeetingsWindow: 8 },
    });

    await waitForRemoteSyncIdleForTest();

    const sessionRpc = calls.find(
      (c) => c.kind === 'rpc' && c.target === 'save_attendance_session_atomic'
    );
    assert.ok(sessionRpc);
    assert.equal((sessionRpc.payload as Record<string, unknown>).p_expected_version, 2);
    assert.equal(
      calls.some((c) => c.kind === 'select' && c.target === 'attendance_sessions'),
      false,
      'save_session não deve fazer SELECT prévio em attendance_sessions'
    );

    const minuteRpc = calls.find(
      (c) => c.kind === 'rpc' && c.target === 'save_sacramental_minute_atomic'
    );
    assert.ok(minuteRpc);
    assert.equal((minuteRpc.payload as Record<string, unknown>).p_expected_version, 3);

    const stakeCallingCall = calls.find(
      (c) =>
        c.kind === 'upsert' &&
        c.target === 'unit_callings' &&
        (c.payload as Record<string, unknown>).scope === 'stake'
    );
    assert.ok(stakeCallingCall);
    assert.equal((stakeCallingCall.payload as Record<string, unknown>).unit_id, null);

    assert.ok(calls.some((c) => c.kind === 'upsert' && c.target === 'unit_families'));
    assert.ok(calls.some((c) => c.kind === 'upsert' && c.target === 'unit_family_members'));
    assert.ok(calls.some((c) => c.kind === 'upsert' && c.target === 'unit_profiles'));
    assert.ok(calls.some((c) => c.kind === 'upsert' && c.target === 'unit_groups'));
    assert.ok(calls.some((c) => c.kind === 'upsert' && c.target === 'stake_indicator_settings'));
  });

  it('4. falha de rede persiste fila offline sanitizada (sem ministrationNotes) e sincroniza ao reconectar', async () => {
    const storage = createMemoryStorage();
    const failClient = createFakeSupabaseClient({
      errorByTarget: { members: { status: 503, message: 'network request failed' } },
    });

    initSupabaseRemoteSyncBridge({ userId: USER_ID, stakeId: STAKE_ID }, { client: failClient, storage });
    emitStorageMutation({
      type: 'save_member',
      isNew: true,
      member: {
        id: 'mem_offline_1',
        unitId: UNIT_ID,
        fullName: 'Pessoa Offline Sintetica',
        gender: 'F',
        ministrationNotes: 'NOTA_SENSIVEL_NAO_PERSISTIR_NA_FILA',
        participatesInAttendance: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
    });

    await waitForRemoteSyncIdleForTest();

    assert.equal(getRemoteMutationQueueSummary(USER_ID, storage).pendingCount, 1);
    const rawQueue = storage.dump()[`${REMOTE_MUTATION_QUEUE_PREFIX}${USER_ID}`] || '';
    assert.equal(
      rawQueue.includes('NOTA_SENSIVEL_NAO_PERSISTIR_NA_FILA'),
      false,
      'ministrationNotes não pode ser persistida na fila offline'
    );

    const okClient = createFakeSupabaseClient();
    const flushed = await flushRemoteMutationQueue(USER_ID, { client: okClient, storage });
    assert.equal(flushed.synced, 1);
    assert.equal(flushed.failed, 0);
    assert.equal(getRemoteMutationQueueSummary(USER_ID, storage).total, 0);
  });

  it('5. replaceWithRemoteSnapshot suspende o mutation bus (zero eco remoto na hidratação)', () => {
    const emitted: string[] = [];
    registerStorageMutationHandler((ev) => emitted.push(ev.type));

    const snapshot = buildDbDataFromSupabaseRows(
      {
        userId: USER_ID,
        username: 'teste_mobile',
        role: 'estaca',
        stakeId: STAKE_ID,
      },
      {
        stakes: [{ id: STAKE_ID, name: 'Estaca Sintetica A', status: 'active', created_at: NOW, updated_at: NOW }],
        units: [{ id: UNIT_ID, stake_id: STAKE_ID, name: 'Ala Sintetica A1', active: true }],
      }
    );

    db.replaceWithRemoteSnapshot(snapshot);
    assert.equal(emitted.length, 0);
  });

  it('6. erro de permissão (42501) marca item como failed com mensagem amigável sem vazar SQL/PII', async () => {
    const storage = createMemoryStorage();
    const deniedClient = createFakeSupabaseClient({
      errorByTarget: { unit_groups: { code: '42501', message: 'row-level security policy violated' } },
    });

    initSupabaseRemoteSyncBridge({ userId: USER_ID, stakeId: STAKE_ID }, { client: deniedClient, storage });
    emitStorageMutation({
      type: 'save_group',
      group: {
        id: 'grp_denied',
        name: 'Grupo Bloqueado',
        responsibleUnitId: UNIT_ID,
        dayOfWeek: 'Domingo',
        time: '09:00',
        location: 'Sala',
        status: 'active',
        createdAt: NOW,
        updatedAt: NOW,
      },
    });

    await waitForRemoteSyncIdleForTest();

    const summary = getRemoteMutationQueueSummary(USER_ID, storage);
    assert.equal(summary.failedCount, 1);
    const rawQueue = storage.dump()[`${REMOTE_MUTATION_QUEUE_PREFIX}${USER_ID}`] || '';
    assert.equal(rawQueue.includes('row-level security'), false);
    assert.equal(rawQueue.includes('Você não possui permissão'), true);
  });

  it('7. salvamentos consecutivos no mesmo cliente avançam p_expected_version automaticamente (null -> 1)', async () => {
    const calls: RecordedCall[] = [];
    const storage = createMemoryStorage();
    let rpcCount = 0;
    const client = {
      from: () => ({
        update: () => ({
          eq: async () => ({ data: null, error: null }),
        }),
      }),
      rpc: async (fnName: string, args: unknown) => {
        rpcCount += 1;
        calls.push({ kind: 'rpc', target: fnName, payload: args });
        return {
          data: {
            session_id: '60000000-0000-4000-8000-0000000000bb',
            version: rpcCount,
          },
          error: null,
        };
      },
    } as unknown as SupabaseClient;

    initSupabaseRemoteSyncBridge({ userId: USER_ID, stakeId: STAKE_ID }, { client, storage });

    emitStorageMutation({
      type: 'save_session',
      session: {
        id: '60000000-0000-4000-8000-0000000000bb',
        unitId: UNIT_ID,
        sessionDate: '2026-12-20',
        visitorsCount: 1,
        status: 'completed',
        createdAt: NOW,
        updatedAt: NOW,
      },
      records: [],
    });

    emitStorageMutation({
      type: 'save_session',
      session: {
        id: '60000000-0000-4000-8000-0000000000bb',
        unitId: UNIT_ID,
        sessionDate: '2026-12-20',
        visitorsCount: 3,
        status: 'completed',
        createdAt: NOW,
        updatedAt: NOW,
      },
      records: [],
    });

    await waitForRemoteSyncIdleForTest();

    const sessionRpcs = calls.filter(
      (c) => c.kind === 'rpc' && c.target === 'save_attendance_session_atomic'
    );
    assert.equal(sessionRpcs.length, 2);
    assert.equal((sessionRpcs[0].payload as Record<string, unknown>).p_expected_version, null);
    assert.equal((sessionRpcs[1].payload as Record<string, unknown>).p_expected_version, 1);
    assert.equal(getRemoteMutationQueueSummary(USER_ID, storage).total, 0);
  });

  it('8. conflito OCC entre dispositivos (40001 OCC_CONFLICT) marca item como failed com aviso claro em português', async () => {
    const storage = createMemoryStorage();
    const conflictClient = createFakeSupabaseClient({
      errorByTarget: {
        save_attendance_session_atomic: { code: '40001', message: 'OCC_CONFLICT' },
      },
    });

    initSupabaseRemoteSyncBridge({ userId: USER_ID, stakeId: STAKE_ID }, { client: conflictClient, storage });

    emitStorageMutation({
      type: 'save_session',
      session: {
        id: '60000000-0000-4000-8000-0000000000cc',
        unitId: UNIT_ID,
        sessionDate: '2026-12-27',
        visitorsCount: 4,
        status: 'completed',
        createdAt: NOW,
        updatedAt: NOW,
      },
      records: [],
    });

    await waitForRemoteSyncIdleForTest();

    const summary = getRemoteMutationQueueSummary(USER_ID, storage);
    assert.equal(summary.failedCount, 1);
    assert.equal(summary.pendingCount, 0);
    const rawQueue = storage.dump()[`${REMOTE_MUTATION_QUEUE_PREFIX}${USER_ID}`] || '';
    assert.equal(
      rawQueue.includes(
        'Já existe uma frequência salva ou atualizada para este domingo por outro usuário. Atualize a página para ver os dados mais recentes antes de editar.'
      ),
      true
    );
  });
});
