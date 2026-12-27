import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { NextRequest } from 'next/server';
import {
  DELETE as deleteConferenceForm,
  GET as getConferenceForms,
} from '@/app/api/conference-forms/route';
import {
  DELETE as deletePushSub,
  POST as postPushSub,
} from '@/app/api/notifications/push/subscribe/route';
import {
  LOCAL_SESSION_COOKIE_NAME,
  createLocalSessionToken,
  resolveServerSession,
} from '@/lib/server/auth-guard';
import {
  handleAuthLogin,
  handleAuthMe,
  handleGenerateRecoveryLink,
} from '@/lib/server/auth-handlers';
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  resetRateLimitsForTests,
} from '@/lib/server/conference-forms-security';
import { deleteServerForm, upsertServerForm } from '@/lib/server/conference-forms-store';
import type { ConferenceConfirmationForm } from '@/lib/types';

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

async function queryCountOrDenied(
  db: PGlite,
  role: 'anon' | 'authenticated',
  userId: string | null,
  sql: string
): Promise<number> {
  try {
    const res = await asRole(db, role, userId, (tx) => tx.query<{ n: number }>(sql));
    return Number(res.rows[0]?.n ?? 0);
  } catch (err) {
    if ((err as { code?: string })?.code === '42501') {
      return 0;
    }
    throw err;
  }
}

function makeSupabaseSessionDeps(params: {
  userId: string;
  role: 'estaca' | 'unidade';
  stakeId: string;
  unitId: string | null;
  accessMode: 'geral' | 'restrito';
  unitAccessScope: 'full' | 'missionary_coordination' | null;
  unitFullAccess: boolean;
  delegatedUnitIds?: string[];
  status?: 'active' | 'inactive' | 'pending';
  aal?: 'aal1' | 'aal2';
}) {
  return {
    useSupabase: true,
    enforcePrivilegedMfa: true,
    getSupabaseSession: async () => ({
      userId: params.userId,
      email: `${params.userId}@example.test`,
      aal: params.aal ?? 'aal1',
      profile: {
        stake_id: params.stakeId,
        unit_id: params.unitId,
        username: `user_${params.userId.slice(-4)}`,
        email: `${params.userId}@example.test`,
        role: params.role,
        access_mode: params.accessMode,
        unit_access_scope: params.unitAccessScope,
        unit_full_access: params.unitFullAccess,
        permissions_override: null,
        status: params.status ?? 'active',
      },
      delegatedUnitIds: params.delegatedUnitIds ?? [],
    }),
    findRecoveryTarget: async () => ({
      id: IDS.users.liderA1,
      email: 'lider-a1@example.test',
      status: 'active' as const,
      stake_id: IDS.stakes.a,
    }),
    generateRecoveryLink: async () => 'https://example.test/auth/recovery?one-time=synth-0310',
    writeAuditLog: async () => {},
  };
}

describe('03.10 — Matriz controlada de autorização, RLS e isolamento (7 perfis + APIs)', () => {
  let db: PGlite;
  let isolatedDir = '';
  const prevDataDir = process.env.CONFERENCE_FORMS_DATA_DIR;

  before(async () => {
    resetRateLimitsForTests();
    isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0310-'));
    process.env.CONFERENCE_FORMS_DATA_DIR = isolatedDir;

    db = new PGlite();
    await db.exec(SUPABASE_SHIM_SQL);
    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    }
    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));
  });

  after(async () => {
    await db.close();
    if (prevDataDir === undefined) {
      delete process.env.CONFERENCE_FORMS_DATA_DIR;
    } else {
      process.env.CONFERENCE_FORMS_DATA_DIR = prevDataDir;
    }
    if (isolatedDir) {
      fs.rmSync(isolatedDir, { recursive: true, force: true });
    }
  });

  it('0. catálogo: 100% FORCE RLS nas 45 tabelas, zero SECURITY DEFINER em public e views security_invoker=true', async () => {
    const tablesRes = await db.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
        order by c.relname`
    );
    assert.ok(tablesRes.rows.length >= 45, `Esperado >= 45 tabelas, encontrado ${tablesRes.rows.length}`);
    for (const row of tablesRes.rows) {
      assert.equal(row.relrowsecurity, true, `RLS desativado em public.${row.relname}`);
      assert.equal(row.relforcerowsecurity, true, `FORCE RLS desativado em public.${row.relname}`);
    }

    const secDefRes = await db.query<{ proname: string }>(
      `select p.proname
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef = true`
    );
    assert.equal(secDefRes.rows.length, 0, 'Não deve haver SECURITY DEFINER em public');

    const viewsRes = await db.query<{ relname: string; reloptions: string[] | null }>(
      `select c.relname, c.reloptions
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'v'`
    );
    for (const v of viewsRes.rows) {
      assert.ok(
        (v.reloptions || []).some((opt) => opt.toLowerCase() === 'security_invoker=true'),
        `View ${v.relname} deve usar security_invoker=true`
      );
    }
  });

  it('1. perfil anon (deslogado): 0 acesso em 11 tabelas sensíveis, 0 grants RPC e 401 nas APIs privadas', async () => {
    const protectedTables = [
      'members',
      'attendance_sessions',
      'attendance_records',
      'sacramental_minutes',
      'user_profiles',
      'audit_logs',
      'push_subscriptions',
      'conference_confirmation_forms',
      'conference_confirmation_responses',
      'idempotency_keys',
      'rate_limit_buckets',
    ];
    for (const tbl of protectedTables) {
      const count = await queryCountOrDenied(db, 'anon', null, `select count(*)::int as n from public.${tbl}`);
      assert.equal(count, 0, `anon não deve ler public.${tbl}`);
    }

    const anonRpcRes = await db.query<{ proname: string }>(
      `select p.proname
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
          and p.proname in (
            'save_attendance_session_atomic',
            'create_member_with_history',
            'save_sacramental_minute_atomic',
            'execute_unit_reorganization_atomic',
            'consume_rate_limit_bucket'
          )
          and has_function_privilege('anon', p.oid, 'EXECUTE')`
    );
    assert.equal(anonRpcRes.rows.length, 0, 'anon não deve ter EXECUTE em RPCs');

    const meRes = await handleAuthMe(new NextRequest('https://preview.example.test/api/auth/me'), {
      useSupabase: true,
      getSupabaseSession: async () => null,
    });
    assert.equal(meRes.status, 401);

    const formsRes = await getConferenceForms(
      new NextRequest('https://preview.example.test/api/conference-forms?conferenceId=conf-0310')
    );
    assert.equal(formsRes.status, 401);

    const pushPostRes = await postPushSub(
      new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.101' },
        body: JSON.stringify({}),
      })
    );
    assert.equal(pushPostRes.status, 401);

    const pushDelRes = await deletePushSub(
      new NextRequest('https://preview.example.test/api/notifications/push/subscribe?endpoint=https://fcm.googleapis.com/x', {
        method: 'DELETE',
        headers: { 'x-forwarded-for': '203.0.113.102' },
      })
    );
    assert.equal(pushDelRes.status, 401);

    const genLinkRes = await handleGenerateRecoveryLink(
      new NextRequest('https://preview.example.test/api/auth/recovery/generate-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.103' },
        body: JSON.stringify({ targetUserId: IDS.users.liderA1 }),
      }),
      { useSupabase: true, getSupabaseSession: async () => null }
    );
    assert.equal(genLinkRes.status, 401);
  });

  it('2. perfil inativoA1: bloqueado no RLS do Postgres e 403 no login/resolução de sessão', async () => {
    const membersCount = await queryCountOrDenied(db, 'authenticated', IDS.users.inativoA1, 'select count(*)::int as n from public.members');
    const sessionsCount = await queryCountOrDenied(db, 'authenticated', IDS.users.inativoA1, 'select count(*)::int as n from public.attendance_sessions');
    assert.equal(membersCount, 0);
    assert.equal(sessionsCount, 0);

    const resolved = await resolveServerSession(
      new NextRequest('https://preview.example.test/api/auth/me'),
      makeSupabaseSessionDeps({
        userId: IDS.users.inativoA1,
        role: 'unidade',
        stakeId: IDS.stakes.a,
        unitId: IDS.units.a1,
        accessMode: 'restrito',
        unitAccessScope: 'full',
        unitFullAccess: true,
        status: 'inactive',
      })
    );
    assert.equal(resolved.ok, false);
    if (!resolved.ok) assert.equal(resolved.status, 403);

    const loginRes = await handleAuthLogin(
      new NextRequest('https://preview.example.test/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.104' },
        body: JSON.stringify({
          userId: IDS.users.inativoA1,
          username: 'inativo_a1',
          role: 'unidade',
          status: 'inactive',
        }),
      }),
      { useSupabase: false }
    );
    assert.equal(loginRes.status, 403);
  });

  it('3. perfis missaoA1, liderA1 e sumoA1: isolamento estrito por unidade e 403 em ações de Estaca', async () => {
    for (const [label, userId, role, accessMode, scope, full] of [
      ['missaoA1', IDS.users.missaoA1, 'unidade', 'restrito', 'missionary_coordination', false],
      ['liderA1', IDS.users.liderA1, 'unidade', 'restrito', 'full', true],
      ['sumoA1', IDS.users.sumoA1, 'estaca', 'restrito', null, false],
    ] as const) {
      const unitA1Members = await queryCountOrDenied(
        db,
        'authenticated',
        userId,
        `select count(*)::int as n from public.members where unit_id = '${IDS.units.a1}'`
      );
      const unitA2Members = await queryCountOrDenied(
        db,
        'authenticated',
        userId,
        `select count(*)::int as n from public.members where unit_id = '${IDS.units.a2}'`
      );
      const stakeBMembers = await queryCountOrDenied(
        db,
        'authenticated',
        userId,
        `select count(*)::int as n from public.members where stake_id = '${IDS.stakes.b}'`
      );
      assert.ok(unitA1Members >= 1, `${label} deve enxergar sua unidade delegada (unitA1)`);
      assert.equal(unitA2Members, 0, `${label} não deve enxergar unitA2`);
      assert.equal(stakeBMembers, 0, `${label} não deve enxergar stakeB`);

      const genLinkRes = await handleGenerateRecoveryLink(
        new NextRequest('https://preview.example.test/api/auth/recovery/generate-link', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.105' },
          body: JSON.stringify({ targetUserId: IDS.users.liderA1 }),
        }),
        makeSupabaseSessionDeps({
          userId,
          role,
          stakeId: IDS.stakes.a,
          unitId: role === 'unidade' ? IDS.units.a1 : null,
          accessMode,
          unitAccessScope: scope,
          unitFullAccess: full,
          delegatedUnitIds: label === 'sumoA1' ? [IDS.units.a1] : [],
          aal: 'aal2',
        })
      );
      assert.equal(genLinkRes.status, 403, `${label} não pode gerar link de recuperação`);
    }

    // missaoA1 tentando push em escopo 'estaca' e em unitA2 -> 403
    const missaoCookie = createLocalSessionToken({
      userId: IDS.users.missaoA1,
      username: 'missao_a1',
      role: 'unidade',
      stakeId: IDS.stakes.a,
      unitId: IDS.units.a1,
      unitAccessScope: 'missionary_coordination',
    });
    const baseSub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/0310-missao-synth',
      keys: { p256dh: 'synth_p256dh', auth: 'synth_auth' },
    };
    const estacaScope = await postPushSub(
      new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `${LOCAL_SESSION_COOKIE_NAME}=${missaoCookie}`,
          'x-forwarded-for': '203.0.113.106',
        },
        body: JSON.stringify({ subscription: baseSub, scope: 'estaca' }),
      })
    );
    assert.equal(estacaScope.status, 403);

    const otherUnit = await postPushSub(
      new NextRequest('https://preview.example.test/api/notifications/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `${LOCAL_SESSION_COOKIE_NAME}=${missaoCookie}`,
          'x-forwarded-for': '203.0.113.107',
        },
        body: JSON.stringify({ subscription: baseSub, scope: 'unidade', unitId: IDS.units.a2 }),
      })
    );
    assert.equal(otherUnit.status, 403);
  });

  it('4. perfis presA (aal1 vs aal2) e presB: isolamento cross-stake total e gate MFA TOTP', async () => {
    const presAStakeA = await queryCountOrDenied(
      db,
      'authenticated',
      IDS.users.presA,
      `select count(*)::int as n from public.members where stake_id = '${IDS.stakes.a}'`
    );
    const presAStakeB = await queryCountOrDenied(
      db,
      'authenticated',
      IDS.users.presA,
      `select count(*)::int as n from public.members where stake_id = '${IDS.stakes.b}'`
    );
    assert.ok(presAStakeA >= 3, 'presA deve ver todas as unidades da Estaca A');
    assert.equal(presAStakeB, 0, 'presA não deve ver Estaca B');

    const presBStakeA = await queryCountOrDenied(
      db,
      'authenticated',
      IDS.users.presB,
      `select count(*)::int as n from public.members where stake_id = '${IDS.stakes.a}'`
    );
    const presBStakeB = await queryCountOrDenied(
      db,
      'authenticated',
      IDS.users.presB,
      `select count(*)::int as n from public.members where stake_id = '${IDS.stakes.b}'`
    );
    assert.equal(presBStakeA, 0, 'presB não deve ver Estaca A');
    assert.ok(presBStakeB >= 1, 'presB deve ver Estaca B');

    const aal1Res = await handleGenerateRecoveryLink(
      new NextRequest('https://preview.example.test/api/auth/recovery/generate-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.108' },
        body: JSON.stringify({ targetUserId: IDS.users.liderA1 }),
      }),
      makeSupabaseSessionDeps({
        userId: IDS.users.presA,
        role: 'estaca',
        stakeId: IDS.stakes.a,
        unitId: null,
        accessMode: 'geral',
        unitAccessScope: null,
        unitFullAccess: false,
        aal: 'aal1',
      })
    );
    assert.equal(aal1Res.status, 403);
    assert.equal(((await aal1Res.json()) as { code?: string }).code, 'MFA_REQUIRED');

    const aal2Res = await handleGenerateRecoveryLink(
      new NextRequest('https://preview.example.test/api/auth/recovery/generate-link', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.109' },
        body: JSON.stringify({ targetUserId: IDS.users.liderA1 }),
      }),
      makeSupabaseSessionDeps({
        userId: IDS.users.presA,
        role: 'estaca',
        stakeId: IDS.stakes.a,
        unitId: null,
        accessMode: 'geral',
        unitAccessScope: null,
        unitFullAccess: false,
        aal: 'aal2',
      })
    );
    assert.equal(aal2Res.status, 200);

    const synthFormToken = ['tok', '0310', 'stake', 'a', 'synth'].join('-');
    // presB tentando deletar formulário da Estaca A -> 403
    const formA: ConferenceConfirmationForm = {
      id: 'cform-0310-stake-a',
      token: synthFormToken,
      stakeId: IDS.stakes.a,
      stakeName: 'Estaca A',
      conferenceId: 'conf-0310-a',
      conferenceTitle: 'Conferencia A',
      title: 'Form A',
      status: 'open',
      sessionIds: [],
      sessionsSnapshot: [],
      fields: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    try {
      await upsertServerForm(formA, IDS.stakes.a);
      const presBAdminCookie = createAdminSessionToken({
        userId: IDS.users.presB,
        role: 'estaca',
        stakeId: IDS.stakes.b,
        canManage: true,
      });
      const delRes = await deleteConferenceForm(
        new NextRequest(`https://preview.example.test/api/conference-forms?formId=${formA.id}`, {
          method: 'DELETE',
          headers: { cookie: `${ADMIN_COOKIE_NAME}=${presBAdminCookie}`, 'x-forwarded-for': '203.0.113.110' },
        })
      );
      assert.equal(delRes.status, 403);
    } finally {
      await deleteServerForm(formA.id, IDS.stakes.a);
    }
  });
});
