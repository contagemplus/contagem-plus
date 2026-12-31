import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const SEED_PATH = path.join(ROOT, 'supabase', 'seed.sql');

const IDS = {
  sysAdmin: '10000000-0000-4000-8000-000000000099',
  presA: '10000000-0000-4000-8000-000000000001',
  liderA1: '10000000-0000-4000-8000-000000000003',
  promotedTarget: '10000000-0000-4000-8000-000000000088',
  stakeA: '20000000-0000-4000-8000-00000000000a',
  unitA1: '30000000-0000-4000-8000-0000000000a1',
  unitNew: '30000000-0000-4000-8000-0000000000a9',
  memberNew: '50000000-0000-4000-8000-000000000099',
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
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
    select string_to_array(trim(both '/' from regexp_replace(name, '/[^/]+$', '')), '/');
  $$;
  grant execute on function storage.foldername(text) to anon, authenticated, service_role;
`;

describe('04.02 — Conta superior oculta (is_system_admin) sob RLS estrito', () => {
  let db: PGlite;

  async function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
    try {
      return await fn();
    } finally {
      await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
    }
  }

  async function asAnon<T>(fn: () => Promise<T>): Promise<T> {
    await db.exec(`set role anon; select set_config('request.jwt.claim.sub', '', false);`);
    try {
      return await fn();
    } finally {
      await db.exec(`reset role;`);
    }
  }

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

    // Cria conta sintética oculta (como ocorreria via SQL Editor / service_role)
    await db.exec(`
      insert into auth.users (id, email) values
        ('${IDS.sysAdmin}', 'admin-sys@example.test'),
        ('${IDS.promotedTarget}', 'novo-admin@example.test');

      insert into public.user_profiles (
        id, stake_id, username, email, role, calling_title,
        access_mode, unit_full_access, status, is_system_admin
      ) values (
        '${IDS.sysAdmin}',
        '${IDS.stakeA}',
        'admin.sistema',
        'admin-sys@example.test',
        'estaca',
        'Administrador do Sistema',
        'geral',
        true,
        'active',
        true
      );
    `);
  });

  after(async () => {
    await db.close();
  });

  it('1. sistema oculto lê o próprio perfil, cria unidades/membros e gerencia líderes normais', async () => {
    await asUser(IDS.sysAdmin, async () => {
      const own = await db.query<{ id: string; is_system_admin: boolean }>(
        `select id, is_system_admin from public.user_profiles where id = '${IDS.sysAdmin}'`
      );
      assert.equal(own.rows.length, 1);
      assert.equal(own.rows[0].is_system_admin, true);

      const allVisible = await db.query<{ id: string }>(
        `select id from public.user_profiles where stake_id = '${IDS.stakeA}'`
      );
      assert.ok(allVisible.rows.some((r) => r.id === IDS.presA));
      assert.ok(allVisible.rows.some((r) => r.id === IDS.sysAdmin));

      await db.exec(`
        insert into public.units (id, stake_id, name, active)
        values ('${IDS.unitNew}', '${IDS.stakeA}', 'Ala Sintética Nova', true);
      `);

      await db.exec(`
        insert into public.members (id, stake_id, unit_id, full_name, gender, member_status)
        values ('${IDS.memberNew}', '${IDS.stakeA}', '${IDS.unitNew}', 'Pessoa Sintética Teste', 'M', 'membro');
      `);

      const updatedNormal = await db.query<{ id: string }>(
        `update public.user_profiles set calling_title = 'Presidente da Estaca (Teste)' where id = '${IDS.presA}' returning id`
      );
      assert.equal(updatedNormal.rows.length, 1);
    });
  });

  it('2. líder estaca geral (presA) não vê, não altera e não exclui a conta oculta', async () => {
    await asUser(IDS.presA, async () => {
      const listAll = await db.query<{ id: string; is_system_admin: boolean }>(
        `select id, is_system_admin from public.user_profiles where stake_id = '${IDS.stakeA}'`
      );
      assert.equal(listAll.rows.some((r) => r.id === IDS.sysAdmin), false);
      assert.equal(listAll.rows.some((r) => r.is_system_admin), false);
      assert.equal(listAll.rows.some((r) => r.id === IDS.presA), true);

      const directSelect = await db.query<{ id: string }>(
        `select id from public.user_profiles where id = '${IDS.sysAdmin}'`
      );
      assert.equal(directSelect.rows.length, 0);

      const directUpdate = await db.query<{ id: string }>(
        `update public.user_profiles set calling_title = 'Alterado' where id = '${IDS.sysAdmin}' returning id`
      );
      assert.equal(directUpdate.rows.length, 0);

      const directDelete = await db.query<{ id: string }>(
        `delete from public.user_profiles where id = '${IDS.sysAdmin}' returning id`
      );
      assert.equal(directDelete.rows.length, 0);
    });
  });

  it('3. ninguém autenticado consegue inserir ou promover is_system_admin = true (42501)', async () => {
    await asUser(IDS.presA, async () => {
      await assert.rejects(
        () =>
          db.exec(`
            insert into public.user_profiles (
              id, stake_id, username, email, role, access_mode, status, is_system_admin
            ) values (
              '${IDS.promotedTarget}', '${IDS.stakeA}', 'tentativa.admin',
              'novo-admin@example.test', 'estaca', 'geral', 'active', true
            );
          `),
        (err: unknown) => (err as { code?: string }).code === '42501'
      );

      await assert.rejects(
        () =>
          db.exec(`
            update public.user_profiles
            set is_system_admin = true
            where id = '${IDS.presA}';
          `),
        (err: unknown) => (err as { code?: string }).code === '42501'
      );
    });

    await asUser(IDS.sysAdmin, async () => {
      await assert.rejects(
        () =>
          db.exec(`
            update public.user_profiles
            set is_system_admin = true
            where id = '${IDS.presA}';
          `),
        (err: unknown) => (err as { code?: string }).code === '42501'
      );
    });
  });

  it('4. líder de unidade e anon não acessam a conta oculta', async () => {
    await asUser(IDS.liderA1, async () => {
      const res = await db.query<{ id: string }>(
        `select id from public.user_profiles where id = '${IDS.sysAdmin}'`
      );
      assert.equal(res.rows.length, 0);
    });

    await asAnon(async () => {
      await assert.rejects(
        () => db.query(`select id from public.user_profiles`),
        (err: unknown) => (err as { code?: string }).code === '42501'
      );
    });
  });
});
