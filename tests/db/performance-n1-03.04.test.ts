import assert from 'node:assert/strict';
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
    missaoA1: '10000000-0000-4000-8000-000000000004',
    inativoA1: '10000000-0000-4000-8000-000000000005',
    presB: '10000000-0000-4000-8000-000000000006',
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

const EXPECTED_INDEXES = [
  'attendance_adjustments_created_by_idx',
  'conference_assignments_conference_idx',
  'conference_attendances_conference_idx',
  'conference_confirmation_forms_conference_idx',
  'conference_confirmation_responses_form_idx',
  'idempotency_keys_actor_idx',
  'members_assigned_group_idx',
  'missionary_meetings_created_by_idx',
  'retroactive_permissions_created_by_idx',
  'retroactive_permissions_used_by_idx',
  'sacramental_minutes_updated_by_idx',
  'stake_speaking_assignments_group_idx',
  'unit_callings_unit_idx',
  'unit_reorganizations_executed_by_idx',
  'user_invites_created_by_idx',
  'user_unit_delegations_granted_by_idx',
  'members_unit_active_full_name_idx',
  'user_profiles_username_idx',
  'rate_limit_buckets_window_reset_idx',
];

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

describe('Etapa 03.04 — Performance de Banco, Indices FK, RLS Consolidado e Rate Limit 1-RTT', () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SUPABASE_SHIM_SQL);
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    }
    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));
  });

  after(async () => {
    await db.close();
  });

  it('1. Todos os 16 indices de FK + 3 indices quentes existem e retroactive_permissions tem apenas 1 politica UPDATE', async () => {
    const idxRes = await db.query<{ indexname: string }>(
      `select indexname from pg_indexes where schemaname = 'public' and indexname = any($1::text[]);`,
      [EXPECTED_INDEXES]
    );
    const foundSet = new Set(idxRes.rows.map((r) => r.indexname));
    const missing = EXPECTED_INDEXES.filter((name) => !foundSet.has(name));
    assert.deepEqual(missing, [], `Indices ausentes: ${missing.join(', ')}`);

    const policyRes = await db.query<{ policyname: string; cmd: string; permissive: string }>(
      `select policyname, cmd, permissive
       from pg_policies
       where schemaname = 'public'
         and tablename = 'retroactive_permissions'
         and cmd = 'UPDATE';`
    );
    assert.equal(policyRes.rows.length, 1, 'Esperado exatamente 1 politica UPDATE em retroactive_permissions');
    assert.equal(policyRes.rows[0].policyname, 'retroactive_permissions_update');
  });

  it('2. Consolidacao RLS + trigger endurecido em retroactive_permissions bloqueia campos indevidos e isola unidades/estacas', async () => {
    const permA1 = '95000000-0000-4000-8000-000000000001';
    const permAdminA1 = '95000000-0000-4000-8000-000000000002';
    const permA2 = '95000000-0000-4000-8000-000000000003';
    const permExpiredA1 = '95000000-0000-4000-8000-000000000004';
    const permB1 = '95000000-0000-4000-8000-000000000005';

    await db.query(
      `insert into public.retroactive_permissions (
         id, stake_id, unit_id, legacy_id, token_hash, target_sunday, reason, expires_at, status, created_by
       ) values
         ($1, $2, $3, 'leg-a1-1', repeat('a', 64), '2026-12-20', 'Motivo sintetico A1', now() + interval '1 day', 'active', $4),
         ($5, $2, $3, 'leg-a1-2', repeat('b', 64), '2026-12-20', 'Motivo sintetico Admin', now() + interval '1 day', 'active', $4),
         ($6, $2, $7, 'leg-a2-1', repeat('c', 64), '2026-12-20', 'Motivo sintetico A2', now() + interval '1 day', 'active', $4),
         ($8, $2, $3, 'leg-a1-exp', repeat('d', 64), '2026-12-13', 'Motivo expirado A1', now() - interval '1 hour', 'active', $4),
         ($9, $10, $11, 'leg-b1-1', repeat('e', 64), '2026-12-20', 'Motivo sintetico B1', now() + interval '1 day', 'active', $12);`,
      [
        permA1,
        IDS.stakes.a,
        IDS.units.a1,
        IDS.users.presA,
        permAdminA1,
        permA2,
        IDS.units.a2,
        permExpiredA1,
        permB1,
        IDS.stakes.b,
        IDS.units.b1,
        IDS.users.presB,
      ]
    );

    // 2a. Isolamento entre estacas e unidades
    const crossStakeRes = await asRole(db, 'authenticated', IDS.users.presB, (tx) =>
      tx.query<{ id: string }>(
        `update public.retroactive_permissions set reason = 'hack' where id = $1 returning id;`,
        [permA1]
      )
    );
    assert.equal(crossStakeRes.rows.length, 0);

    const adminCrossStakeRes = await asRole(db, 'authenticated', IDS.users.presA, (tx) =>
      tx.query<{ id: string }>(
        `update public.retroactive_permissions set reason = 'hack' where id = $1 returning id;`,
        [permB1]
      )
    );
    assert.equal(adminCrossStakeRes.rows.length, 0);

    const crossUnitLiderRes = await asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
      tx.query<{ id: string }>(
        `update public.retroactive_permissions
         set status = 'used', used_by = $2, used_at = now()
         where id = $1 returning id;`,
        [permA2, IDS.users.liderA1]
      )
    );
    assert.equal(crossUnitLiderRes.rows.length, 0);

    const crossUnitSumoRes = await asRole(db, 'authenticated', IDS.users.sumoA1, (tx) =>
      tx.query<{ id: string }>(
        `update public.retroactive_permissions
         set status = 'used', used_by = $2, used_at = now()
         where id = $1 returning id;`,
        [permA2, IDS.users.sumoA1]
      )
    );
    assert.equal(crossUnitSumoRes.rows.length, 0);

    // 2b. Escopos bloqueados: missionary_coordination, usuario inativo e permissao expirada
    const missaoRes = await asRole(db, 'authenticated', IDS.users.missaoA1, (tx) =>
      tx.query<{ id: string }>(
        `update public.retroactive_permissions
         set status = 'used', used_by = $2, used_at = now()
         where id = $1 returning id;`,
        [permA1, IDS.users.missaoA1]
      )
    );
    assert.equal(missaoRes.rows.length, 0);

    const inativoRes = await asRole(db, 'authenticated', IDS.users.inativoA1, (tx) =>
      tx.query<{ id: string }>(
        `update public.retroactive_permissions
         set status = 'used', used_by = $2, used_at = now()
         where id = $1 returning id;`,
        [permA1, IDS.users.inativoA1]
      )
    );
    assert.equal(inativoRes.rows.length, 0);

    const expiredRes = await asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
      tx.query<{ id: string }>(
        `update public.retroactive_permissions
         set status = 'used', used_by = $2, used_at = now()
         where id = $1 returning id;`,
        [permExpiredA1, IDS.users.liderA1]
      )
    );
    assert.equal(expiredRes.rows.length, 0);

    // 2c. Usuario comum NAO pode alterar nenhum campo alem de status='used', used_by=auth.uid(), used_at=now()
    const forbiddenFieldAttempts: Array<{ label: string; sql: string; params: unknown[] }> = [
      {
        label: 'created_by',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), created_by = null where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'legacy_id',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), legacy_id = 'tampered' where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'created_at',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), created_at = '2020-01-01T00:00:00Z' where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'updated_at',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), updated_at = '2020-01-01T00:00:00Z' where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'reason',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), reason = 'alterado' where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'target_sunday',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), target_sunday = '2026-01-04' where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'expires_at',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), expires_at = now() + interval '30 days' where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'token_hash',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now(), token_hash = repeat('z', 64) where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'used_at forjado',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = '1999-01-01T00:00:00Z' where id = $1;`,
        params: [permA1, IDS.users.liderA1],
      },
      {
        label: 'used_by falsificado',
        sql: `update public.retroactive_permissions set status = 'used', used_by = $2, used_at = now() where id = $1;`,
        params: [permA1, IDS.users.presA],
      },
    ];

    for (const attempt of forbiddenFieldAttempts) {
      await assert.rejects(
        () => asRole(db, 'authenticated', IDS.users.liderA1, (tx) => tx.query(attempt.sql, attempt.params)),
        (err: unknown) => (err as { code?: string }).code === '42501',
        `Esperado bloqueio 42501 ao tentar alterar ${attempt.label}`
      );
    }

    // 2d. Unidade autorizada consegue consumir permissao ativa valida alterando apenas status/used_by/used_at
    const consumeRes = await asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
      tx.query<{ status: string }>(
        `update public.retroactive_permissions
         set status = 'used', used_by = $2, used_at = now()
         where id = $1 returning status;`,
        [permA1, IDS.users.liderA1]
      )
    );
    assert.equal(consumeRes.rows.length, 1);
    assert.equal(consumeRes.rows[0].status, 'used');

    // 2e. Admin da estaca pode editar reason, target_sunday e revogar normalmente
    const adminRes = await asRole(db, 'authenticated', IDS.users.presA, (tx) =>
      tx.query<{ reason: string; status: string }>(
        `update public.retroactive_permissions
         set reason = 'Motivo revisado', target_sunday = '2026-12-27', status = 'revoked'
         where id = $1 returning reason, status;`,
        [permAdminA1]
      )
    );
    assert.equal(adminRes.rows.length, 1);
    assert.equal(adminRes.rows[0].reason, 'Motivo revisado');
    assert.equal(adminRes.rows[0].status, 'revoked');
  });

  it('3. RPC atomica consume_rate_limit_bucket e exclusiva de service_role (catalogo + execucao real)', async () => {
    const fnMeta = await db.query<{
      prosecdef: boolean;
      proconfig: string[] | null;
      pub_exec: boolean;
      anon_exec: boolean;
      auth_exec: boolean;
      svc_exec: boolean;
    }>(
      `select
         p.prosecdef,
         p.proconfig,
         has_function_privilege('public', p.oid, 'EXECUTE') as pub_exec,
         has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
         has_function_privilege('service_role', p.oid, 'EXECUTE') as svc_exec
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'consume_rate_limit_bucket';`
    );
    assert.equal(fnMeta.rows.length, 1);
    assert.equal(fnMeta.rows[0].prosecdef, false, 'Deve ser SECURITY INVOKER');
    assert.ok(
      (fnMeta.rows[0].proconfig || []).some((cfg) => cfg.replace(/\s/g, '') === 'search_path=""'),
      'Deve fixar search_path vazio'
    );
    assert.equal(fnMeta.rows[0].pub_exec, false);
    assert.equal(fnMeta.rows[0].anon_exec, false);
    assert.equal(fnMeta.rows[0].auth_exec, false);
    assert.equal(fnMeta.rows[0].svc_exec, true);

    // anon, usuario de unidade e ate admin da estaca nao podem executar
    await assert.rejects(
      () =>
        asRole(db, 'anon', null, (tx) =>
          tx.query(`select * from public.consume_rate_limit_bucket('synth:anon', 2, 60000);`)
        ),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.liderA1, (tx) =>
          tx.query(`select * from public.consume_rate_limit_bucket('synth:auth', 2, 60000);`)
        ),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presA, (tx) =>
          tx.query(`select * from public.consume_rate_limit_bucket('synth:admin', 2, 60000);`)
        ),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    const key = 'synth:rl-0304';
    const r1 = await asRole(db, 'service_role', null, (tx) =>
      tx.query<{ allowed: boolean; retry_after_sec: number; current_count: number }>(
        `select * from public.consume_rate_limit_bucket($1, 2, 60000);`,
        [key]
      )
    );
    assert.deepEqual(r1.rows[0], { allowed: true, retry_after_sec: 0, current_count: 1 });

    const r2 = await asRole(db, 'service_role', null, (tx) =>
      tx.query<{ allowed: boolean; retry_after_sec: number; current_count: number }>(
        `select * from public.consume_rate_limit_bucket($1, 2, 60000);`,
        [key]
      )
    );
    assert.deepEqual(r2.rows[0], { allowed: true, retry_after_sec: 0, current_count: 2 });

    const r3 = await asRole(db, 'service_role', null, (tx) =>
      tx.query<{ allowed: boolean; retry_after_sec: number; current_count: number }>(
        `select * from public.consume_rate_limit_bucket($1, 2, 60000);`,
        [key]
      )
    );
    assert.equal(r3.rows[0].allowed, false);
    assert.ok(r3.rows[0].retry_after_sec >= 1);
    assert.equal(r3.rows[0].current_count, 2, 'Nao deve estourar contador quando bloqueado');

    // Simula janela expirada e confirma reset para count = 1
    await db.query(
      `update public.rate_limit_buckets set window_reset_at = now() - interval '1 second' where bucket_key = $1;`,
      [key]
    );
    const r4 = await asRole(db, 'service_role', null, (tx) =>
      tx.query<{ allowed: boolean; retry_after_sec: number; current_count: number }>(
        `select * from public.consume_rate_limit_bucket($1, 2, 60000);`,
        [key]
      )
    );
    assert.deepEqual(r4.rows[0], { allowed: true, retry_after_sec: 0, current_count: 1 });
  });

  it('4. Benchmark sintetico: EXPLAIN usa indices e lote reduz 60 queries (N+1) para 1 query', async () => {
    // Seed volumetrico 100% sintetico
    await db.exec(`
      insert into public.members (id, stake_id, unit_id, full_name, gender, member_status)
      select
        gen_random_uuid(),
        '${IDS.stakes.a}'::uuid,
        case when i % 2 = 0 then '${IDS.units.a1}'::uuid else '${IDS.units.a2}'::uuid end,
        'Membro Sintetico Bench ' || lpad(i::text, 4, '0'),
        case when i % 2 = 0 then 'M' else 'F' end,
        'membro'
      from generate_series(1, 400) as g(i);

      insert into public.attendance_sessions (id, stake_id, unit_id, session_date, visitors_count, status)
      select
        gen_random_uuid(),
        '${IDS.stakes.a}'::uuid,
        '${IDS.units.a1}'::uuid,
        ('2025-01-05'::date + (i * 7))::date,
        i % 5,
        'completed'
      from generate_series(1, 60) as g(i);

      insert into public.attendance_records (stake_id, unit_id, session_id, member_id, present, member_name_snapshot)
      select
        '${IDS.stakes.a}'::uuid,
        '${IDS.units.a1}'::uuid,
        s.id,
        m.id,
        ((row_number() over ()) % 3 <> 0),
        m.full_name
      from (select id from public.attendance_sessions where unit_id = '${IDS.units.a1}'::uuid order by session_date desc limit 60) s
      cross join (select id, full_name from public.members where unit_id = '${IDS.units.a1}'::uuid limit 40) m
      on conflict (session_id, member_id) do nothing;

      analyze public.members;
      analyze public.attendance_sessions;
      analyze public.attendance_records;
      analyze public.user_profiles;
    `);

    const sessionRes = await db.query<{ id: string }>(
      `select id from public.attendance_sessions where unit_id = $1 order by session_date desc limit 60;`,
      [IDS.units.a1]
    );
    const sessionIds = sessionRes.rows.map((r) => r.id);
    assert.equal(sessionIds.length, 60);

    // Forca avaliacao de indice no planejador em tabelas pequenas de benchmark local
    await db.exec('set enable_seqscan = off;');
    try {
      const membersPlan = await db.query<{ 'QUERY PLAN': string }>(
        `explain (analyze, buffers)
         select id, full_name
         from public.members
         where unit_id = $1 and archived_at is null
         order by full_name asc
         limit 100;`,
        [IDS.units.a1]
      );
      const membersPlanText = membersPlan.rows.map((r) => r['QUERY PLAN']).join('\n');
      assert.match(membersPlanText, /members_unit_active_full_name_idx/i);

      const batchPlan = await db.query<{ 'QUERY PLAN': string }>(
        `explain (analyze, buffers)
         select session_id, member_id, present
         from public.attendance_records
         where session_id = any($1::uuid[]);`,
        [sessionIds]
      );
      const batchPlanText = batchPlan.rows.map((r) => r['QUERY PLAN']).join('\n');
      assert.match(batchPlanText, /Index|Bitmap/i);
      assert.doesNotMatch(batchPlanText, /Seq Scan on attendance_records/i);

      const userPlan = await db.query<{ 'QUERY PLAN': string }>(
        `explain (analyze, buffers)
         select email from public.user_profiles where username = 'lider_a1';`
      );
      const userPlanText = userPlan.rows.map((r) => r['QUERY PLAN']).join('\n');
      assert.match(userPlanText, /user_profiles_username_idx/i);
    } finally {
      await db.exec('reset enable_seqscan;');
    }

    // Comparacao N+1 (60 queries) vs Lote (1 query)
    const t0N1 = performance.now();
    let n1Rows = 0;
    for (const sid of sessionIds) {
      const res = await db.query(
        `select session_id, member_id, present from public.attendance_records where session_id = $1;`,
        [sid]
      );
      n1Rows += res.rows.length;
    }
    const n1Ms = performance.now() - t0N1;

    const t0Batch = performance.now();
    const batchRes = await db.query(
      `select session_id, member_id, present from public.attendance_records where session_id = any($1::uuid[]);`,
      [sessionIds]
    );
    const batchMs = performance.now() - t0Batch;

    assert.equal(batchRes.rows.length, n1Rows);
    assert.ok(n1Rows >= 2000, `Esperado >= 2000 registros sinteticos, obtido ${n1Rows}`);
    console.log(
      `[BENCH 03.04] N+1: 60 queries em ${n1Ms.toFixed(2)}ms (${n1Rows} linhas) | Lote: 1 query em ${batchMs.toFixed(2)}ms (${batchRes.rows.length} linhas)`
    );
  });
});
