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

describe('04.02 — Importação transacional de planilhas em PGlite (base limpa sem seed.sql)', () => {
  let db: PGlite;

  const parsed = parseMembersRows(
    [
      ['Nome completo', 'Sexo', 'Data de nascimento', 'Telefone'],
      ["D'Ávila, Pedro Exemplo", 'M', '15/03', '8800-0001'],
      ['Silva, Maria Exemplo', 'F', '18/01/2013', '(31) 3000-0002'],
      ['Oliveira, Ana Exemplo', 'F', '', '(19) 98000-0003'],
      ['Souza, Lucas Exemplo', 'M', '12/09/2012', '9999999999999999'],
    ],
    { unitName: 'Ala Sintética Norte', defaultDdd: '31', referenceYear: 2026 }
  );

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

    // Simula exatamente o estado pós-bootstrap 04.02: 1 estaca ativa + 1 admin oculto
    await db.exec(`
      insert into auth.users (id, email) values ('${SYS_ADMIN_ID}', 'admin-sys@example.test');
      insert into public.stakes (id, name, status) values ('${STAKE_ID}', 'Estaca Contagem Teste', 'active');
      insert into public.user_profiles (
        id, stake_id, username, email, role, calling_title,
        access_mode, unit_full_access, status, is_system_admin
      ) values (
        '${SYS_ADMIN_ID}', '${STAKE_ID}', 'admin.sistema', 'admin-sys@example.test',
        'estaca', 'Administrador do Sistema', 'geral', true, 'active', true
      );
    `);
  });

  after(async () => {
    await db.close();
  });

  it('1. --db-dry-run executa transação completa com ROLLBACK real (0 unidades/membros gravados)', async () => {
    const sql = buildSpreadsheetImportSql(parsed, {
      createUnit: true,
      dryRun: true,
      startDateIso: '2026-12-29',
    });
    await db.exec(sql);

    const counts = await db.query<{ units: string; members: string; history: string }>(`
      select
        (select count(*) from public.units)::text as units,
        (select count(*) from public.members)::text as members,
        (select count(*) from public.member_unit_history)::text as history
    `);
    assert.deepEqual(counts.rows[0], { units: '0', members: '0', history: '0' });
  });

  it('2. --apply cria unidade, unit_profiles, membros e member_unit_history de forma atômica e idempotente', async () => {
    const sql = buildSpreadsheetImportSql(parsed, {
      createUnit: true,
      dryRun: false,
      startDateIso: '2026-12-29',
    });

    await db.exec(sql);
    // Reexecução (idempotência): zero duplicatas
    await db.exec(sql);

    const counts = await db.query<{ units: string; profiles: string; members: string; history: string }>(`
      select
        (select count(*) from public.units)::text as units,
        (select count(*) from public.unit_profiles)::text as profiles,
        (select count(*) from public.members)::text as members,
        (select count(*) from public.member_unit_history)::text as history
    `);
    assert.deepEqual(counts.rows[0], {
      units: '1',
      profiles: '1',
      members: '4',
      history: '4',
    });

    const rows = await db.query<{
      full_name: string;
      gender: string;
      birth_date: string | null;
      birth_day: number | null;
      birth_month: number | null;
      birth_year: number | null;
      attendance_group: string | null;
      adult_organization_manual: string | null;
      phone: string | null;
    }>(`
      select full_name, gender, birth_date::text, birth_day, birth_month, birth_year,
             attendance_group, adult_organization_manual, phone
      from public.members
      order by full_name asc
    `);

    const byName = new Map(rows.rows.map((r) => [r.full_name, r]));
    assert.equal(byName.get("Pedro Exemplo D'Ávila")?.attendance_group, 'Quórum de élderes');
    assert.equal(byName.get("Pedro Exemplo D'Ávila")?.adult_organization_manual, 'elders_quorum');
    assert.equal(byName.get("Pedro Exemplo D'Ávila")?.birth_day, 15);
    assert.equal(byName.get("Pedro Exemplo D'Ávila")?.birth_month, 3);
    assert.equal(byName.get("Pedro Exemplo D'Ávila")?.birth_year, null);
    assert.equal(byName.get("Pedro Exemplo D'Ávila")?.phone, '(31) 98800-0001');

    assert.equal(byName.get('Maria Exemplo Silva')?.birth_date, '2013-01-18');
    assert.equal(byName.get('Maria Exemplo Silva')?.attendance_group, null);
    assert.equal(byName.get('Maria Exemplo Silva')?.phone, '(31) 3000-0002');

    assert.equal(byName.get('Ana Exemplo Oliveira')?.attendance_group, 'Sociedade de Socorro');
    assert.equal(byName.get('Ana Exemplo Oliveira')?.phone, '(19) 98000-0003');

    assert.equal(byName.get('Lucas Exemplo Souza')?.phone, null);
  });

  it('3. admin oculto lê unidade e membros importados via RLS e anon é bloqueado (42501)', async () => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${SYS_ADMIN_ID}', false);`);
    try {
      const unitsRes = await db.query<{ cnt: string }>(`select count(*)::text as cnt from public.units`);
      const membersRes = await db.query<{ cnt: string }>(`select count(*)::text as cnt from public.members`);
      assert.equal(unitsRes.rows[0].cnt, '1');
      assert.equal(membersRes.rows[0].cnt, '4');
    } finally {
      await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
    }

    await db.exec(`set role anon;`);
    try {
      await assert.rejects(
        () => db.query(`select id from public.members`),
        (err: unknown) => (err as { code?: string }).code === '42501'
      );
    } finally {
      await db.exec(`reset role;`);
    }
  });
});
