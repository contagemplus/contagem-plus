import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import {
  buildSpreadsheetImportSql,
  parseMembersRows,
} from '@/lib/migration/spreadsheet-members';

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const VERIFY_SQL_PATH = path.join(ROOT, 'supabase', 'verify-prod-post-import-04.03.sql');
const RUNBOOK_PATH = path.join(ROOT, 'docs', 'validacao-pos-importacao-04.03.md');

const SYS_ADMIN_ID = '10000000-0000-4000-8000-000000000099';
const STAKE_ID = '20000000-0000-4000-8000-0000000000aa';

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

interface Prod0403AuditJson {
  stage: string;
  all_checks_ok: boolean;
  schema_and_rls: {
    public_tables: number;
    tables_without_rls: number;
    tables_without_force_rls: number;
    anon_public_table_grants: number;
    public_views_total: number;
    views_without_security_invoker: number;
    views_readable_by_anon: number;
    public_custom_security_definer_funcs: number;
    public_funcs_executable_by_anon: number;
    private_security_definer_funcs: number;
    private_secdef_without_empty_search_path: number;
    private_secdef_executable_by_anon: number;
    hidden_system_admin_column_exists: boolean;
    user_profiles_rls_hides_system_admin: boolean;
    conference_assets_bucket_private_ok: boolean;
    conference_assets_policies: number;
  };
  entity_counts: {
    auth_users: number;
    user_profiles: number;
    system_admins: number;
    visible_leader_accounts: number;
    stakes: number;
    active_stakes: number;
    units: number;
    active_units: number;
    unit_profiles: number;
    members: number;
    active_members: number;
    member_unit_history: number;
  };
  data_integrity: {
    profiles_without_auth_user: number;
    auth_users_without_profile: number;
    units_without_profile: number;
    members_without_active_unit_history: number;
    duplicate_members_in_unit: number;
    invalid_member_birth_dates: number;
    members_with_mismatched_stake: number;
    attendance_records_with_mismatched_scope: number;
    attendance_sessions_invalid_counts: number;
    attendance_sessions_far_future_dates: number;
  };
  synthetic_data_leak_check: {
    synthetic_auth_emails: number;
    synthetic_profile_emails: number;
    synthetic_stakes: number;
    synthetic_units: number;
    synthetic_members: number;
  };
  readiness_flags: {
    has_active_stake: boolean;
    has_hidden_system_admin: boolean;
  };
}

describe('04.03 — Validação pós-importação em PostgreSQL/PGlite (sem dados reais)', () => {
  let db: PGlite;
  const verifySql = fs.readFileSync(VERIFY_SQL_PATH, 'utf8');

  async function runAudit(): Promise<{ raw: string; json: Prod0403AuditJson }> {
    const res = await db.query<{ prod_0403_audit_json: string }>(verifySql);
    assert.equal(res.rows.length, 1);
    const raw = res.rows[0].prod_0403_audit_json;
    return { raw, json: JSON.parse(raw) as Prod0403AuditJson };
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

    // Simula a função nativa rls_auto_enable do Supabase (sem acesso anon) e bootstrap limpo 04.02
    await db.exec(`
      create or replace function public.rls_auto_enable()
      returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
      begin
        null;
      end;
      $$;
      revoke all on function public.rls_auto_enable() from public, anon;

      insert into auth.users (id, email) values ('${SYS_ADMIN_ID}', 'operador-admin@contagem-local.invalid');
      insert into public.stakes (id, name, status) values ('${STAKE_ID}', 'Estaca Contagem Brasil de Sião', 'active');
      insert into public.user_profiles (
        id, stake_id, username, email, role, calling_title,
        access_mode, unit_full_access, status, is_system_admin
      ) values (
        '${SYS_ADMIN_ID}', '${STAKE_ID}', 'admin.sistema', 'operador-admin@contagem-local.invalid',
        'estaca', 'Administrador do Sistema', 'geral', true, 'active', true
      );
    `);
  });

  after(async () => {
    await db.close();
  });

  it('1. aprova estado limpo pós-04.02 ignorando rls_auto_enable nativa e sem vazar PII', async () => {
    const { raw, json } = await runAudit();
    assert.equal(json.stage, '04.03');
    assert.equal(json.all_checks_ok, true);
    assert.equal(json.schema_and_rls.public_custom_security_definer_funcs, 0);
    assert.equal(json.schema_and_rls.hidden_system_admin_column_exists, true);
    assert.equal(json.schema_and_rls.user_profiles_rls_hides_system_admin, true);
    assert.equal(json.entity_counts.active_stakes, 1);
    assert.equal(json.entity_counts.system_admins, 1);
    assert.equal(json.entity_counts.units, 0);
    assert.equal(json.entity_counts.members, 0);
    assert.equal(json.readiness_flags.has_active_stake, true);
    assert.equal(json.readiness_flags.has_hidden_system_admin, true);

    // Garante que o JSON não expõe e-mail, UUID ou nome
    assert.equal(raw.includes('operador-admin'), false);
    assert.equal(raw.includes(SYS_ADMIN_ID), false);
    assert.equal(raw.includes('Estaca Contagem'), false);
  });

  it('2. aprova estado populado após importação de planilha (integridade 100%, zero duplicatas)', async () => {
    const parsed = parseMembersRows(
      [
        ['Nome completo', 'Sexo', 'Data de nascimento', 'Telefone'],
        ['Cardoso, Maria Clara', 'F', '15/03', '8800-0001'],
        ['Rocha, Pedro Henrique', 'M', '18/01/2013', '(31) 3000-0002'],
      ],
      { unitName: 'Ala Eldorado', defaultDdd: '31', referenceYear: 2026 }
    );
    await db.exec(
      buildSpreadsheetImportSql(parsed, {
        createUnit: true,
        dryRun: false,
        startDateIso: '2026-12-29',
      })
    );

    const { json } = await runAudit();
    assert.equal(json.all_checks_ok, true);
    assert.equal(json.entity_counts.units, 1);
    assert.equal(json.entity_counts.unit_profiles, 1);
    assert.equal(json.entity_counts.members, 2);
    assert.equal(json.entity_counts.member_unit_history, 2);
    assert.equal(json.data_integrity.units_without_profile, 0);
    assert.equal(json.data_integrity.members_without_active_unit_history, 0);
    assert.equal(json.data_integrity.duplicate_members_in_unit, 0);
    assert.equal(json.synthetic_data_leak_check.synthetic_members, 0);
  });

  it('3. detecta falhas injetadas (função SECURITY DEFINER indevida, e-mail sintético, membro sem histórico e duplicata)', async () => {
    await db.exec(`
      create or replace function public.bad_custom_secdef()
      returns void language sql security definer as $$ select 1; $$;

      insert into auth.users (id, email)
      values ('10000000-0000-4000-8000-000000000077', 'leak@example.test');

      insert into public.members (stake_id, unit_id, full_name, gender, birth_day, birth_month, birth_year, member_status)
      select stake_id, id, 'Duplicado Alfa', 'M', 10, 5, 1995, 'membro' from public.units limit 1;

      insert into public.members (stake_id, unit_id, full_name, gender, birth_day, birth_month, birth_year, member_status)
      select stake_id, id, 'Duplicado Alfa', 'M', 10, 5, 1995, 'membro' from public.units limit 1;
    `);

    const { json } = await runAudit();
    assert.equal(json.all_checks_ok, false);
    assert.equal(json.schema_and_rls.public_custom_security_definer_funcs, 1);
    assert.equal(json.synthetic_data_leak_check.synthetic_auth_emails, 1);
    assert.equal(json.data_integrity.auth_users_without_profile, 1);
    assert.equal(json.data_integrity.members_without_active_unit_history, 2);
    assert.equal(json.data_integrity.duplicate_members_in_unit, 1);
  });

  it('4. docs/validacao-pos-importacao-04.03.md contém instruções obrigatórias e terminologia oficial', () => {
    assert.equal(fs.existsSync(RUNBOOK_PATH), true);
    const runbook = fs.readFileSync(RUNBOOK_PATH, 'utf8');
    assert.equal(/\bpastora(?:l|is)\b/i.test(runbook), false, 'Não usar termo proibido');
    assert.match(runbook, /verify-prod-post-import-04\.03\.sql/);
    assert.match(runbook, /backup-restore-postgres\.mjs/);
    assert.match(runbook, /\$0.*Free-Tier/i);
    assert.match(runbook, /NUNCA.*contagem-plus-staging/i);
    assert.match(runbook, /EVIDÊNCIA EXPURGADA — ETAPA 04\.03/);
  });
});
