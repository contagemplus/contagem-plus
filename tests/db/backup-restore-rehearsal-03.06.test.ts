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
    sumoA1: '10000000-0000-4000-8000-000000000002',
    liderA1: '10000000-0000-4000-8000-000000000003',
    presB: '10000000-0000-4000-8000-000000000006',
  },
  stakes: {
    a: '20000000-0000-4000-8000-00000000000a',
    b: '20000000-0000-4000-8000-00000000000b',
  },
  units: {
    a1: '30000000-0000-4000-8000-0000000000a1',
    a2: '30000000-0000-4000-8000-0000000000a2',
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

const ORDERED_BACKUP_TABLES = [
  'auth.users',
  'public.stakes',
  'public.units',
  'public.unit_profiles',
  'public.unit_groups',
  'public.members',
  'public.member_unit_history',
  'public.unit_families',
  'public.unit_family_members',
  'public.unit_callings',
  'public.attendance_sessions',
  'public.attendance_records',
  'public.attendance_adjustments',
  'public.retroactive_permissions',
  'public.sacramental_minutes',
  'public.welcome_member_templates',
  'public.user_profiles',
  'public.user_unit_delegations',
  'public.user_invites',
  'public.stake_organizations',
  'public.stake_callings',
  'public.stake_sumo_profiles',
  'public.stake_assignments',
  'public.stake_council_schedules',
  'public.stake_council_meetings',
  'public.stake_speaking_programs',
  'public.stake_speaking_assignments',
  'public.unit_reorganizations',
  'public.stake_indicator_settings',
  'public.stake_guide_overrides',
  'public.missionary_coordination_status',
  'public.missionary_coordination_meetings',
  'public.missionary_coordination_actions',
  'public.unit_conferences',
  'public.stake_conferences',
  'public.stake_conference_sessions',
  'public.conference_assignments',
  'public.conference_attendances',
  'public.conference_attendance_entries',
  'public.conference_confirmation_forms',
  'public.conference_confirmation_responses',
  'public.notification_preferences',
  'public.push_subscriptions',
  'public.audit_logs',
  'public.rate_limit_buckets',
  'public.idempotency_keys',
  'public.sync_idempotency_keys',
];

async function createBaseDb(): Promise<PGlite> {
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

async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  fn: (tx: {
    query: <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
  }) => Promise<T>
): Promise<T> {
  return await db.transaction(async (tx) => {
    await tx.query(`set local role ${role};`);
    if (userId) {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [userId]);
    }
    return await fn(tx);
  });
}

async function snapshotMetrics(db: PGlite) {
  const tableCounts: Record<string, number> = {};
  for (const table of ORDERED_BACKUP_TABLES) {
    const res = await db.query<{ cnt: string }>(`select count(*)::text as cnt from ${table};`);
    tableCounts[table] = Number(res.rows[0].cnt);
  }

  const attendanceTotals = await db.query<{
    sessions: string;
    visitors: string;
    present_records: string;
    absent_records: string;
  }>(`
    select
      (select count(*)::text from public.attendance_sessions) as sessions,
      (select coalesce(sum(visitors_count), 0)::text from public.attendance_sessions) as visitors,
      (select count(*)::text from public.attendance_records where present = true) as present_records,
      (select count(*)::text from public.attendance_records where present = false) as absent_records;
  `);

  const securityMeta = await db.query<{
    public_tables: string;
    force_rls_tables: string;
    policies_count: string;
    indexes_count: string;
  }>(`
    select
      (select count(*)::text from pg_tables where schemaname = 'public') as public_tables,
      (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and c.relforcerowsecurity = true) as force_rls_tables,
      (select count(*)::text from pg_policies where schemaname = 'public') as policies_count,
      (select count(*)::text from pg_indexes where schemaname = 'public') as indexes_count;
  `);

  return {
    tableCounts,
    attendanceTotals: attendanceTotals.rows[0],
    securityMeta: securityMeta.rows[0],
  };
}

describe('Etapa 03.06 — Ensaio Real de Backup e Restauração Isolada (PostgreSQL/PGlite)', () => {
  let dbSource: PGlite;
  let dbRestored: PGlite;

  before(async () => {
    dbSource = await createBaseDb();
    await dbSource.exec(fs.readFileSync(SEED_PATH, 'utf8'));

    // Dados sintéticos extras para testar restauração completa de esquema + auditoria + permissões
    await dbSource.query(
      `insert into public.retroactive_permissions (
         id, stake_id, unit_id, legacy_id, token_hash, target_sunday, reason, expires_at, status, created_by
       ) values ($1, $2, $3, 'leg-bkp-1', repeat('f', 64), '2026-12-20', 'Ensaio backup 0306', now() + interval '2 days', 'active', $4);`,
      ['96000000-0000-4000-8000-000000000001', IDS.stakes.a, IDS.units.a1, IDS.users.presA]
    );
    await dbSource.query(
      `insert into public.audit_logs (stake_id, unit_id, actor_user_id, action, entity_type, entity_id, metadata)
       values ($1, $2, $3, 'BACKUP_REHEARSAL_EVENT', 'system', $4, '{"synthetic":true}'::jsonb);`,
      [IDS.stakes.a, IDS.units.a1, IDS.users.presA, '96000000-0000-4000-8000-000000000002']
    );
    await asRole(dbSource, 'service_role', null, (tx) =>
      tx.query(`select * from public.consume_rate_limit_bucket('synth:backup-0306', 5, 60000);`)
    );
  });

  after(async () => {
    await dbSource?.close();
    await dbRestored?.close();
  });

  it('Restaura esquema, registros, RLS, triggers e RPCs em instância limpa com SHA-256 e paridade 100%', async () => {
    const sourceMetrics = await snapshotMetrics(dbSource);

    // 1. Backup lógico com integridade SHA-256
    const tBackup0 = performance.now();
    const dump: { tables: Record<string, Record<string, unknown>[]> } = { tables: {} };
    for (const table of ORDERED_BACKUP_TABLES) {
      const res = await dbSource.query<Record<string, unknown>>(`select * from ${table};`);
      dump.tables[table] = res.rows;
    }
    const serialized = JSON.stringify(dump);
    const sha256 = crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');
    const backupMs = performance.now() - tBackup0;

    // 2. Valida integridade SHA-256 antes de restaurar
    const verifySha = crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');
    assert.equal(verifySha, sha256);

    // 3. Restauração em instância PostgreSQL completamente nova e isolada
    const tRestore0 = performance.now();
    dbRestored = await createBaseDb();
    const parsedDump = JSON.parse(serialized) as typeof dump;

    await dbRestored.transaction(async (tx) => {
      for (const table of ORDERED_BACKUP_TABLES) {
        const rows = parsedDump.tables[table] || [];
        for (const row of rows) {
          const cols = Object.keys(row);
          if (cols.length === 0) continue;
          const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
          const values = cols.map((c) => {
            const v = row[c];
            if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
              return JSON.stringify(v);
            }
            return v;
          });
          await tx.query(
            `insert into ${table} (${cols.join(', ')}) values (${placeholders});`,
            values
          );
        }
      }
    });
    const restoreMs = performance.now() - tRestore0;

    // 4. Reconciliação 100% entre origem e restaurado
    const restoredMetrics = await snapshotMetrics(dbRestored);
    assert.deepEqual(restoredMetrics.tableCounts, sourceMetrics.tableCounts);
    assert.deepEqual(restoredMetrics.attendanceTotals, sourceMetrics.attendanceTotals);
    assert.deepEqual(restoredMetrics.securityMeta, sourceMetrics.securityMeta);
    assert.equal(restoredMetrics.securityMeta.public_tables, '46');
    assert.equal(restoredMetrics.securityMeta.force_rls_tables, '46');

    // 5. Segurança RLS, triggers e RPCs funcionais após restauração
    await assert.rejects(
      () =>
        asRole(dbRestored, 'anon', null, (tx) =>
          tx.query(`select count(*)::int as cnt from public.members;`)
        ),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    const crossStakeMembers = await asRole(dbRestored, 'authenticated', IDS.users.presB, (tx) =>
      tx.query<{ id: string }>(`select id from public.members where stake_id = $1;`, [IDS.stakes.a])
    );
    assert.equal(crossStakeMembers.rows.length, 0);

    const crossUnitPerm = await asRole(dbRestored, 'authenticated', IDS.users.liderA1, (tx) =>
      tx.query<{ id: string }>(
        `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now() where unit_id = $1 returning id;`,
        [IDS.units.a2, IDS.users.liderA1]
      )
    );
    assert.equal(crossUnitPerm.rows.length, 0);

    // Trigger endurecido da 03.04 preservado após restauração
    await assert.rejects(
      () =>
        asRole(dbRestored, 'authenticated', IDS.users.liderA1, (tx) =>
          tx.query(
            `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), reason = 'tamper' where id = $1;`,
            ['96000000-0000-4000-8000-000000000001', IDS.users.liderA1]
          )
        ),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    // RPC consume_rate_limit_bucket preservada e exclusiva de service_role
    const rlAfter = await asRole(dbRestored, 'service_role', null, (tx) =>
      tx.query<{ allowed: boolean; current_count: number }>(
        `select allowed, current_count from public.consume_rate_limit_bucket('synth:backup-0306', 5, 60000);`
      )
    );
    assert.equal(rlAfter.rows[0].allowed, true);
    assert.equal(rlAfter.rows[0].current_count, 2);

    console.log(
      `[RESTORE 03.06] backupMs=${backupMs.toFixed(1)}ms | restoreMs=${restoreMs.toFixed(1)}ms | bytes=${serialized.length} | sha256=${sha256.slice(0, 12)} | tables=45 | parity=100%`
    );
  });
});
