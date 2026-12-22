import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { ConflictError, RepositoryError } from '@/lib/repositories/types';
import {
  OfflineSyncEngine,
  evaluateSafeLogoutCleanup,
  listOutboxItems,
  type StorageLike,
  type SyncTransport,
} from '@/lib/sync';

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const SEED_PATH = path.join(ROOT, 'supabase', 'seed.sql');

const IDS = {
  users: {
    presA: '10000000-0000-4000-8000-000000000001',
    liderA1: '10000000-0000-4000-8000-000000000003',
    presB: '10000000-0000-4000-8000-000000000006',
  },
  stakes: {
    a: '20000000-0000-4000-8000-00000000000a',
    b: '20000000-0000-4000-8000-00000000000b',
  },
  units: {
    a1: '30000000-0000-4000-8000-0000000000a1',
    b1: '30000000-0000-4000-8000-0000000000b1',
  },
  members: {
    a1_1: '50000000-0000-4000-8000-000000000001',
    a1_2: '50000000-0000-4000-8000-000000000002',
  },
};

const SUPABASE_SHIM_SQL = `
  do $$
  begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
      create role service_role nologin noinherit bypassrls;
    end if;
  end;
  $$;
  grant usage on schema public to anon, authenticated, service_role;
  create schema if not exists auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table if not exists auth.users (id uuid primary key, email text unique);
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create schema if not exists storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table if not exists storage.buckets (
    id text primary key, name text not null, public boolean not null default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table if not exists storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null references storage.buckets(id) on delete cascade,
    name text not null, owner uuid, created_at timestamptz not null default now(),
    unique (bucket_id, name)
  );
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
    select string_to_array(trim(both '/' from regexp_replace(name, '/[^/]+$', '')), '/');
  $$;
  grant execute on function storage.foldername(text) to anon, authenticated, service_role;
`;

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

function createPgSyncTransport(
  db: PGlite,
  userId: string,
  options?: {
    dropAckOnce?: boolean;
    failAuth?: boolean;
    failOffline?: boolean;
  }
): SyncTransport {
  let dropped = false;
  return {
    async saveAttendanceSession(input) {
      if (options?.failAuth) {
        throw new RepositoryError('Sessão expirada', { code: 'UNAUTHORIZED', status: 401 });
      }
      if (options?.failOffline) {
        throw new TypeError('Failed to fetch');
      }

      try {
        const res = await db.transaction(async (tx) => {
          await tx.query(`set local role authenticated;`);
          await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [userId]);
          const recordsJson = JSON.stringify(
            input.records.map((r) => ({
              member_id: r.memberId,
              present: r.present,
              member_name_snapshot: r.memberNameSnapshot,
              member_gender_snapshot: r.memberGenderSnapshot ?? null,
              attendance_group_snapshot: r.attendanceGroupSnapshot ?? null,
            }))
          );
          const q = await tx.query<{
            payload: {
              session_id: string;
              version: number;
              records_saved?: number;
              idempotent_replay?: boolean;
            };
          }>(
            `select public.save_attendance_session_atomic(
               $1::uuid, $2::uuid, $3::date, $4::jsonb, $5::uuid,
               $6::integer, $7::integer, $8::integer, $9::text, $10::text,
               $11::integer, $12::uuid, $13::uuid
             ) as payload;`,
            [
              input.stakeId,
              input.unitId,
              input.sessionDate,
              recordsJson,
              input.groupId ?? null,
              input.visitorsCount ?? 0,
              input.numericCount ?? null,
              input.onlineCount ?? null,
              input.status ?? 'completed',
              input.notes ?? null,
              input.expectedVersion ?? null,
              input.idempotencyKey ?? null,
              input.retroactivePermissionId ?? null,
            ]
          );
          return q.rows[0].payload;
        });

        if (options?.dropAckOnce && !dropped) {
          dropped = true;
          throw new TypeError('Conexão perdida após COMMIT (simulação de ACK perdido)');
        }

        return {
          sessionId: res.session_id,
          version: Number(res.version),
          recordsSaved: Number(res.records_saved ?? 0),
          idempotentReplay: Boolean(res.idempotent_replay),
        };
      } catch (err) {
        if (err instanceof TypeError) throw err;
        const pgErr = err as { code?: string; message?: string };
        if (pgErr.code === '40001' || (pgErr.message || '').includes('OCC_CONFLICT')) {
          throw new ConflictError(pgErr.message || 'OCC_CONFLICT');
        }
        throw new RepositoryError(pgErr.message || 'DB error', {
          code: pgErr.code || 'PG_ERROR',
          status: pgErr.code === '42501' ? 403 : pgErr.code === '22023' ? 400 : 500,
        });
      }
    },
    async createMemberWithHistory() {
      throw new Error('Not used in this test');
    },
  };
}

describe('02.06 — Sincronização offline, idempotência persistente e concorrência (PostgreSQL real)', () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SUPABASE_SHIM_SQL);
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    assert.ok(files.length >= 4, 'Esperado pelo menos 4 migrations incluindo 02.06');
    for (const file of files) {
      await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    }
    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));
  });

  after(async () => {
    await db.close();
  });

  it('1. enfileiramento offline -> reconexão -> confirmação real no PostgreSQL -> outbox zerado', async () => {
    const storage = createMemoryStorage();
    const offlineEngine = new OfflineSyncEngine({
      userId: IDS.users.liderA1,
      transport: createPgSyncTransport(db, IDS.users.liderA1, { failOffline: true }),
      storage,
    });

    offlineEngine.enqueueAttendanceSave({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-12-06',
      visitorsCount: 2,
      records: [
        { memberId: IDS.members.a1_1, present: true, memberNameSnapshot: 'Membro Sintetico 1' },
        { memberId: IDS.members.a1_2, present: false, memberNameSnapshot: 'Membro Sintetico 2' },
      ],
    });

    const firstFlush = await offlineEngine.flush();
    assert.equal(firstFlush.retriedLater, 1);
    assert.equal(firstFlush.synced, 0);
    assert.equal(offlineEngine.getSummary().pendingCount, 1);

    const onlineEngine = new OfflineSyncEngine({
      userId: IDS.users.liderA1,
      transport: createPgSyncTransport(db, IDS.users.liderA1),
      storage,
    });
    const secondFlush = await onlineEngine.flush();
    assert.equal(secondFlush.synced, 1);
    assert.equal(onlineEngine.getSummary().total, 0);

    const check = await db.query<{ cnt: string; visitors: number }>(
      `select count(*)::text as cnt, max(visitors_count) as visitors
       from public.attendance_sessions
       where unit_id = $1 and session_date = '2026-12-06';`,
      [IDS.units.a1]
    );
    assert.equal(Number(check.rows[0].cnt), 1);
    assert.equal(Number(check.rows[0].visitors), 2);
  });

  it('2. perda de ACK após commit (CREATE e UPDATE): reenvio idempotente retorna replay=true sem duplicatas', async () => {
    const storage = createMemoryStorage();
    const dropOnceTransport = createPgSyncTransport(db, IDS.users.liderA1, { dropAckOnce: true });
    const engine = new OfflineSyncEngine({
      userId: IDS.users.liderA1,
      transport: dropOnceTransport,
      storage,
    });

    const item = engine.enqueueAttendanceSave({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-12-13',
      visitorsCount: 3,
      records: [
        { memberId: IDS.members.a1_1, present: true, memberNameSnapshot: 'Membro Sintetico 1' },
      ],
    });

    // 1a tentativa grava no PostgreSQL mas perde o ACK
    const f1 = await engine.flush();
    assert.equal(f1.retriedLater, 1);
    assert.equal(engine.getSummary().pendingCount, 1);

    // 2a tentativa usa a MESMA idempotencyKey -> replay persistente
    const replayRes = await createPgSyncTransport(db, IDS.users.liderA1).saveAttendanceSession({
      ...item.payload,
      idempotencyKey: item.idempotencyKey,
    });
    assert.equal(replayRes.idempotentReplay, true);
    assert.equal(replayRes.version, 1);

    // flush também confirma e remove do outbox
    const f2 = await engine.flush();
    assert.equal(f2.synced, 1);
    assert.equal(engine.getSummary().total, 0);

    // Agora testa replay idempotente em UPDATE (v1 -> v2)
    const updateKey = crypto.randomUUID();
    const upd1 = await createPgSyncTransport(db, IDS.users.liderA1).saveAttendanceSession({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-12-13',
      expectedVersion: 1,
      idempotencyKey: updateKey,
      visitorsCount: 5,
      records: [
        { memberId: IDS.members.a1_1, present: true, memberNameSnapshot: 'Membro Sintetico 1' },
      ],
    });
    assert.equal(upd1.version, 2);
    assert.equal(upd1.idempotentReplay, false);

    const upd2 = await createPgSyncTransport(db, IDS.users.liderA1).saveAttendanceSession({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-12-13',
      expectedVersion: 1,
      idempotencyKey: updateKey,
      visitorsCount: 5,
      records: [
        { memberId: IDS.members.a1_1, present: true, memberNameSnapshot: 'Membro Sintetico 1' },
      ],
    });
    assert.equal(upd2.idempotentReplay, true);
    assert.equal(upd2.version, 2);
  });

  it('3. reuso de idempotencyKey com payload adulterado é rejeitado (22023) sem sobrescrever', async () => {
    const key = crypto.randomUUID();
    const transport = createPgSyncTransport(db, IDS.users.liderA1);

    await transport.saveAttendanceSession({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-11-29',
      idempotencyKey: key,
      visitorsCount: 1,
      records: [],
    });

    await assert.rejects(
      () =>
        transport.saveAttendanceSession({
          stakeId: IDS.stakes.a,
          unitId: IDS.units.a1,
          sessionDate: '2026-11-29',
          idempotencyKey: key,
          visitorsCount: 99,
          records: [],
        }),
      (err: unknown) => err instanceof RepositoryError && err.code === '22023'
    );
  });

  it('4. concorrência entre dois líderes: corrida CREATE e conflito UPDATE sem sobrescrita silenciosa + resoluções explícitas', async () => {
    const leaderA = createPgSyncTransport(db, IDS.users.presA);
    const leaderBStorage = createMemoryStorage();
    const leaderBTransport = createPgSyncTransport(db, IDS.users.liderA1);
    const leaderBEngine = new OfflineSyncEngine({
      userId: IDS.users.liderA1,
      transport: leaderBTransport,
      storage: leaderBStorage,
    });

    // Corrida CREATE na mesma data/unidade -> 40001 OCC_CONFLICT (sem sobrescrita)
    const created = await leaderA.saveAttendanceSession({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-11-22',
      visitorsCount: 4,
      records: [],
    });
    assert.equal(created.version, 1);

    await assert.rejects(
      () =>
        leaderBTransport.saveAttendanceSession({
          stakeId: IDS.stakes.a,
          unitId: IDS.units.a1,
          sessionDate: '2026-11-22',
          visitorsCount: 8,
          records: [],
        }),
      (err: unknown) => err instanceof ConflictError && err.status === 409
    );

    // Líder A atualiza v1 -> v2
    const updatedA = await leaderA.saveAttendanceSession({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-11-22',
      expectedVersion: 1,
      visitorsCount: 6,
      records: [],
    });
    assert.equal(updatedA.version, 2);

    // Líder B tenta enviar com expectedVersion=1 (obsoleto) -> marcado como conflict
    const conflictItem = leaderBEngine.enqueueAttendanceSave({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-11-22',
      expectedVersion: 1,
      visitorsCount: 10,
      records: [],
    });

    const fConflict = await leaderBEngine.flush();
    assert.equal(fConflict.conflicts, 1);
    const storedAfterConflict = leaderBEngine.listItems()[0];
    assert.equal(storedAfterConflict.status, 'conflict');
    assert.equal(storedAfterConflict.serverVersion, 2);

    // Resolução 1: reaplicar com versão atual (v2 -> v3)
    leaderBEngine.resolveConflictReapplyWithVersion(conflictItem.id, 2);
    const fReapply = await leaderBEngine.flush();
    assert.equal(fReapply.synced, 1);
    assert.equal(leaderBEngine.getSummary().total, 0);

    const finalRow = await db.query<{ version: number; visitors_count: number }>(
      `select version, visitors_count from public.attendance_sessions
       where unit_id = $1 and session_date = '2026-11-22';`,
      [IDS.units.a1]
    );
    assert.equal(Number(finalRow.rows[0].version), 3);
    assert.equal(Number(finalRow.rows[0].visitors_count), 10);

    // Resolução 2: manter remoto (descarte explícito)
    const discardItem = leaderBEngine.enqueueAttendanceSave({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-11-22',
      expectedVersion: 1,
      visitorsCount: 99,
      records: [],
    });
    await leaderBEngine.flush();
    assert.equal(leaderBEngine.getSummary().conflictCount, 1);
    assert.equal(leaderBEngine.resolveConflictKeepRemote(discardItem.id), true);
    assert.equal(leaderBEngine.getSummary().total, 0);
  });

  it('5. expiração de sessão (401) + recarga: preserva auth_required e retoma após reautenticação', async () => {
    const storage = createMemoryStorage();
    const expiredEngine = new OfflineSyncEngine({
      userId: IDS.users.liderA1,
      transport: createPgSyncTransport(db, IDS.users.liderA1, { failAuth: true }),
      storage,
    });

    expiredEngine.enqueueAttendanceSave({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-11-15',
      visitorsCount: 3,
      records: [],
    });

    const f1 = await expiredEngine.flush();
    assert.equal(f1.authRequired, 1);
    assert.equal(expiredEngine.getSummary().authRequiredCount, 1);

    // Simula recarga criando nova instância sobre o mesmo storage
    const reloadedEngine = new OfflineSyncEngine({
      userId: IDS.users.liderA1,
      transport: createPgSyncTransport(db, IDS.users.liderA1),
      storage,
    });
    assert.equal(reloadedEngine.getSummary().authRequiredCount, 1);

    // Sem includeAuthRequired não envia antes de reautenticação explícita
    const skipped = await reloadedEngine.flush();
    assert.equal(skipped.processed, 0);

    // Após reautenticação, sincroniza e limpa
    const resumed = await reloadedEngine.flush({ includeAuthRequired: true });
    assert.equal(resumed.synced, 1);
    assert.equal(reloadedEngine.getSummary().total, 0);
  });

  it('6. isolamento por usuário, minimização de dados sensíveis e logout seguro sem descarte silencioso', () => {
    const storage = createMemoryStorage();

    // Logout limpo quando não há pendências
    const cleanLogout = evaluateSafeLogoutCleanup(IDS.users.presA, storage);
    assert.equal(cleanLogout.cleared, true);
    assert.equal(cleanLogout.preservedPendingCount, 0);

    // Enfileira com campos sensíveis extras -> devem ser removidos antes de gravar
    const engineA = new OfflineSyncEngine({
      userId: IDS.users.liderA1,
      transport: createPgSyncTransport(db, IDS.users.liderA1, { failOffline: true }),
      storage,
    });
    engineA.enqueueAttendanceSave({
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      sessionDate: '2026-11-08',
      visitorsCount: 1,
      records: [
        {
          memberId: IDS.members.a1_1,
          present: true,
          memberNameSnapshot: 'Membro Sintetico 1',
          ...({
            ministrationNotes: 'NOTA_PASTORAL_SECRETA',
            passwordHash: 'HASH_SECRETO',
            token: 'TOKEN_SECRETO',
          } as Record<string, unknown>),
        },
      ],
    });

    const rawDump = JSON.stringify(storage.dump());
    assert.equal(rawDump.includes('NOTA_PASTORAL_SECRETA'), false);
    assert.equal(rawDump.includes('HASH_SECRETO'), false);
    assert.equal(rawDump.includes('TOKEN_SECRETO'), false);

    // Usuário B não enxerga nada do Usuário A
    assert.equal(listOutboxItems(IDS.users.presB, storage).length, 0);

    // Logout com pendências NÃO descarta silenciosamente e marca auth_required
    const safeLogout = evaluateSafeLogoutCleanup(IDS.users.liderA1, storage);
    assert.equal(safeLogout.cleared, false);
    assert.equal(safeLogout.preservedPendingCount, 1);
    const afterLogout = listOutboxItems(IDS.users.liderA1, storage);
    assert.equal(afterLogout.length, 1);
    assert.equal(afterLogout[0].status, 'auth_required');
  });

  it('7. RLS em public.sync_idempotency_keys: isolamento por ator/estaca e bloqueio total para anon', async () => {
    // Usuário A vê apenas as próprias chaves
    const ownRows = await db.transaction(async (tx) => {
      await tx.query(`set local role authenticated;`);
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [IDS.users.liderA1]);
      return (await tx.query<{ actor_user_id: string }>(`select actor_user_id from public.sync_idempotency_keys;`)).rows;
    });
    assert.ok(ownRows.length >= 1, 'Esperado chaves gravadas pelo liderA1');
    assert.ok(ownRows.every((r) => r.actor_user_id === IDS.users.liderA1));

    // Usuário B não vê nenhuma chave da Estaca A
    const crossStakeRows = await db.transaction(async (tx) => {
      await tx.query(`set local role authenticated;`);
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [IDS.users.presB]);
      return (await tx.query(`select id from public.sync_idempotency_keys;`)).rows;
    });
    assert.equal(crossStakeRows.length, 0);

    // INSERT forjado com actor_user_id diferente falha
    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.query(`set local role authenticated;`);
          await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [IDS.users.presB]);
          await tx.query(
            `insert into public.sync_idempotency_keys (
               stake_id, unit_id, actor_user_id, idempotency_key, operation, request_hash, response_payload
             ) values ($1, $2, $3, $4, 'save_attendance_session', '0123456789abcdef', '{}'::jsonb);`,
            [IDS.stakes.a, IDS.units.a1, IDS.users.liderA1, crypto.randomUUID()]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    // anon não possui permissão alguma
    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.query(`set local role anon;`);
          await tx.query(`select id from public.sync_idempotency_keys;`);
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );
  });
});
