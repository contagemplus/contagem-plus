import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { formatRedactedAggregateReport } from '@/lib/migration/cli-runner';
import { runTransactionalMigration } from '@/lib/migration/postgres-importer';
import type { SqlExecutor } from '@/lib/migration/types';

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const SEED_PATH = path.join(ROOT, 'supabase', 'seed.sql');

const IDS = {
  users: {
    presA: '10000000-0000-4000-8000-000000000001',
    sumoA1: '10000000-0000-4000-8000-000000000002',
    liderA1: '10000000-0000-4000-8000-000000000003',
  },
  stakes: {
    a: '20000000-0000-4000-8000-00000000000a',
    b: '20000000-0000-4000-8000-00000000000b',
  },
  units: {
    a1: '30000000-0000-4000-8000-0000000000a1',
    a2: '30000000-0000-4000-8000-0000000000a2',
    b1: '30000000-0000-4000-8000-0000000000b1',
  },
  members: {
    a1_1: '50000000-0000-4000-8000-000000000001',
    a1_2: '50000000-0000-4000-8000-000000000002',
    a2_1: '50000000-0000-4000-8000-000000000003',
    b1_1: '50000000-0000-4000-8000-000000000004',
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

async function createMigratedDb(withSeed: boolean): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM_SQL);
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
  }
  if (withSeed) {
    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));
  }
  return db;
}

function wrapPGliteAsExecutor(db: PGlite): SqlExecutor {
  return {
    async query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
      const res = await db.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      return await db.transaction(async (inner) => {
        const wrapped: SqlExecutor = {
          async query<R = Record<string, unknown>>(sql: string, params?: unknown[]) {
            const res = await inner.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
          transaction: async () => {
            throw new Error('Transação aninhada não suportada');
          },
        };
        return await fn(wrapped);
      });
    },
  };
}

async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  fn: (tx: { query: PGlite['query']; exec: PGlite['exec'] }) => Promise<T>
): Promise<T> {
  return await db.transaction(async (tx) => {
    await tx.exec(`set local role ${role};`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [userId ?? '']);
    return await fn(tx);
  });
}

function buildSundayBundle(): Record<string, unknown> {
  const now = '2026-12-27T12:00:00.000Z';
  return {
    schemaVersion: 2,
    storageVersion: 14,
    exportedAt: now,
    stake: {
      id: 'stake-0312-dryrun',
      name: 'Estaca Sintetica 0312',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
    units: [
      { id: 'unit-0312-a', name: 'Ala Alfa 0312', active: true, stakeId: 'stake-0312-dryrun' },
      { id: 'unit-0312-b', name: 'Ala Beta 0312', active: true, stakeId: 'stake-0312-dryrun' },
    ],
    groups: [],
    unitProfiles: [],
    members: [
      {
        id: 'mem-0312-1',
        unitId: 'unit-0312-a',
        fullName: 'Nome Ficticio Nao Vazavel',
        phone: '31999990000',
        gender: 'M',
        participatesInAttendance: true,
        memberStatus: 'membro',
        ministrationNotes: 'NOTA_SENSIVEL_0312',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem-0312-2',
        unitId: 'unit-0312-b',
        fullName: 'Outro Nome Ficticio Beta',
        gender: 'F',
        participatesInAttendance: true,
        memberStatus: 'membro',
        createdAt: now,
        updatedAt: now,
      },
    ],
    families: [],
    unitCallings: [],
    sessions: [
      {
        id: 'sess-0312-a',
        unitId: 'unit-0312-a',
        sessionDate: '2026-12-27',
        visitorsCount: 2,
        onlineCount: 1,
        status: 'completed',
        rosterSnapshot: ['mem-0312-1'],
        createdAt: now,
        updatedAt: now,
      },
    ],
    records: [
      {
        id: 'rec-0312-1',
        sessionId: 'sess-0312-a',
        memberId: 'mem-0312-1',
        present: true,
        memberNameSnapshot: 'Nome Ficticio Nao Vazavel',
      },
    ],
    sacramentalMinutes: [],
    welcomeTemplates: {},
    guideOverrides: [],
    missionaryMeetings: [],
    missionaryActions: [],
  };
}

describe('03.12 — Prontidão de domingo no PostgreSQL real (FORCE RLS + replay + dry-run 02.05)', () => {
  it('1. domingo completo com replay idempotente e acesso entre alas/estacas estritamente negado', async () => {
    const db = await createMigratedDb(true);
    try {
      const idempKey = '03120000-0000-4000-8000-000000000099';
      const recordsJson = JSON.stringify([
        { member_id: IDS.members.a1_1, present: true, member_name_snapshot: 'Pessoa Sintetica A1 Uno' },
        { member_id: IDS.members.a1_2, present: false, member_name_snapshot: 'Pessoa Sintetica A1 Dois' },
      ]);

      // Lider A1 grava sessão dominical na própria unidade
      const firstSave = await asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
        tx.query<{ res: { session_id: string; idempotent_replay: boolean; version: number } }>(
          `select public.save_attendance_session_atomic(
             $1::uuid, $2::uuid, '2026-12-27'::date, $3::jsonb,
             null::uuid, 2, 0, 1, 'completed'::text, null::text,
             null::integer, $4::uuid, null::uuid, false
           ) as res`,
          [IDS.stakes.a, IDS.units.a1, recordsJson, idempKey]
        )
      );
      const savedSessionId = firstSave.rows[0].res.session_id;
      assert.ok(savedSessionId);
      assert.equal(firstSave.rows[0].res.idempotent_replay, false);

      // Replay idempotente retorna o mesmo UUID sem duplicar registros
      const replaySave = await asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
        tx.query<{ res: { session_id: string; idempotent_replay: boolean } }>(
          `select public.save_attendance_session_atomic(
             $1::uuid, $2::uuid, '2026-12-27'::date, $3::jsonb,
             null::uuid, 2, 0, 1, 'completed'::text, null::text,
             null::integer, $4::uuid, null::uuid, false
           ) as res`,
          [IDS.stakes.a, IDS.units.a1, recordsJson, idempKey]
        )
      );
      assert.equal(replaySave.rows[0].res.session_id, savedSessionId);
      assert.equal(replaySave.rows[0].res.idempotent_replay, true);

      const totalRecs = await asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
        tx.query<{ c: number }>(
          `select count(*)::int as c from public.attendance_records where session_id = $1::uuid`,
          [savedSessionId]
        )
      );
      assert.equal(totalRecs.rows[0].c, 2);

      // Acesso de leitura entre alas (A1 -> A2) e entre estacas (A1 -> B1) deve retornar 0 linhas
      const crossUnitRead = await asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
        tx.query<{ c: number }>(
          `select count(*)::int as c from public.attendance_sessions where unit_id in ($1::uuid, $2::uuid)`,
          [IDS.units.a2, IDS.units.b1]
        )
      );
      assert.equal(crossUnitRead.rows[0].c, 0);

      // Tentativa de escrita cross-unit (liderA1 -> unitA2) deve ser negada
      await assert.rejects(
        () =>
          asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
            tx.query(
              `select public.save_attendance_session_atomic(
                 $1::uuid, $2::uuid, '2026-12-27'::date, $3::jsonb,
                 null::uuid, 1, 0, 0, 'completed'::text, null::text,
                 null::integer, null::uuid, null::uuid, false
               )`,
              [
                IDS.stakes.a,
                IDS.units.a2,
                JSON.stringify([{ member_id: IDS.members.a2_1, present: true, member_name_snapshot: 'Pessoa Sintetica A2 Uno' }]),
              ]
            )
          ),
        (err: unknown) => {
          const code = (err as { code?: string })?.code;
          return code === '42501' || code === '23503';
        }
      );

      // Sumo Conselheiro delegado apenas a A1 enxerga A1 e 0 linhas de A2/B1
      const sumoA1 = await asRole(db, 'authenticated', IDS.users.sumoA1, (tx) =>
        tx.query<{ c: number }>(
          `select count(*)::int as c from public.members where unit_id = $1::uuid`,
          [IDS.units.a1]
        )
      );
      const sumoOther = await asRole(db, 'authenticated', IDS.users.sumoA1, (tx) =>
        tx.query<{ c: number }>(
          `select count(*)::int as c from public.members where unit_id in ($1::uuid, $2::uuid)`,
          [IDS.units.a2, IDS.units.b1]
        )
      );
      assert.ok(sumoA1.rows[0].c >= 1);
      assert.equal(sumoOther.rows[0].c, 0);

      // anon negado na chamada RPC e 0 linhas em SELECT
      await assert.rejects(
        () =>
          asRole(db, 'anon', null, (tx) =>
            tx.query(
              `select public.save_attendance_session_atomic(
                 $1::uuid, $2::uuid, '2026-12-27'::date, '[]'::jsonb,
                 null::uuid, 0, 0, 0, 'completed'::text, null::text,
                 null::integer, null::uuid, null::uuid, true
               )`,
              [IDS.stakes.a, IDS.units.a1]
            )
          ),
        (err: unknown) => (err as { code?: string })?.code === '42501'
      );
    } finally {
      await db.close();
    }
  });

  it('2. reensaio do importador 02.05 em dryRun=true com bundle dominical sintético (ROLLBACK integral e relatório sem PII)', async () => {
    const db = await createMigratedDb(false);
    try {
      const bundle = buildSundayBundle();
      const result = await runTransactionalMigration(wrapPGliteAsExecutor(db), bundle, {
        dryRun: true,
      });

      assert.equal(result.dryRun, true);
      assert.equal(result.reconciliation.matched, true);
      assert.deepEqual(result.reconciliation.mismatches, []);

      const report = formatRedactedAggregateReport(result, {
        targetRef: 'staging-dryrun-0312',
        executedAt: '2026-12-27T12:00:00.000Z',
      });
      const serialized = JSON.stringify(report);
      assert.equal(report.status, 'ok');
      assert.equal(serialized.includes('Nome Ficticio Nao Vazavel'), false);
      assert.equal(serialized.includes('31999990000'), false);
      assert.equal(serialized.includes('NOTA_SENSIVEL_0312'), false);

      // Confirma ROLLBACK integral (zero escrita em disco/banco)
      const memCount = await db.query<{ c: number }>('select count(*)::int as c from public.members');
      const sessCount = await db.query<{ c: number }>('select count(*)::int as c from public.attendance_sessions');
      assert.equal(memCount.rows[0].c, 0);
      assert.equal(sessCount.rows[0].c, 0);
    } finally {
      await db.close();
    }
  });
});
