import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
    b1: '30000000-0000-4000-8000-0000000000b1',
  },
  conference: '90000000-0000-4000-8000-000000000001',
  sessions: {
    saturday: '91000000-0000-4000-8000-000000000001',
    sundayGeneral: '91000000-0000-4000-8000-000000000002',
  },
  ops: {
    batch1: 'a1000000-0000-4000-8000-000000000001',
    batch2: 'a1000000-0000-4000-8000-000000000002',
    batch3: 'a1000000-0000-4000-8000-000000000003',
    batchSat: 'a1000000-0000-4000-8000-000000000004',
    op1A1: 'b1000000-0000-4000-8000-000000000001',
    op1A2: 'b1000000-0000-4000-8000-000000000002',
    op1Vis: 'b1000000-0000-4000-8000-000000000003',
    op2A1: 'b1000000-0000-4000-8000-000000000004',
    op2A2: 'b1000000-0000-4000-8000-000000000005',
    op3NegA1: 'b1000000-0000-4000-8000-000000000006',
    op3NegVis: 'b1000000-0000-4000-8000-000000000007',
    opSatA1: 'b1000000-0000-4000-8000-000000000008',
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

async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  fn: (tx: {
    query: <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
    exec: (sql: string) => Promise<unknown>;
  }) => Promise<T>
): Promise<T> {
  return await db.transaction(async (tx) => {
    await tx.exec(`set local role ${role};`);
    if (userId) {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [userId]);
    } else {
      await tx.query(`select set_config('request.jwt.claim.sub', '', true);`);
    }
    return await fn(tx);
  });
}

describe('04.04 — Conferência da Estaca multi-dispositivo (atomicidade, idempotência, RLS e sincronização dominical)', () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SUPABASE_SHIM_SQL);

    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    assert.equal(migrationFiles.length, 10);

    for (const file of migrationFiles) {
      await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    }

    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));

    // Concede conselho/conferencias = 'alterar' ao Sumo Conselheiro (sumoA1),
    // mantendo-o SEM acesso direto à unidade a2 para validar o escopo do helper privado.
    await db.query(
      `update public.user_profiles
          set permissions_override = '{"modules":{"conselho":{"conferencias":"alterar"}}}'::jsonb
        where id = $1`,
      [IDS.users.sumoA1]
    );

    // Cria conferência sintética com a2 em Transmissão e a1 na Sede
    await db.query(
      `insert into public.stake_conferences (
         id, stake_id, title, conference_year, conference_month, semester, transmissions, status
       ) values ($1, $2, 'Conferência Sintética Teste', 2026, 11, 2, $3::jsonb, 'active')`,
      [
        IDS.conference,
        IDS.stakes.a,
        JSON.stringify([
          { unitId: IDS.units.a1, isTransmission: false },
          { unitId: IDS.units.a2, isTransmission: true },
        ]),
      ]
    );

    // Sessão de sábado (2026-11-14) e Sessão Geral de domingo (2026-11-15)
    await db.query(
      `insert into public.stake_conference_sessions (
         id, stake_id, conference_id, session_type, title, session_date, start_time
       ) values
         ($1, $3, $4, 'leadership_session', 'Treinamento da Liderança', '2026-11-14', '16:00'),
         ($2, $3, $4, 'general_session', 'Sessão Geral', '2026-11-15', '10:00')`,
      [IDS.sessions.saturday, IDS.sessions.sundayGeneral, IDS.stakes.a, IDS.conference]
    );
  });

  after(async () => {
    await db.close();
  });

  it('1. Segurança: zero SECURITY DEFINER em public e FORCE RLS em conference_attendance_entries', async () => {
    const res = await db.query<{
      public_secdef: string;
      rls_enabled: boolean;
      force_rls: boolean;
      anon_exec: boolean;
    }>(`
      select
        (select count(*)::text
           from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.prosecdef) as public_secdef,
        c.relrowsecurity as rls_enabled,
        c.relforcerowsecurity as force_rls,
        has_function_privilege(
          'anon',
          'public.record_conference_attendance_batch(uuid,uuid,uuid,uuid,text,text,jsonb)',
          'EXECUTE'
        ) as anon_exec
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'conference_attendance_entries';
    `);

    assert.equal(res.rows[0].public_secdef, '0');
    assert.equal(res.rows[0].rls_enabled, true);
    assert.equal(res.rows[0].force_rls, true);
    assert.equal(res.rows[0].anon_exec, false);
  });

  it('2. Dois líderes somam sem sobrescrita + idempotência + domingo Sede vs Transmissão + visitantes fora', async () => {
    // Líder 1 (presA) no Corredor Esquerdo
    const r1 = await asRole(db, 'authenticated', IDS.users.presA, (tx) =>
      tx.query<{ res: Record<string, unknown> }>(
        `select public.record_conference_attendance_batch($1,$2,$3,$4,$5,$6,$7::jsonb) as res`,
        [
          IDS.stakes.a,
          IDS.conference,
          IDS.sessions.sundayGeneral,
          IDS.ops.batch1,
          'Líder Um Sintético',
          'Corredor Esquerdo',
          JSON.stringify([
            { client_operation_id: IDS.ops.op1A1, unit_id: IDS.units.a1, is_visitors: false, delta: 40 },
            { client_operation_id: IDS.ops.op1A2, unit_id: IDS.units.a2, is_visitors: false, delta: 25 },
            { client_operation_id: IDS.ops.op1Vis, unit_id: '__conference_visitors__', is_visitors: true, delta: 5 },
          ]),
        ]
      )
    );
    assert.equal(r1.rows[0].res.inserted_count, 3);
    assert.equal(r1.rows[0].res.replayed_count, 0);
    assert.equal(r1.rows[0].res.sunday_synced_units, 2);

    // Sumo Conselheiro (sumoA1) no Corredor Direito — não tem acesso direto à unidade a2!
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.sumoA1, (tx) =>
          tx.query(
            `insert into public.attendance_sessions (stake_id, unit_id, session_date, status, numeric_count)
             values ($1, $2, '2026-11-22', 'completed', 1)`,
            [IDS.stakes.a, IDS.units.a2]
          )
        ),
      (err: unknown) => (err as { code?: string }).code === '42501',
      'sumoA1 continua bloqueado para editar diretamente unidade a2'
    );

    const r2 = await asRole(db, 'authenticated', IDS.users.sumoA1, (tx) =>
      tx.query<{ res: Record<string, unknown> }>(
        `select public.record_conference_attendance_batch($1,$2,$3,$4,$5,$6,$7::jsonb) as res`,
        [
          IDS.stakes.a,
          IDS.conference,
          IDS.sessions.sundayGeneral,
          IDS.ops.batch2,
          'Sumo Sintético',
          'Corredor Direito',
          JSON.stringify([
            { client_operation_id: IDS.ops.op2A1, unit_id: IDS.units.a1, is_visitors: false, delta: 15 },
            { client_operation_id: IDS.ops.op2A2, unit_id: IDS.units.a2, is_visitors: false, delta: 30 },
          ]),
        ]
      )
    );
    assert.equal(r2.rows[0].res.inserted_count, 2);
    assert.equal(r2.rows[0].res.sunday_synced_units, 2);

    // Reenvio idempotente exato do lote 2 (simula retentativa de rede após reconexão)
    const r2Replay = await asRole(db, 'authenticated', IDS.users.sumoA1, (tx) =>
      tx.query<{ res: Record<string, unknown> }>(
        `select public.record_conference_attendance_batch($1,$2,$3,$4,$5,$6,$7::jsonb) as res`,
        [
          IDS.stakes.a,
          IDS.conference,
          IDS.sessions.sundayGeneral,
          IDS.ops.batch2,
          'Sumo Sintético',
          'Corredor Direito',
          JSON.stringify([
            { client_operation_id: IDS.ops.op2A1, unit_id: IDS.units.a1, is_visitors: false, delta: 15 },
            { client_operation_id: IDS.ops.op2A2, unit_id: IDS.units.a2, is_visitors: false, delta: 30 },
          ]),
        ]
      )
    );
    assert.equal(r2Replay.rows[0].res.inserted_count, 0);
    assert.equal(r2Replay.rows[0].res.replayed_count, 2);
    assert.equal(r2Replay.rows[0].res.idempotent_replay, true);

    // Ajuste negativo com clamping (visitantes tenta subtrair 20 de 5 -> trava em 0)
    const r3 = await asRole(db, 'authenticated', IDS.users.presA, (tx) =>
      tx.query<{ res: Record<string, unknown> }>(
        `select public.record_conference_attendance_batch($1,$2,$3,$4,$5,$6,$7::jsonb) as res`,
        [
          IDS.stakes.a,
          IDS.conference,
          IDS.sessions.sundayGeneral,
          IDS.ops.batch3,
          'Líder Um Sintético',
          'Ajuste',
          JSON.stringify([
            { client_operation_id: IDS.ops.op3NegA1, unit_id: IDS.units.a1, is_visitors: false, delta: -5 },
            { client_operation_id: IDS.ops.op3NegVis, unit_id: '__conference_visitors__', is_visitors: true, delta: -20 },
          ]),
        ]
      )
    );
    assert.equal(r3.rows[0].res.inserted_count, 2);

    // Confere 1 linha canônica por unidade/visitantes em conference_attendances
    const consolidated = await db.query<{
      unit_key: string;
      qty: number;
    }>(
      `select coalesce(unit_id::text, '__conference_visitors__') as unit_key,
              (payload->>'quantity')::int as qty
         from public.conference_attendances
        where conference_id = $1
        order by unit_key`,
      [IDS.conference]
    );
    assert.deepEqual(consolidated.rows, [
      { unit_key: IDS.units.a1, qty: 50 }, // 40 + 15 - 5
      { unit_key: IDS.units.a2, qty: 55 }, // 25 + 30
      { unit_key: '__conference_visitors__', qty: 0 }, // 5 - 5 (clamped)
    ]);

    // Confere sincronização dominical: a1 Sede (numeric=50, online=0) e a2 Transmissão (numeric=0, online=55)
    const sundaySessions = await db.query<{
      unit_id: string;
      numeric_count: number;
      online_count: number;
      visitors_count: number;
      is_stake_conference: boolean;
    }>(
      `select unit_id, numeric_count, online_count, visitors_count, is_stake_conference
         from public.attendance_sessions
        where session_date = '2026-11-15'
        order by unit_id`
    );
    assert.deepEqual(sundaySessions.rows, [
      {
        unit_id: IDS.units.a1,
        numeric_count: 50,
        online_count: 0,
        visitors_count: 0,
        is_stake_conference: true,
      },
      {
        unit_id: IDS.units.a2,
        numeric_count: 0,
        online_count: 55,
        visitors_count: 0,
        is_stake_conference: true,
      },
    ]);
  });

  it('3. Sessão de sábado NÃO toca attendance_sessions e usuários sem permissão são bloqueados', async () => {
    const rSat = await asRole(db, 'authenticated', IDS.users.presA, (tx) =>
      tx.query<{ res: Record<string, unknown> }>(
        `select public.record_conference_attendance_batch($1,$2,$3,$4,$5,$6,$7::jsonb) as res`,
        [
          IDS.stakes.a,
          IDS.conference,
          IDS.sessions.saturday,
          IDS.ops.batchSat,
          'Líder Um Sintético',
          'Galeria',
          JSON.stringify([
            { client_operation_id: IDS.ops.opSatA1, unit_id: IDS.units.a1, is_visitors: false, delta: 18 },
          ]),
        ]
      )
    );
    assert.equal(rSat.rows[0].res.sunday_synced_units, 0);

    const satCheck = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from public.attendance_sessions where session_date = '2026-11-14'`
    );
    assert.equal(satCheck.rows[0].cnt, '0');

    // Líder de unidade (liderA1) e outra estaca (presB) devem ser recusados
    for (const userId of [IDS.users.liderA1, IDS.users.presB]) {
      await assert.rejects(
        () =>
          asRole(db, 'authenticated', userId, (tx) =>
            tx.query(
              `select public.record_conference_attendance_batch($1,$2,$3,$4,$5,$6,$7::jsonb)`,
              [
                IDS.stakes.a,
                IDS.conference,
                IDS.sessions.saturday,
                'a2000000-0000-4000-8000-000000000001',
                'Intruso',
                'Corredor',
                JSON.stringify([
                  { client_operation_id: 'b2000000-0000-4000-8000-000000000001', unit_id: IDS.units.a1, is_visitors: false, delta: 9 },
                ]),
              ]
            )
          ),
        (err: unknown) => (err as { code?: string }).code === '42501'
      );
    }
  });
});
