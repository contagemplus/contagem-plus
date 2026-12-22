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
    liderA1: '10000000-0000-4000-8000-000000000003',
    missaoA1: '10000000-0000-4000-8000-000000000004',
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

async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated',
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

describe('02.07 — Integridade transacional, concorrência e idempotência (PostgreSQL real)', () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SUPABASE_SHIM_SQL);
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    assert.ok(files.length >= 5, 'Esperado pelo menos 5 migrations incluindo 02.07');
    for (const file of files) {
      await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    }
    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));
  });

  after(async () => {
    await db.close();
  });

  it('1. create_member_with_history: replay idempotente retorna mesmo UUID e rejeita payload adulterado (22023)', async () => {
    const idemKey = crypto.randomUUID();

    const m1 = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ id: string }>(
          `select public.create_member_with_history($1, $2, $3, $4, $5::date, $6, $7, $8::uuid) as id;`,
          [IDS.stakes.a, IDS.units.a1, 'Pessoa Tx Sintetica 0207', 'F', '2026-12-01', 'membro', 'leg-tx-0207', idemKey]
        )
      ).rows[0].id;
    });

    // Replay idêntico (ACK perdido)
    const m2 = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ id: string }>(
          `select public.create_member_with_history($1, $2, $3, $4, $5::date, $6, $7, $8::uuid) as id;`,
          [IDS.stakes.a, IDS.units.a1, 'Pessoa Tx Sintetica 0207', 'F', '2026-12-01', 'membro', 'leg-tx-0207', idemKey]
        )
      ).rows[0].id;
    });
    assert.equal(m2, m1);

    const memberCnt = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from public.members where legacy_id = 'leg-tx-0207';`
    );
    const histCnt = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from public.member_unit_history where member_id = $1;`,
      [m1]
    );
    assert.equal(Number(memberCnt.rows[0].cnt), 1);
    assert.equal(Number(histCnt.rows[0].cnt), 1);

    // Payload divergente com mesma idempotencyKey -> 22023
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
          await tx.query(
            `select public.create_member_with_history($1, $2, $3, $4, $5::date, $6, $7, $8::uuid);`,
            [IDS.stakes.a, IDS.units.a1, 'Nome Adulterado', 'F', '2026-12-01', 'membro', 'leg-tx-0207', idemKey]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '22023'
    );
  });

  it('2. save_sacramental_minute_atomic: criação, replay, OCC (40001) e bloqueio RLS', async () => {
    const createKey = crypto.randomUUID();
    const contentV1 = { presiding: 'Lider Sintetico A1', notes: 'V1' };

    const r1 = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { minute_id: string; version: number; idempotent_replay: boolean } }>(
          `select public.save_sacramental_minute_atomic($1, $2, $3::date, $4::jsonb, null, null, null, $5::uuid) as res;`,
          [IDS.stakes.a, IDS.units.a1, '2026-12-20', JSON.stringify(contentV1), createKey]
        )
      ).rows[0].res;
    });
    assert.equal(r1.version, 1);
    assert.equal(r1.idempotent_replay, false);

    // Replay idempotente
    const replay = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { minute_id: string; version: number; idempotent_replay: boolean } }>(
          `select public.save_sacramental_minute_atomic($1, $2, $3::date, $4::jsonb, null, null, null, $5::uuid) as res;`,
          [IDS.stakes.a, IDS.units.a1, '2026-12-20', JSON.stringify(contentV1), createKey]
        )
      ).rows[0].res;
    });
    assert.equal(replay.idempotent_replay, true);
    assert.equal(replay.minute_id, r1.minute_id);

    // Atualização v1 -> v2
    const r2 = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { version: number } }>(
          `select public.save_sacramental_minute_atomic($1, $2, $3::date, $4::jsonb, null, $5::uuid, 1, $6::uuid) as res;`,
          [IDS.stakes.a, IDS.units.a1, '2026-12-20', JSON.stringify({ presiding: 'Lider Sintetico A1', notes: 'V2' }), r1.minute_id, crypto.randomUUID()]
        )
      ).rows[0].res;
    });
    assert.equal(r2.version, 2);

    // Conflito OCC (expected_version=1 obsoleto) -> 40001
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
          await tx.query(
            `select public.save_sacramental_minute_atomic($1, $2, $3::date, $4::jsonb, null, $5::uuid, 1, null);`,
            [IDS.stakes.a, IDS.units.a1, '2026-12-20', JSON.stringify({ notes: 'Stale' }), r1.minute_id]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '40001'
    );

    // Outra estaca (presB) e anon bloqueados
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presB, async (tx) => {
          await tx.query(
            `select public.save_sacramental_minute_atomic($1, $2, $3::date, '{}'::jsonb, null, $4::uuid, 2, null);`,
            [IDS.stakes.a, IDS.units.a1, '2026-12-20', r1.minute_id]
          );
        }),
      (err: unknown) => ['42501', 'P0002'].includes((err as { code?: string }).code || '')
    );
    await assert.rejects(
      () =>
        asRole(db, 'anon', null, async (tx) => {
          await tx.query(
            `select public.save_sacramental_minute_atomic($1, $2, $3::date, '{}'::jsonb);`,
            [IDS.stakes.a, IDS.units.a1, '2026-12-20']
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );
  });

  it('3. execute_unit_reorganization_atomic: transferência atômica, histórico e replay idempotente', async () => {
    const reorgKey = crypto.randomUUID();
    const res1 = await asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
      return (
        await tx.query<{
          res: {
            reorganization_id: string;
            target_unit_id: string;
            transferred_count: number;
            idempotent_replay: boolean;
          };
        }>(
          `select public.execute_unit_reorganization_atomic($1, $2, $3::uuid[], $4::date, $5::jsonb, $6::uuid) as res;`,
          [
            IDS.stakes.a,
            IDS.units.a2,
            [IDS.members.a1_2, IDS.members.a1_1], // ordem invertida proposital para validar lock ordenado
            '2026-12-21',
            JSON.stringify({ reason: 'Ensaio sintetico 02.07' }),
            reorgKey,
          ]
        )
      ).rows[0].res;
    });

    assert.equal(res1.idempotent_replay, false);
    assert.equal(res1.transferred_count, 2);
    assert.equal(res1.target_unit_id, IDS.units.a2);

    const moved = await db.query<{ id: string; unit_id: string; version: number }>(
      `select id, unit_id, version from public.members where id in ($1, $2) order by id;`,
      [IDS.members.a1_1, IDS.members.a1_2]
    );
    assert.ok(moved.rows.every((m) => m.unit_id === IDS.units.a2 && Number(m.version) >= 2));

    const openHist = await db.query<{ member_id: string; unit_id: string }>(
      `select member_id, unit_id from public.member_unit_history
       where member_id in ($1, $2) and end_date is null;`,
      [IDS.members.a1_1, IDS.members.a1_2]
    );
    assert.equal(openHist.rows.length, 2);
    assert.ok(openHist.rows.every((h) => h.unit_id === IDS.units.a2));

    // Replay idempotente
    const replay = await asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
      return (
        await tx.query<{ res: { reorganization_id: string; idempotent_replay: boolean } }>(
          `select public.execute_unit_reorganization_atomic($1, $2, $3::uuid[], $4::date, $5::jsonb, $6::uuid) as res;`,
          [
            IDS.stakes.a,
            IDS.units.a2,
            [IDS.members.a1_1, IDS.members.a1_2],
            '2026-12-21',
            JSON.stringify({ reason: 'Ensaio sintetico 02.07' }),
            reorgKey,
          ]
        )
      ).rows[0].res;
    });
    assert.equal(replay.idempotent_replay, true);
    assert.equal(replay.reorganization_id, res1.reorganization_id);

    const reorgCnt = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from public.unit_reorganizations where stake_id = $1;`,
      [IDS.stakes.a]
    );
    assert.equal(Number(reorgCnt.rows[0].cnt), 1);

    // Payload diferente com mesma idempotencyKey -> 22023
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
          await tx.query(
            `select public.execute_unit_reorganization_atomic($1, $2, $3::uuid[], $4::date, $5::jsonb, $6::uuid);`,
            [
              IDS.stakes.a,
              IDS.units.a2,
              [IDS.members.a1_1, IDS.members.a1_2],
              '2026-12-22',
              JSON.stringify({ reason: 'Adulterado' }),
              reorgKey,
            ]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '22023'
    );
  });

  it('4. execute_unit_reorganization_atomic: falha parcial sofre ROLLBACK integral e bloqueia liderA1/presB/anon', async () => {
    const beforeUnit = (
      await db.query<{ unit_id: string }>(`select unit_id from public.members where id = $1;`, [IDS.members.a1_1])
    ).rows[0].unit_id;
    const beforeReorgCnt = Number(
      (await db.query<{ cnt: string }>(`select count(*)::text as cnt from public.unit_reorganizations;`)).rows[0].cnt
    );

    // Mistura membro válido com membro de outra estaca -> P0002 + ROLLBACK total
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
          await tx.query(
            `select public.execute_unit_reorganization_atomic($1, $2, $3::uuid[], $4::date, '{}'::jsonb, null);`,
            [IDS.stakes.a, IDS.units.a1, [IDS.members.a1_1, IDS.members.b1_1], '2026-12-23']
          );
        }),
      (err: unknown) => (err as { code?: string }).code === 'P0002'
    );

    const afterUnit = (
      await db.query<{ unit_id: string }>(`select unit_id from public.members where id = $1;`, [IDS.members.a1_1])
    ).rows[0].unit_id;
    const afterReorgCnt = Number(
      (await db.query<{ cnt: string }>(`select count(*)::text as cnt from public.unit_reorganizations;`)).rows[0].cnt
    );
    assert.equal(afterUnit, beforeUnit);
    assert.equal(afterReorgCnt, beforeReorgCnt);

    // liderA1 (sem permissão gestao/unidades_estaca), presB e anon bloqueados
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
          await tx.query(
            `select public.execute_unit_reorganization_atomic($1, $2, $3::uuid[], $4::date, '{}'::jsonb, null);`,
            [IDS.stakes.a, IDS.units.a1, [IDS.members.a1_1], '2026-12-23']
          );
        }),
      (err: unknown) => ['42501', 'P0002'].includes((err as { code?: string }).code || '')
    );
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presB, async (tx) => {
          await tx.query(
            `select public.execute_unit_reorganization_atomic($1, $2, $3::uuid[], $4::date, '{}'::jsonb, null);`,
            [IDS.stakes.a, IDS.units.a1, [IDS.members.a1_1], '2026-12-23']
          );
        }),
      (err: unknown) => ['42501', 'P0002'].includes((err as { code?: string }).code || '')
    );
    await assert.rejects(
      () =>
        asRole(db, 'anon', null, async (tx) => {
          await tx.query(
            `select public.execute_unit_reorganization_atomic($1, $2, $3::uuid[], $4::date, '{}'::jsonb, null);`,
            [IDS.stakes.a, IDS.units.a1, [IDS.members.a1_1], '2026-12-23']
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );
  });

  it('5. duplo consumo de retroactive_permission e duplicata em p_records sofrem ROLLBACK integral', async () => {
    const permId = '95000000-0000-4000-8000-000000000207';
    await db.exec(`
      insert into public.retroactive_permissions (id, stake_id, unit_id, created_by, token_hash, target_sunday, reason, status, expires_at)
      values ('${permId}', '${IDS.stakes.a}', '${IDS.units.a2}', '${IDS.users.presA}', '${'b'.repeat(64)}', '2026-12-27', 'Teste duplo consumo 02.07', 'active', now() + interval '48 hours');
    `);

    // 1º consumo com sucesso (presA pois a1_1/a1_2 foram movidos para A2 no teste 3)
    await asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
      await tx.query(
        `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 0, null, null, 'completed', 'Retro 1', null, $5::uuid, $6::uuid);`,
        [
          IDS.stakes.a,
          IDS.units.a2,
          '2026-10-25',
          JSON.stringify([{ member_id: IDS.members.a1_1, present: true, member_name_snapshot: 'M1' }]),
          crypto.randomUUID(),
          permId,
        ]
      );
    });

    // 2ª tentativa de reusar mesma permissão retroativa em outra data -> 42501 e 0 sessão gravada
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 0, null, null, 'completed', 'Retro 2', null, $5::uuid, $6::uuid);`,
            [
              IDS.stakes.a,
              IDS.units.a2,
              '2026-10-18',
              JSON.stringify([{ member_id: IDS.members.a1_1, present: true, member_name_snapshot: 'M1' }]),
              crypto.randomUUID(),
              permId,
            ]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );
    const leakedSession = await db.query(
      `select id from public.attendance_sessions where unit_id = $1 and session_date = '2026-10-18';`,
      [IDS.units.a2]
    );
    assert.equal(leakedSession.rows.length, 0);

    // Duplicata de member_id dentro do mesmo lote p_records -> unique_violation (23505) + ROLLBACK total
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb);`,
            [
              IDS.stakes.a,
              IDS.units.a2,
              '2026-10-11',
              JSON.stringify([
                { member_id: IDS.members.a1_1, present: true, member_name_snapshot: 'M1' },
                { member_id: IDS.members.a1_1, present: false, member_name_snapshot: 'M1 dup' },
              ]),
            ]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '23505'
    );
    const dupSession = await db.query(
      `select id from public.attendance_sessions where unit_id = $1 and session_date = '2026-10-11';`,
      [IDS.units.a2]
    );
    assert.equal(dupSession.rows.length, 0);
  });

  it('6. auditoria de catálogo pós-02.07: zero SECURITY DEFINER em public, FORCE RLS 100% e zero grants anon nas 4 RPCs', async () => {
    const secDef = await db.query<{ proname: string }>(`
      select p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef = true;
    `);
    assert.deepEqual(secDef.rows, []);

    const tablesWithoutForceRls = await db.query<{ tablename: string }>(`
      select c.relname as tablename
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and (not c.relrowsecurity or not c.relforcerowsecurity);
    `);
    assert.deepEqual(tablesWithoutForceRls.rows, []);

    const anonExec = await db.query<{ proname: string }>(`
      select p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in (
          'save_attendance_session_atomic',
          'create_member_with_history',
          'save_sacramental_minute_atomic',
          'execute_unit_reorganization_atomic'
        )
        and has_function_privilege('anon', p.oid, 'EXECUTE');
    `);
    assert.deepEqual(anonExec.rows, []);
  });

  it('7. save_attendance_session_atomic: entradas inválidas (NULL, {}, string, item malformado, [] acidental) preservam registros intactos', async () => {
    // Cria 2 membros próprios em A1 (a1_1/a1_2 foram transferidos para A2 no teste 3)
    const mA1One = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) =>
      (await tx.query<{ id: string }>(
        `select public.create_member_with_history($1, $2, 'Membro Teste 7A', 'M', '2026-09-01', 'membro', 't7-a', $3::uuid) as id;`,
        [IDS.stakes.a, IDS.units.a1, crypto.randomUUID()]
      )).rows[0].id
    );
    const mA1Two = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) =>
      (await tx.query<{ id: string }>(
        `select public.create_member_with_history($1, $2, 'Membro Teste 7B', 'F', '2026-09-01', 'membro', 't7-b', $3::uuid) as id;`,
        [IDS.stakes.a, IDS.units.a1, crypto.randomUUID()]
      )).rows[0].id
    );

    const createRes = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { session_id: string; version: number; records_saved: number } }>(
          `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 2, null, 0, 'completed', 'Inicial', null, $5::uuid, null, false) as res;`,
          [
            IDS.stakes.a,
            IDS.units.a1,
            '2026-09-06',
            JSON.stringify([
              { member_id: mA1One, present: true, member_name_snapshot: 'M1' },
              { member_id: mA1Two, present: false, member_name_snapshot: 'M2' },
            ]),
            crypto.randomUUID(),
          ]
        )
      ).rows[0].res;
    });
    assert.equal(createRes.version, 1);
    assert.equal(createRes.records_saved, 2);

    const verifyUnchanged = async (label: string) => {
      const s = await db.query<{ version: number; notes: string }>(
        `select version, notes from public.attendance_sessions where id = $1;`,
        [createRes.session_id]
      );
      const r = await db.query<{ member_id: string; present: boolean }>(
        `select member_id, present from public.attendance_records where session_id = $1 order by member_id;`,
        [createRes.session_id]
      );
      assert.equal(Number(s.rows[0].version), 1, `${label}: version deveria permanecer 1`);
      assert.equal(s.rows[0].notes, 'Inicial', `${label}: notes nao deveria mudar`);
      assert.equal(r.rows.length, 2, `${label}: os 2 registros deveriam ser preservados`);
    };

    const badPayloads: Array<{ label: string; sqlVal: string | null }> = [
      { label: 'NULL', sqlVal: null },
      { label: 'objeto {}', sqlVal: '{}' },
      { label: 'string', sqlVal: '"invalido"' },
      { label: 'array de numero', sqlVal: '[123]' },
      { label: 'member_id invalido', sqlVal: JSON.stringify([{ member_id: 'nao-uuid', present: true, member_name_snapshot: 'M1' }]) },
      { label: 'present nao booleano', sqlVal: JSON.stringify([{ member_id: mA1One, present: 'sim', member_name_snapshot: 'M1' }]) },
      { label: 'nome vazio', sqlVal: JSON.stringify([{ member_id: mA1One, present: true, member_name_snapshot: '   ' }]) },
      { label: 'lista vazia acidental em edicao completed', sqlVal: '[]' },
    ];

    for (const bp of badPayloads) {
      await assert.rejects(
        () =>
          asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
            await tx.query(
              `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 2, null, 0, 'completed', 'Edit ruim', 1, null, null, false);`,
              [IDS.stakes.a, IDS.units.a1, '2026-09-06', bp.sqlVal]
            );
          }),
        (err: unknown) => (err as { code?: string }).code === '22023',
        `Esperado 22023 para ${bp.label}`
      );
      await verifyUnchanged(bp.label);
    }
  });

  it('8. save_attendance_session_atomic: edição com remoção seletiva preserva id mantido e aceita [] somente explícito', async () => {
    const otherSessionBefore = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from public.attendance_sessions where unit_id = $1 and session_date = '2026-12-20';`,
      [IDS.units.a1]
    );
    const otherRecordsBefore = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from public.attendance_records where session_id = '60000000-0000-4000-8000-0000000000a1';`
    );

    const mOne = (await db.query<{ id: string }>(`select id from public.members where legacy_id = 't7-a';`)).rows[0].id;
    const mTwo = (await db.query<{ id: string }>(`select id from public.members where legacy_id = 't7-b';`)).rows[0].id;

    const created = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { session_id: string; version: number } }>(
          `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 1, null, 0, 'completed', 'V1', null, $5::uuid, null, false) as res;`,
          [
            IDS.stakes.a,
            IDS.units.a1,
            '2026-09-13',
            JSON.stringify([
              { member_id: mOne, present: true, member_name_snapshot: 'M1' },
              { member_id: mTwo, present: false, member_name_snapshot: 'M2' },
            ]),
            crypto.randomUUID(),
          ]
        )
      ).rows[0].res;
    });

    const keptRowBefore = (
      await db.query<{ id: string }>(
        `select id from public.attendance_records where session_id = $1 and member_id = $2;`,
        [created.session_id, mOne]
      )
    ).rows[0].id;

    // Edição v1 -> v2: remove mTwo e mantém mOne (com present alterado para false)
    const edited = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { version: number; records_saved: number } }>(
          `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 1, null, 0, 'completed', 'V2', 1, $5::uuid, null, false) as res;`,
          [
            IDS.stakes.a,
            IDS.units.a1,
            '2026-09-13',
            JSON.stringify([
              { member_id: mOne, present: false, member_name_snapshot: 'M1 atualizado' },
            ]),
            crypto.randomUUID(),
          ]
        )
      ).rows[0].res;
    });
    assert.equal(edited.version, 2);
    assert.equal(edited.records_saved, 1);

    const rowsAfterEdit = (
      await db.query<{ id: string; member_id: string; present: boolean }>(
        `select id, member_id, present from public.attendance_records where session_id = $1;`,
        [created.session_id]
      )
    ).rows;
    assert.equal(rowsAfterEdit.length, 1);
    assert.equal(rowsAfterEdit[0].id, keptRowBefore, 'Registro mantido preserva UUID original via upsert');
    assert.equal(rowsAfterEdit[0].member_id, mOne);
    assert.equal(rowsAfterEdit[0].present, false);

    // Outra sessão da mesma unidade permanece intacta
    const otherSessionAfter = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from public.attendance_sessions where unit_id = $1 and session_date = '2026-12-20';`,
      [IDS.units.a1]
    );
    const otherRecordsAfter = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from public.attendance_records where session_id = '60000000-0000-4000-8000-0000000000a1';`
    );
    assert.equal(otherSessionAfter.rows[0].cnt, otherSessionBefore.rows[0].cnt);
    assert.equal(otherRecordsAfter.rows[0].cnt, otherRecordsBefore.rows[0].cnt);

    // Edição v2 -> v3: lista vazia permitida quando status = 'no_meeting'
    const noMeeting = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { version: number; records_saved: number } }>(
          `select public.save_attendance_session_atomic($1, $2, $3::date, '[]'::jsonb, null, 0, null, 0, 'no_meeting', 'Sem reuniao', 2, $4::uuid, null, false) as res;`,
          [IDS.stakes.a, IDS.units.a1, '2026-09-13', crypto.randomUUID()]
        )
      ).rows[0].res;
    });
    assert.equal(noMeeting.version, 3);
    assert.equal(noMeeting.records_saved, 0);

    // Repopula v3 -> v4 e limpa explicitamente v4 -> v5 com allow_empty_records=true
    await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      await tx.query(
        `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 0, null, 0, 'completed', 'V4', 3, $5::uuid, null, false);`,
        [IDS.stakes.a, IDS.units.a1, '2026-09-13', JSON.stringify([{ member_id: mOne, present: true, member_name_snapshot: 'M1' }]), crypto.randomUUID()]
      );
    });
    const explicitClear = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { version: number; records_saved: number } }>(
          `select public.save_attendance_session_atomic($1, $2, $3::date, '[]'::jsonb, null, 0, null, 0, 'completed', 'Limpeza explicita', 4, $4::uuid, null, true) as res;`,
          [IDS.stakes.a, IDS.units.a1, '2026-09-13', crypto.randomUUID()]
        )
      ).rows[0].res;
    });
    assert.equal(explicitClear.version, 5);
    assert.equal(explicitClear.records_saved, 0);
  });

  it('9. save_attendance_session_atomic: falha na gravação preserva estado anterior, bloqueia membro cross-unit/cross-stake e isola RLS', async () => {
    const mOne = (await db.query<{ id: string }>(`select id from public.members where legacy_id = 't7-a';`)).rows[0].id;
    const mTwo = (await db.query<{ id: string }>(`select id from public.members where legacy_id = 't7-b';`)).rows[0].id;

    const created = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { session_id: string; version: number } }>(
          `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 1, null, 0, 'completed', 'Original', null, $5::uuid, null, false) as res;`,
          [
            IDS.stakes.a,
            IDS.units.a1,
            '2026-09-20',
            JSON.stringify([{ member_id: mOne, present: true, member_name_snapshot: 'M1' }]),
            crypto.randomUUID(),
          ]
        )
      ).rows[0].res;
    });

    // 9.1 Falha de permissão retroativa após UPDATE/DELETE sofre ROLLBACK total
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 5, null, 0, 'completed', 'Nao deveria gravar', 1, $5::uuid, $6::uuid, false);`,
            [
              IDS.stakes.a,
              IDS.units.a1,
              '2026-09-20',
              JSON.stringify([{ member_id: mTwo, present: true, member_name_snapshot: 'M2' }]),
              crypto.randomUUID(),
              '95000000-0000-4000-8000-999999999999',
            ]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    // 9.2 Membro de OUTRA UNIDADE (a2_1 em A2) rejeitado com 23503 mesmo para presA (isolamento estrito entre unidades)
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 1, null, 0, 'completed', 'Cross unit', 1, null, null, false);`,
            [
              IDS.stakes.a,
              IDS.units.a1,
              '2026-09-20',
              JSON.stringify([{ member_id: IDS.members.a2_1, present: true, member_name_snapshot: 'Outro A2' }]),
            ]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '23503'
    );

    // 9.3 Membro de OUTRA ESTACA (b1_1) rejeitado com 23503 antes de qualquer exclusão
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 1, null, 0, 'completed', 'Cross stake', 1, null, null, false);`,
            [
              IDS.stakes.a,
              IDS.units.a1,
              '2026-09-20',
              JSON.stringify([{ member_id: IDS.members.b1_1, present: true, member_name_snapshot: 'Outro B1' }]),
            ]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '23503'
    );

    // 9.4 missao_a1, presB e anon bloqueados
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.missaoA1, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, '[]'::jsonb, null, 0, null, 0, 'no_meeting', 'Missao nao edita', 1, null, null, true);`,
            [IDS.stakes.a, IDS.units.a1, '2026-09-20']
          );
        }),
      (err: unknown) => ['42501', 'P0002'].includes((err as { code?: string }).code || '')
    );
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.presB, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, '[]'::jsonb, null, 0, null, 0, 'no_meeting', 'Hack', 1, null, null, true);`,
            [IDS.stakes.a, IDS.units.a1, '2026-09-20']
          );
        }),
      (err: unknown) => ['42501', 'P0002'].includes((err as { code?: string }).code || '')
    );
    await assert.rejects(
      () =>
        asRole(db, 'anon', null, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, '[]'::jsonb);`,
            [IDS.stakes.a, IDS.units.a1, '2026-09-20']
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    // Estado original 100% preservado
    const sessAfter = (
      await db.query<{ version: number; notes: string; visitors_count: number }>(
        `select version, notes, visitors_count from public.attendance_sessions where id = $1;`,
        [created.session_id]
      )
    ).rows[0];
    const recsAfter = (
      await db.query<{ member_id: string; present: boolean }>(
        `select member_id, present from public.attendance_records where session_id = $1;`,
        [created.session_id]
      )
    ).rows;
    assert.equal(Number(sessAfter.version), 1);
    assert.equal(sessAfter.notes, 'Original');
    assert.equal(Number(sessAfter.visitors_count), 1);
    assert.equal(recsAfter.length, 1);
    assert.equal(recsAfter[0].member_id, mOne);
    assert.equal(recsAfter[0].present, true);

    // 9.5 Replay idempotente da edição e OCC stale
    const editKey = crypto.randomUUID();
    const editOk = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { version: number; idempotent_replay: boolean } }>(
          `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 2, null, 0, 'completed', 'Edit ok', 1, $5::uuid, null, false) as res;`,
          [IDS.stakes.a, IDS.units.a1, '2026-09-20', JSON.stringify([{ member_id: mOne, present: true, member_name_snapshot: 'M1' }]), editKey]
        )
      ).rows[0].res;
    });
    assert.equal(editOk.version, 2);
    assert.equal(editOk.idempotent_replay, false);

    const replayOk = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return (
        await tx.query<{ res: { version: number; idempotent_replay: boolean } }>(
          `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 2, null, 0, 'completed', 'Edit ok', 1, $5::uuid, null, false) as res;`,
          [IDS.stakes.a, IDS.units.a1, '2026-09-20', JSON.stringify([{ member_id: mOne, present: true, member_name_snapshot: 'M1' }]), editKey]
        )
      ).rows[0].res;
    });
    assert.equal(replayOk.idempotent_replay, true);
    assert.equal(replayOk.version, 2);

    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 9, null, 0, 'completed', 'Stale', 1, null, null, false);`,
            [IDS.stakes.a, IDS.units.a1, '2026-09-20', JSON.stringify([{ member_id: mOne, present: true, member_name_snapshot: 'M1' }])]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '40001'
    );
  });
});
