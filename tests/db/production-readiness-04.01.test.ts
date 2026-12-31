import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const VERIFY_SQL_PATH = path.join(ROOT, 'supabase', 'verify-prod-env-04.01.sql');
const RUNBOOK_PATH = path.join(ROOT, 'docs', 'plano-operacional-producao-04.01.md');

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

interface Prod0401AuditJson {
  stage: string;
  all_checks_ok: boolean;
  schema_security: {
    public_tables: number;
    tables_without_rls: number;
    tables_without_force_rls: number;
    anon_public_table_grants: number;
    public_views_total: number;
    views_without_security_invoker: number;
    views_readable_by_anon: number;
    public_security_definer_funcs: number;
    public_funcs_without_empty_search_path: number;
    public_funcs_executable_by_anon: number;
    private_security_definer_funcs: number;
    private_secdef_without_empty_search_path: number;
    private_secdef_executable_by_anon: number;
  };
  storage_security: {
    conference_assets_bucket_private_ok: boolean;
    conference_assets_policies: number;
    storage_objects_count: number;
  };
  clean_empty_state: {
    auth_users: number;
    user_profiles: number;
    stakes: number;
    units: number;
    members: number;
    attendance_sessions: number;
    attendance_records: number;
    sacramental_minutes: number;
  };
}

describe('04.01 — Validação sintética de ambiente de produção vazio (sem seed.sql)', () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SUPABASE_SHIM_SQL);

    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    assert.equal(migrationFiles.length, 10, 'Devem existir exatamente 10 migrations versionadas');

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      await db.exec(sql);
    }
  });

  after(async () => {
    await db.close();
  });

  it('1. supabase/verify-prod-env-04.01.sql valida segurança completa e base 100% vazia após as 8 migrations', async () => {
    const verifySql = fs.readFileSync(VERIFY_SQL_PATH, 'utf8');
    const result = await db.query<{ prod_0401_audit_json: string }>(verifySql);
    assert.equal(result.rows.length, 1);

    const audit = JSON.parse(result.rows[0].prod_0401_audit_json) as Prod0401AuditJson;

    assert.equal(audit.stage, '04.01');
    assert.equal(audit.all_checks_ok, true);

    assert.equal(audit.schema_security.public_tables, 46);
    assert.equal(audit.schema_security.tables_without_rls, 0);
    assert.equal(audit.schema_security.tables_without_force_rls, 0);
    assert.equal(audit.schema_security.anon_public_table_grants, 0);
    assert.equal(audit.schema_security.public_views_total, 2);
    assert.equal(audit.schema_security.views_without_security_invoker, 0);
    assert.equal(audit.schema_security.views_readable_by_anon, 0);
    assert.equal(audit.schema_security.public_security_definer_funcs, 0);
    assert.equal(audit.schema_security.public_funcs_without_empty_search_path, 0);
    assert.equal(audit.schema_security.public_funcs_executable_by_anon, 0);
    assert.ok(audit.schema_security.private_security_definer_funcs >= 6);
    assert.equal(audit.schema_security.private_secdef_without_empty_search_path, 0);
    assert.equal(audit.schema_security.private_secdef_executable_by_anon, 0);

    assert.equal(audit.storage_security.conference_assets_bucket_private_ok, true);
    assert.equal(audit.storage_security.conference_assets_policies, 4);
    assert.equal(audit.storage_security.storage_objects_count, 0);

    assert.deepEqual(audit.clean_empty_state, {
      auth_users: 0,
      user_profiles: 0,
      stakes: 0,
      units: 0,
      members: 0,
      attendance_sessions: 0,
      attendance_records: 0,
      sacramental_minutes: 0,
    });
  });

  it('2. docs/plano-operacional-producao-04.01.md contém todas as salvaguardas obrigatórias e terminologia oficial', () => {
    assert.equal(fs.existsSync(RUNBOOK_PATH), true);
    const runbook = fs.readFileSync(RUNBOOK_PATH, 'utf8');

    assert.equal(/\bpastora(?:l|is)\b/i.test(runbook), false, 'Não usar termo proibido');
    assert.match(runbook, /NUNCA.*seed\.sql/i);
    assert.match(runbook, /\$0.*Free-Tier/i);
    assert.match(runbook, /verify-prod-env-04\.01\.sql/);
    assert.match(runbook, /MCP_ISOLATION_03_11/);
    assert.match(runbook, /Ignored Build Step/);
    assert.match(runbook, /EVIDÊNCIA EXPURGADA — ETAPA 04\.01/);
    assert.match(runbook, /04\.04/);
  });

  it('3. backup-restore-postgres.mjs bloqueia restauração em alvos suspeitos de produção', async () => {
    const { validateRestoreTargetSafety } = await import('../../scripts/backup-restore-postgres.mjs');

    const withoutFlag = validateRestoreTargetSafety({
      databaseUrl: 'postgresql://user:pass@db.staging.supabase.co:5432/postgres',
      confirmIsolatedTarget: false,
    });
    assert.equal(withoutFlag.ok, false);

    const prodHost = validateRestoreTargetSafety({
      databaseUrl: 'postgresql://user:pass@db.contagem-plus-prod.supabase.co:5432/postgres',
      confirmIsolatedTarget: true,
    });
    assert.equal(prodHost.ok, false);
    assert.match(prodHost.error || '', /produção/i);
  });
});
