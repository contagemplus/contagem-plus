import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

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
  },
  members: {
    a1_1: '50000000-0000-4000-8000-000000000001',
    a1_2: '50000000-0000-4000-8000-000000000002',
  },
  conferences: {
    a1: '91000000-0000-4000-8000-0000000000a1',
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

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

async function createMigratedDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM_SQL);
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
  }
  return db;
}

async function asAuthenticated<T>(
  db: PGlite,
  userId: string,
  fn: (tx: { query: PGlite['query'] }) => Promise<T>
): Promise<T> {
  return await db.transaction(async (tx) => {
    await tx.exec('set local role authenticated;');
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [userId]);
    return await fn(tx);
  });
}

describe('03.08 — Integridade transacional sob carga (PostgreSQL PGlite real)', () => {
  let db: PGlite;

  before(async () => {
    db = await createMigratedDb();
    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));
  });

  after(async () => {
    await db.close();
  });

  it('1. 30 gravações de frequência (save_attendance_session_atomic) com replay idempotente, OCC 40001 e zero duplicatas', async () => {
    const baseDate = new Date('2025-01-05T12:00:00Z');
    const recordsJson = JSON.stringify([
      {
        member_id: IDS.members.a1_1,
        present: true,
        member_name_snapshot: 'Membro Sintético 1',
      },
      {
        member_id: IDS.members.a1_2,
        present: false,
        member_name_snapshot: 'Membro Sintético 2',
      },
    ]);

    const latenciesMs: number[] = [];
    const createdKeys: Array<{ date: string; key: string; sessionId: string; version: number }> = [];

    // 30 domingos sintéticos distintos com gravação transacional completa
    for (let i = 0; i < 30; i++) {
      const d = new Date(baseDate.getTime() + i * 7 * 86_400_000);
      const isoDate = d.toISOString().slice(0, 10);
      const idempotencyKey = crypto.randomUUID();
      const t0 = performance.now();

      const res = await asAuthenticated(db, IDS.users.presA, async (tx) => {
        const out = await tx.query<{ result: { session_id: string; version: number; records_saved: number; idempotent_replay: boolean } }>(
          `select public.save_attendance_session_atomic(
            $1::uuid, $2::uuid, $3::date, $4::jsonb,
            null, 2, 10, 1, 'completed', 'carga-sintetica-0308',
            null, $5::uuid, null, false
          ) as result`,
          [IDS.stakes.a, IDS.units.a1, isoDate, recordsJson, idempotencyKey]
        );
        return out.rows[0].result;
      });

      latenciesMs.push(performance.now() - t0);
      assert.equal(res.records_saved, 2);
      assert.equal(res.idempotent_replay, false);
      createdKeys.push({ date: isoDate, key: idempotencyKey, sessionId: res.session_id, version: res.version });
    }

    // Replays idempotentes (primeiras 10 datas): retornam mesmo session_id e zero duplicação
    for (let i = 0; i < 10; i++) {
      const entry = createdKeys[i];
      const replay = await asAuthenticated(db, IDS.users.presA, async (tx) => {
        const out = await tx.query<{ result: { session_id: string; version: number; idempotent_replay: boolean } }>(
          `select public.save_attendance_session_atomic(
            $1::uuid, $2::uuid, $3::date, $4::jsonb,
            null, 2, 10, 1, 'completed', 'carga-sintetica-0308',
            null, $5::uuid, null, false
          ) as result`,
          [IDS.stakes.a, IDS.units.a1, entry.date, recordsJson, entry.key]
        );
        return out.rows[0].result;
      });
      assert.equal(replay.idempotent_replay, true);
      assert.equal(replay.session_id, entry.sessionId);
    }

    // Conflito OCC (40001) ao editar sessão com expected_version desatualizado
    const first = createdKeys[0];
    await assert.rejects(
      () =>
        asAuthenticated(db, IDS.users.presA, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic(
              $1::uuid, $2::uuid, $3::date, $4::jsonb,
              null, 5, 10, 1, 'completed', 'occ-stale',
              $5::integer, $6::uuid, null, false
            )`,
            [IDS.stakes.a, IDS.units.a1, first.date, recordsJson, first.version + 99, crypto.randomUUID()]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '40001'
    );

    // Verifica contagem exata (30 sessões, 60 registros) — zero duplicatas, zero perdas
    const totals = await db.query<{ sessions: string; records: string }>(`
      select
        (select count(*)::text from public.attendance_sessions where notes = 'carga-sintetica-0308') as sessions,
        (select count(*)::text from public.attendance_records r
          join public.attendance_sessions s on s.id = r.session_id
          where s.notes = 'carga-sintetica-0308') as records;
    `);
    assert.equal(Number(totals.rows[0].sessions), 30);
    assert.equal(Number(totals.rows[0].records), 60);

    const p50 = percentile(latenciesMs, 50);
    const p95 = percentile(latenciesMs, 95);
    assert.ok(p95 < 1000, `Latência p95 no PGlite excedeu orçamento local: ${p95}ms`);
    console.log(
      `[03.08-db-load] writes=30 | replays=10 | occ=40001-OK | duplicates=0 | p50=${p50}ms | p95=${p95}ms`
    );
  });

  it('2. conference_confirmation_forms/responses: FORCE RLS, isolamento cross-stake/unidade/anon e 30 respostas idempotentes', async () => {
    const rlsCheck = await db.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
      policy_count: string;
    }>(`
      select
        c.relname,
        c.relrowsecurity,
        c.relforcerowsecurity,
        (select count(*)::text from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policy_count
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname in ('conference_confirmation_forms', 'conference_confirmation_responses')
      order by c.relname;
    `);
    assert.equal(rlsCheck.rows.length, 2);
    for (const row of rlsCheck.rows) {
      assert.equal(row.relrowsecurity, true);
      assert.equal(row.relforcerowsecurity, true);
      assert.equal(Number(row.policy_count), 4);
    }

    const formId = '92000000-0000-4000-8000-000000000308';
    const formToken = 'synth-token-0308-multi-instance-check';

    await asAuthenticated(db, IDS.users.presA, async (tx) => {
      await tx.query(
        `insert into public.conference_confirmation_forms (
          id, stake_id, conference_id, token, title, status, public_config, sessions_snapshot, unit_directory_snapshot
        ) values ($1::uuid, $2::uuid, $3::uuid, $4, 'Formulário Sintético 03.08', 'open', '{}'::jsonb, '[]'::jsonb, '[]'::jsonb)`,
        [formId, IDS.stakes.a, IDS.conferences.a1, formToken]
      );

      for (let i = 0; i < 30; i++) {
        await tx.query(
          `insert into public.conference_confirmation_responses (
            stake_id, form_id, conference_id, member_name, unit_name, idempotency_key
          ) values ($1::uuid, $2::uuid, $3::uuid, $4, 'Ala Sintética', $5::uuid)`,
          [IDS.stakes.a, formId, IDS.conferences.a1, `Pessoa Sintética ${i}`, crypto.randomUUID()]
        );
      }
    });

    // presB e liderA1 veem 0 linhas; anon é bloqueado com 42501
    for (const actor of [IDS.users.presB, IDS.users.liderA1]) {
      const seen = await asAuthenticated(db, actor, async (tx) => {
        const out = await tx.query(
          `select id from public.conference_confirmation_responses where form_id = $1::uuid`,
          [formId]
        );
        return out.rows.length;
      });
      assert.equal(seen, 0);
    }

    await assert.rejects(
      () =>
        db.transaction(async (tx) => {
          await tx.exec('set local role anon;');
          await tx.query(`select id from public.conference_confirmation_forms`);
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    const dupKey = crypto.randomUUID();
    await asAuthenticated(db, IDS.users.presA, async (tx) => {
      await tx.query(
        `insert into public.conference_confirmation_responses (
          stake_id, form_id, conference_id, member_name, unit_name, idempotency_key
        ) values ($1::uuid, $2::uuid, $3::uuid, 'Única', 'Ala Sintética', $4::uuid)`,
        [IDS.stakes.a, formId, IDS.conferences.a1, dupKey]
      );
    });
    await assert.rejects(
      () =>
        asAuthenticated(db, IDS.users.presA, async (tx) => {
          await tx.query(
            `insert into public.conference_confirmation_responses (
              stake_id, form_id, conference_id, member_name, unit_name, idempotency_key
            ) values ($1::uuid, $2::uuid, $3::uuid, 'Duplicada', 'Ala Sintética', $4::uuid)`,
            [IDS.stakes.a, formId, IDS.conferences.a1, dupKey]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '23505'
    );

    const countRes = await asAuthenticated(db, IDS.users.presA, async (tx) => {
      const out = await tx.query<{ total: string }>(
        `select count(*)::text as total from public.conference_confirmation_responses where form_id = $1::uuid`,
        [formId]
      );
      return Number(out.rows[0].total);
    });
    assert.equal(countRes, 31);
  });
});
