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
    b2: '30000000-0000-4000-8000-0000000000b2',
  },
  groups: {
    a1: '40000000-0000-4000-8000-0000000000a1',
  },
  members: {
    a1_1: '50000000-0000-4000-8000-000000000001',
    a1_2: '50000000-0000-4000-8000-000000000002',
    a2_1: '50000000-0000-4000-8000-000000000003',
    b1_1: '50000000-0000-4000-8000-000000000004',
  },
  sessions: {
    a1: '60000000-0000-4000-8000-0000000000a1',
    a2: '60000000-0000-4000-8000-0000000000a2',
    b1: '60000000-0000-4000-8000-0000000000b1',
  },
  minutes: {
    a1: '70000000-0000-4000-8000-0000000000a1',
  },
  missionMeetings: {
    a1: '80000000-0000-4000-8000-0000000000a1',
    a2: '80000000-0000-4000-8000-0000000000a2',
  },
  councilMeetings: {
    a1: '90000000-0000-4000-8000-0000000000a1',
    b1: '90000000-0000-4000-8000-0000000000b1',
  },
  conferences: {
    a1: '91000000-0000-4000-8000-0000000000a1',
    b1: '91000000-0000-4000-8000-0000000000b1',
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

  create table if not exists auth.users (
    id uuid primary key,
    email text unique
  );

  create or replace function auth.uid()
  returns uuid
  language sql
  stable
  as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;

  grant execute on function auth.uid() to anon, authenticated, service_role;

  create schema if not exists storage;
  grant usage on schema storage to anon, authenticated, service_role;

  create table if not exists storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );

  create table if not exists storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null references storage.buckets(id) on delete cascade,
    name text not null,
    owner uuid,
    created_at timestamptz not null default now(),
    unique (bucket_id, name)
  );

  create or replace function storage.foldername(name text)
  returns text[]
  language sql
  immutable
  as $$
    select string_to_array(trim(both '/' from regexp_replace(name, '/[^/]+$', '')), '/');
  $$;

  grant execute on function storage.foldername(text) to anon, authenticated, service_role;
`;

async function createMigratedDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM_SQL);

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  assert.ok(files.length >= 3, 'Esperado pelo menos 3 migrations em supabase/migrations/');

  for (const file of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    await db.exec(sql);
  }
  return db;
}

async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  fn: (tx: { query: PGlite['query']; exec: PGlite['exec'] }) => Promise<T>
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

async function expectTxError(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  sql: string,
  expectedCode: string
): Promise<void> {
  await assert.rejects(
    () =>
      asRole(db, role, userId, async (tx) => {
        await tx.exec(sql);
      }),
    (err: unknown) => (err as { code?: string }).code === expectedCode,
    `Esperado erro SQLSTATE ${expectedCode} para role=${role}`
  );
}

describe('02.03 — Supabase PostgreSQL: esquema, RLS, Storage e transações (PGlite real)', () => {
  let db: PGlite;

  before(async () => {
    db = await createMigratedDb();
    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));
  });

  after(async () => {
    await db.close();
  });

  it('1. auditoria estrutural de catalogo: FORCE RLS, security_invoker, zero SECURITY DEFINER em public, zero senhas e zero grants anon', async () => {
    const tablesWithoutRls = await db.query<{ tablename: string }>(`
      select c.relname as tablename
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and (not c.relrowsecurity or not c.relforcerowsecurity)
      order by c.relname;
    `);
    assert.deepEqual(
      tablesWithoutRls.rows,
      [],
      `Tabelas sem ENABLE+FORCE RLS: ${JSON.stringify(tablesWithoutRls.rows)}`
    );

    const totalTables = await db.query<{ count: string }>(`
      select count(*)::text as count
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r';
    `);
    assert.ok(Number(totalTables.rows[0].count) >= 40, 'Esquema deve conter >= 40 tabelas');

    const unsafeViews = await db.query<{ relname: string; reloptions: string[] | null }>(`
      select c.relname, c.reloptions
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'v'
        and not coalesce('security_invoker=true' = any(c.reloptions), false);
    `);
    assert.deepEqual(unsafeViews.rows, [], 'Todas as views public.* devem ter security_invoker=true');

    const publicSecDef = await db.query<{ proname: string }>(`
      select p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef = true;
    `);
    assert.deepEqual(
      publicSecDef.rows,
      [],
      'Zero funcoes SECURITY DEFINER permitidas no schema public'
    );

    const privateMissingSearchPath = await db.query<{ proname: string }>(`
      select p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private'
        and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=""%', false);
    `);
    assert.deepEqual(
      privateMissingSearchPath.rows,
      [],
      'Todas as funcoes private.* devem definir search_path = \'\''
    );

    const permissivePolicies = await db.query<{ tablename: string; policyname: string; qual: string | null }>(`
      select tablename, policyname, qual
      from pg_policies
      where schemaname = 'public'
        and (btrim(coalesce(qual, '')) = 'true' or btrim(coalesce(with_check, '')) = 'true');
    `);
    assert.deepEqual(permissivePolicies.rows, [], 'Proibido usar politica permissiva using (true)');

    const passwordColumns = await db.query<{ table_name: string; column_name: string }>(`
      select table_name, column_name
      from information_schema.columns
      where table_schema = 'public'
        and column_name ~* '(password|passwd|secret_hash|pwd_hash)';
    `);
    assert.deepEqual(passwordColumns.rows, [], 'Zero colunas de senha/hash em public.*');

    const anonGrants = await db.query<{ table_name: string; privilege_type: string }>(`
      select table_name, privilege_type
      from information_schema.role_table_grants
      where table_schema = 'public' and grantee = 'anon';
    `);
    assert.deepEqual(anonGrants.rows, [], 'anon deve ter ZERO grants em public.*');

    const dateTypes = await db.query<{ table_name: string; column_name: string; data_type: string }>(`
      select table_name, column_name, data_type
      from information_schema.columns
      where table_schema = 'public'
        and (
          (table_name = 'attendance_sessions' and column_name in ('session_date', 'created_at', 'updated_at'))
          or (table_name = 'retroactive_permissions' and column_name in ('target_sunday', 'expires_at', 'used_at'))
          or (table_name = 'members' and column_name in ('birth_date', 'archived_at'))
        )
      order by table_name, column_name;
    `);
    const typeMap = new Map(dateTypes.rows.map((r) => [`${r.table_name}.${r.column_name}`, r.data_type]));
    assert.equal(typeMap.get('attendance_sessions.session_date'), 'date');
    assert.equal(typeMap.get('attendance_sessions.created_at'), 'timestamp with time zone');
    assert.equal(typeMap.get('retroactive_permissions.target_sunday'), 'date');
    assert.equal(typeMap.get('retroactive_permissions.expires_at'), 'timestamp with time zone');
    assert.equal(typeMap.get('members.birth_date'), 'date');
    assert.equal(typeMap.get('members.archived_at'), 'timestamp with time zone');
  });

  it('2. constraints, unicidade de sessao (principal + grupo), emails obrigatorios e protecao de historico', async () => {
    await assert.rejects(
      () =>
        db.exec(`
          insert into public.attendance_sessions (stake_id, unit_id, session_date, visitors_count)
          values ('${IDS.stakes.a}', '${IDS.units.a1}', '2026-12-27', -1);
        `),
      (err: unknown) => (err as { code?: string }).code === '23514'
    );

    await assert.rejects(
      () =>
        db.exec(`
          insert into public.attendance_sessions (stake_id, unit_id, session_date, version)
          values ('${IDS.stakes.a}', '${IDS.units.a1}', '2026-12-27', 0);
        `),
      (err: unknown) => (err as { code?: string }).code === '23514'
    );

    await assert.rejects(
      () =>
        db.exec(`
          insert into public.missionary_coordination_status (stake_id, unit_id, month, year)
          values ('${IDS.stakes.a}', '${IDS.units.a1}', 13, 2026);
        `),
      (err: unknown) => (err as { code?: string }).code === '23514'
    );

    // Email real obrigatorio (DEC-02)
    await assert.rejects(
      async () => {
        await db.exec(`
          insert into auth.users (id, email) values ('10000000-0000-4000-8000-000000000099', 'invalido');
          insert into public.user_profiles (id, stake_id, unit_id, username, email, role, access_mode, unit_access_scope)
          values ('10000000-0000-4000-8000-000000000099', '${IDS.stakes.a}', '${IDS.units.a1}', 'bad_email', 'sem-arroba', 'unidade', 'restrito', 'full');
        `);
      },
      (err: unknown) => (err as { code?: string }).code === '23514'
    );

    // Duplicata de reuniao principal (group_id IS NULL) na mesma unidade/data
    await assert.rejects(
      () =>
        db.exec(`
          insert into public.attendance_sessions (stake_id, unit_id, session_date, status)
          values ('${IDS.stakes.a}', '${IDS.units.a1}', '2026-12-20', 'completed');
        `),
      (err: unknown) => (err as { code?: string }).code === '23505'
    );

    // Mesmo domingo/unidade COM group_id diferente e permitido; duplicar o mesmo grupo e bloqueado
    await db.exec(`
      insert into public.attendance_sessions (stake_id, unit_id, group_id, session_date, status)
      values ('${IDS.stakes.a}', '${IDS.units.a1}', '${IDS.groups.a1}', '2026-12-20', 'completed');
    `);
    await assert.rejects(
      () =>
        db.exec(`
          insert into public.attendance_sessions (stake_id, unit_id, group_id, session_date, status)
          values ('${IDS.stakes.a}', '${IDS.units.a1}', '${IDS.groups.a1}', '2026-12-20', 'completed');
        `),
      (err: unknown) => (err as { code?: string }).code === '23505'
    );

    // Duplicata de (session_id, member_id) em attendance_records
    await assert.rejects(
      () =>
        db.exec(`
          insert into public.attendance_records (stake_id, unit_id, session_id, member_id, present, member_name_snapshot)
          values ('${IDS.stakes.a}', '${IDS.units.a1}', '${IDS.sessions.a1}', '${IDS.members.a1_1}', true, 'Duplicado');
        `),
      (err: unknown) => (err as { code?: string }).code === '23505'
    );

    // DELETE fisico de membro com historico e bloqueado (23001 restrict_violation); arquivamento preserva snapshot
    await assert.rejects(
      () => db.exec(`delete from public.members where id = '${IDS.members.a1_1}';`),
      (err: unknown) => (err as { code?: string }).code === '23001'
    );

    // Limpa sessao de grupo criada neste teste para nao interferir nos testes seguintes
    await db.exec(`
      delete from public.attendance_sessions
      where unit_id = '${IDS.units.a1}' and group_id = '${IDS.groups.a1}' and session_date = '2026-12-20';
    `);
  });

  it('3. matriz completa RLS: Presidencia A, Sumo A1 (DEC-01), Lider A1, Missao A1, Inativo e anon', async () => {
    // 3.1 Presidência / Secretário Estaca A (geral): ve A1 + A2, NAO ve B1
    await asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
      const sessions = await tx.query<{ unit_id: string }>(`select unit_id from public.attendance_sessions order by unit_id;`);
      assert.deepEqual(
        sessions.rows.map((r) => r.unit_id),
        [IDS.units.a1, IDS.units.a2]
      );

      const confs = await tx.query<{ stake_id: string }>(`select stake_id from public.stake_conferences;`);
      assert.deepEqual(confs.rows.map((r) => r.stake_id), [IDS.stakes.a]);

      // Pode auditar e ler audit_logs apenas da propria Estaca
      await tx.exec(`
        insert into public.audit_logs (stake_id, actor_user_id, action, entity_type)
        values ('${IDS.stakes.a}', '${IDS.users.presA}', 'TEST_AUDIT', 'stake');
      `);
      const logs = await tx.query<{ action: string }>(`select action from public.audit_logs;`);
      assert.equal(logs.rows.length, 1);
    });

    // Tentar escrever Estaca B: 42501
    await expectTxError(
      db,
      'authenticated',
      IDS.users.presA,
      `insert into public.stake_conferences (stake_id, title, conference_year, conference_month) values ('${IDS.stakes.b}', 'Invasao B', 2026, 12);`,
      '42501'
    );
    // audit_logs e append-only (sem UPDATE/DELETE)
    await expectTxError(db, 'authenticated', IDS.users.presA, `delete from public.audit_logs;`, '42501');
    // Tabelas server-only bloqueadas mesmo para admin da estaca
    await expectTxError(db, 'authenticated', IDS.users.presA, `select * from public.rate_limit_buckets;`, '42501');
    await expectTxError(db, 'authenticated', IDS.users.presA, `select * from public.idempotency_keys;`, '42501');

    // 3.2 Sumo Conselheiro A (restrito, delegado somente a A1 — DEC-01 = A)
    await asRole(db, 'authenticated', IDS.users.sumoA1, async (tx) => {
      // Ve apenas A1 em dados operacionais (A2 nao delegada e B1 bloqueadas)
      const sessions = await tx.query<{ unit_id: string }>(`select unit_id from public.attendance_sessions;`);
      assert.deepEqual(sessions.rows.map((r) => r.unit_id), [IDS.units.a1]);

      // Ve conselho de Estaca A (visualizar)
      const council = await tx.query<{ stake_id: string }>(`select stake_id from public.stake_council_meetings;`);
      assert.deepEqual(council.rows.map((r) => r.stake_id), [IDS.stakes.a]);

      // Bloqueia gestao (stake_indicator_settings -> 0 linhas)
      const settings = await tx.query(`select * from public.stake_indicator_settings;`);
      assert.equal(settings.rows.length, 0);

      // PERMITE editar coordenacao_missionaria (excecao padrao da matriz)
      await tx.exec(`
        insert into public.missionary_coordination_actions (stake_id, unit_id, what, status)
        values ('${IDS.stakes.a}', '${IDS.units.a1}', 'Acao sintetica sumo', 'pendente');
      `);
    });

    // Bloqueia escrita em card visualizar (reuniao_sumo)
    await expectTxError(
      db,
      'authenticated',
      IDS.users.sumoA1,
      `insert into public.stake_council_meetings (stake_id, meeting_date, status) values ('${IDS.stakes.a}', '2026-12-27', 'agendada');`,
      '42501'
    );
    // Bloqueia escrita em gestao (unidades_estaca / unit_reorganizations)
    await expectTxError(
      db,
      'authenticated',
      IDS.users.sumoA1,
      `insert into public.unit_reorganizations (stake_id, payload) values ('${IDS.stakes.a}', '{}'::jsonb);`,
      '42501'
    );

    // 3.3 Lider de Unidade A1 (full)
    await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      const members = await tx.query<{ unit_id: string }>(`select unit_id from public.members order by id;`);
      assert.ok(members.rows.length >= 2);
      assert.ok(members.rows.every((r) => r.unit_id === IDS.units.a1));

      // Bloqueia leitura da estaca (conselho/gestao)
      const council = await tx.query(`select * from public.stake_council_meetings;`);
      assert.equal(council.rows.length, 0);

      // Bloqueia auto-escalacao em user_profiles
      const upd = await tx.query(`
        update public.user_profiles set role = 'estaca', access_mode = 'geral'
        where id = '${IDS.users.liderA1}'
        returning id;
      `);
      assert.equal(upd.rows.length, 0, 'Lider de unidade nao pode escalar o proprio perfil');
    });
    // Bloqueia insercao em A2
    await expectTxError(
      db,
      'authenticated',
      IDS.users.liderA1,
      `insert into public.members (stake_id, unit_id, full_name, gender) values ('${IDS.stakes.a}', '${IDS.units.a2}', 'Intruso A2', 'M');`,
      '42501'
    );

    // 3.4 Coordenacao Missionaria A1 (missionary_coordination)
    await asRole(db, 'authenticated', IDS.users.missaoA1, async (tx) => {
      // Leitura permitida na projecao minima v_unit_missionary_directory (sem ministration_notes)
      const dir = await tx.query<{ unit_id: string }>(`select unit_id from public.v_unit_missionary_directory;`);
      assert.ok(dir.rows.length >= 2);
      assert.ok(dir.rows.every((r) => r.unit_id === IDS.units.a1));

      // Escrita permitida em missionary_coordination_actions da propria A1
      await tx.exec(`
        insert into public.missionary_coordination_actions (stake_id, unit_id, what, status)
        values ('${IDS.stakes.a}', '${IDS.units.a1}', 'Contato sintetico missao', 'pendente');
      `);

      // Bloqueia leitura de frequencia e atas sacramentais
      const sess = await tx.query(`select * from public.attendance_sessions;`);
      assert.equal(sess.rows.length, 0);
      const mins = await tx.query(`select * from public.sacramental_minutes;`);
      assert.equal(mins.rows.length, 0);
      const families = await tx.query(`select * from public.unit_families;`);
      assert.equal(families.rows.length, 0);
    });
    // Bloqueia escrita em members e em missionary_coordination de A2
    await expectTxError(
      db,
      'authenticated',
      IDS.users.missaoA1,
      `insert into public.members (stake_id, unit_id, full_name, gender) values ('${IDS.stakes.a}', '${IDS.units.a1}', 'Sem permissao', 'F');`,
      '42501'
    );
    await expectTxError(
      db,
      'authenticated',
      IDS.users.missaoA1,
      `insert into public.missionary_coordination_actions (stake_id, unit_id, what, status) values ('${IDS.stakes.a}', '${IDS.units.a2}', 'Invasao A2', 'pendente');`,
      '42501'
    );

    // 3.5 Usuario inativo: 0 linhas em todas as tabelas privadas
    await asRole(db, 'authenticated', IDS.users.inativoA1, async (tx) => {
      const m = await tx.query(`select * from public.members;`);
      const s = await tx.query(`select * from public.attendance_sessions;`);
      const p = await tx.query(`select * from public.user_profiles;`);
      assert.equal(m.rows.length, 0);
      assert.equal(s.rows.length, 0);
      // Ainda pode ler apenas a propria linha de perfil para exibir "conta desativada"
      assert.equal(p.rows.length, 1);
    });

    // 3.6 Publico anonimo (anon): 42501 em tabelas privadas e storage
    await expectTxError(db, 'anon', null, `select * from public.members;`, '42501');
    await expectTxError(db, 'anon', null, `select * from public.attendance_sessions;`, '42501');
    await expectTxError(db, 'anon', null, `select * from storage.objects;`, '42501');
  });

  it('4. Storage privado conference-assets (DEC-03): CRUD isolado por Estaca e bloqueio de path invalido', async () => {
    const bucketRes = await db.query<{
      id: string;
      public: boolean;
      file_size_limit: string;
      allowed_mime_types: string[];
    }>(`select id, public, file_size_limit::text, allowed_mime_types from storage.buckets where id = 'conference-assets';`);
    assert.equal(bucketRes.rows.length, 1);
    assert.equal(bucketRes.rows[0].public, false);
    assert.equal(bucketRes.rows[0].file_size_limit, '1572864');
    assert.deepEqual(bucketRes.rows[0].allowed_mime_types, ['image/jpeg', 'image/png', 'image/webp']);

    const assetPathA = `${IDS.stakes.a}/banner.webp`;
    // Presidência A: INSERT + SELECT + UPDATE + DELETE OK
    await asRole(db, 'authenticated', IDS.users.presA, async (tx) => {
      await tx.exec(`
        insert into storage.objects (bucket_id, name, owner)
        values ('conference-assets', '${assetPathA}', '${IDS.users.presA}');
      `);
      const sel = await tx.query(`select name from storage.objects where name = '${assetPathA}';`);
      assert.equal(sel.rows.length, 1);
      await tx.exec(`update storage.objects set name = '${IDS.stakes.a}/banner-v2.webp' where name = '${assetPathA}';`);
      await tx.exec(`update storage.objects set name = '${assetPathA}' where name = '${IDS.stakes.a}/banner-v2.webp';`);
    });

    // Presidência B: 0 linhas em Estaca A e bloqueio de INSERT em Estaca A
    await asRole(db, 'authenticated', IDS.users.presB, async (tx) => {
      const sel = await tx.query(`select name from storage.objects where name = '${assetPathA}';`);
      assert.equal(sel.rows.length, 0);
    });
    await expectTxError(
      db,
      'authenticated',
      IDS.users.presB,
      `insert into storage.objects (bucket_id, name, owner) values ('conference-assets', '${IDS.stakes.a}/hack.png', '${IDS.users.presB}');`,
      '42501'
    );

    // Path malformado nao pode gerar erro 22P02; deve negar com 42501
    await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      const sel = await tx.query(`select name from storage.objects where bucket_id = 'conference-assets';`);
      assert.equal(sel.rows.length, 0);
    });
    await expectTxError(
      db,
      'authenticated',
      IDS.users.liderA1,
      `insert into storage.objects (bucket_id, name, owner) values ('conference-assets', 'not-a-uuid/file.png', '${IDS.users.liderA1}');`,
      '42501'
    );
  });

  it('5. operacoes compostas transacionais: rollback em falha, OCC (40001), idempotency_key e consumo retroativo', async () => {
    const permId = '95000000-0000-4000-8000-000000000001';
    const tokenHash = 'a'.repeat(64);
    await db.exec(`
      insert into public.retroactive_permissions (id, stake_id, unit_id, created_by, token_hash, target_sunday, reason, status, expires_at)
      values ('${permId}', '${IDS.stakes.a}', '${IDS.units.a1}', '${IDS.users.presA}', '${tokenHash}', '2026-12-27', 'Teste atomico', 'active', now() + interval '48 hours');
    `);

    // 5.1 Rollback total se um registro falhar (membro inexistente)
    await assert.rejects(() =>
      asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
        await tx.query(
          `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb);`,
          [
            IDS.stakes.a,
            IDS.units.a1,
            '2026-12-27',
            JSON.stringify([
              { member_id: IDS.members.a1_1, present: true, member_name_snapshot: 'OK' },
              { member_id: '50000000-0000-4000-8000-000000000999', present: true, member_name_snapshot: 'FK ruim' },
            ]),
          ]
        );
      })
    );
    const orphan = await db.query(
      `select id from public.attendance_sessions where unit_id = $1 and session_date = '2026-12-27';`,
      [IDS.units.a1]
    );
    assert.equal(orphan.rows.length, 0, 'Sessao orfa nao pode persistir apos falha no lote de registros');

    // 5.2 Salvamento atomico + consumo de retroactive_permission + replay idempotente
    const idemKey = '96000000-0000-4000-8000-000000000001';
    const res1 = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return await tx.query<{ res: { session_id: string; version: number; records_saved: number; idempotent_replay: boolean } }>(
        `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 3, null, 1, 'completed', 'Nota', null, $5::uuid, $6::uuid) as res;`,
        [
          IDS.stakes.a,
          IDS.units.a1,
          '2026-12-27',
          JSON.stringify([
            { member_id: IDS.members.a1_1, present: true, member_name_snapshot: 'Pessoa Sintetica A1 Uno' },
          ]),
          idemKey,
          permId,
        ]
      );
    });
    assert.equal(res1.rows[0].res.version, 1);
    assert.equal(res1.rows[0].res.records_saved, 1);
    assert.equal(res1.rows[0].res.idempotent_replay, false);

    const permAfter = await db.query<{ status: string }>(
      `select status from public.retroactive_permissions where id = $1;`,
      [permId]
    );
    assert.equal(permAfter.rows[0].status, 'used');

    const replay = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return await tx.query<{ res: { session_id: string; version: number; idempotent_replay: boolean } }>(
        `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 3, null, 1, 'completed', 'Nota', null, $5::uuid, $6::uuid) as res;`,
        [
          IDS.stakes.a,
          IDS.units.a1,
          '2026-12-27',
          JSON.stringify([
            { member_id: IDS.members.a1_1, present: true, member_name_snapshot: 'Pessoa Sintetica A1 Uno' },
          ]),
          idemKey,
          permId,
        ]
      );
    });
    assert.equal(replay.rows[0].res.idempotent_replay, true);
    assert.equal(replay.rows[0].res.session_id, res1.rows[0].res.session_id);

    // 5.3 Conflito OCC (40001) quando expected_version diverge
    const updOk = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return await tx.query<{ res: { version: number } }>(
        `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 4, null, 1, 'completed', 'V2', 1) as res;`,
        [
          IDS.stakes.a,
          IDS.units.a1,
          '2026-12-27',
          JSON.stringify([
            { member_id: IDS.members.a1_1, present: true, member_name_snapshot: 'Pessoa Sintetica A1 Uno' },
          ]),
        ]
      );
    });
    assert.equal(updOk.rows[0].res.version, 2);

    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
          await tx.query(
            `select public.save_attendance_session_atomic($1, $2, $3::date, $4::jsonb, null, 5, null, 1, 'completed', 'Stale', 1) as res;`,
            [IDS.stakes.a, IDS.units.a1, '2026-12-27', '[]']
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '40001'
    );

    // 5.4 create_member_with_history atomico sob RLS
    const newMemberId = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      const r = await tx.query<{ id: string }>(
        `select public.create_member_with_history($1, $2, 'Novo Membro Sintetico', 'F', '2026-12-21'::date, 'novo_membro', 'leg-new-1') as id;`,
        [IDS.stakes.a, IDS.units.a1]
      );
      return r.rows[0].id;
    });
    const hist = await db.query(`select * from public.member_unit_history where member_id = $1;`, [newMemberId]);
    assert.equal(hist.rows.length, 1);

    await assert.rejects(
      () =>
        asRole(db, 'authenticated', IDS.users.missaoA1, async (tx) => {
          await tx.query(
            `select public.create_member_with_history($1, $2, 'Negado', 'M', '2026-12-21'::date);`,
            [IDS.stakes.a, IDS.units.a1]
          );
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    // 5.5 View v_unit_attendance_summary respeita RLS (security_invoker)
    const sumA1 = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      return await tx.query<{ unit_id: string }>(`select unit_id from public.v_unit_attendance_summary;`);
    });
    assert.ok(sumA1.rows.length >= 2);
    assert.ok(sumA1.rows.every((r) => r.unit_id === IDS.units.a1));
  });

  it('6. seed.sql executa limpo em banco isolado novo e usa exclusivamente e-mails sinteticos @example.test', async () => {
    const fresh = await createMigratedDb();
    try {
      await fresh.exec(fs.readFileSync(SEED_PATH, 'utf8'));
      const emails = await fresh.query<{ email: string }>(`select email from public.user_profiles;`);
      assert.equal(emails.rows.length, 6);
      assert.ok(emails.rows.every((r) => r.email.endsWith('@example.test')));
    } finally {
      await fresh.close();
    }
  });
});
