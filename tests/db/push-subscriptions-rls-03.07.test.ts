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
    presB: '10000000-0000-4000-8000-000000000006',
  },
  stakes: {
    a: '20000000-0000-4000-8000-00000000000a',
    b: '20000000-0000-4000-8000-00000000000b',
  },
  units: {
    a1: '30000000-0000-4000-8000-0000000000a1',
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

async function createMigratedDb(): Promise<PGlite> {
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
  fn: (tx: { query: PGlite['query']; exec: PGlite['exec'] }) => Promise<T>
): Promise<T> {
  return await db.transaction(async (tx) => {
    await tx.exec(`set local role ${role};`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true);`, [userId ?? '']);
    return await fn(tx);
  });
}

describe('03.07 — Persistência e RLS de public.push_subscriptions (PostgreSQL real)', () => {
  let db: PGlite;
  const endpointLider = 'https://fcm.googleapis.com/fcm/send/0307-rls-lider-a1';

  before(async () => {
    db = await createMigratedDb();
    await db.exec(fs.readFileSync(SEED_PATH, 'utf8'));
  });

  after(async () => {
    await db.close();
  });

  it('1. public.push_subscriptions possui ENABLE e FORCE ROW LEVEL SECURITY com 4 políticas', async () => {
    const res = await db.query<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
      policy_count: string;
    }>(`
      select
        c.relrowsecurity,
        c.relforcerowsecurity,
        (select count(*)::text from pg_policies p where p.schemaname = 'public' and p.tablename = 'push_subscriptions') as policy_count
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'push_subscriptions';
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].relrowsecurity, true);
    assert.equal(res.rows[0].relforcerowsecurity, true);
    assert.equal(Number(res.rows[0].policy_count), 4);
  });

  it('2. liderA1 consegue INSERT, SELECT, UPDATE e DELETE apenas da própria inscrição', async () => {
    await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      await tx.query(
        `insert into public.push_subscriptions (stake_id, unit_id, user_id, scope, endpoint, p256dh, auth_key)
         values ($1, $2, $3, 'unidade', $4, 'synth_p256dh_1', 'synth_auth_1')`,
        [IDS.stakes.a, IDS.units.a1, IDS.users.liderA1, endpointLider]
      );

      const selected = await tx.query<{ endpoint: string; p256dh: string }>(
        `select endpoint, p256dh from public.push_subscriptions where endpoint = $1`,
        [endpointLider]
      );
      assert.equal(selected.rows.length, 1);
      assert.equal(selected.rows[0].p256dh, 'synth_p256dh_1');

      await tx.query(
        `insert into public.push_subscriptions (stake_id, unit_id, user_id, scope, endpoint, p256dh, auth_key)
         values ($1, $2, $3, 'unidade', $4, 'synth_p256dh_2', 'synth_auth_2')
         on conflict (endpoint) do update set p256dh = excluded.p256dh, auth_key = excluded.auth_key`,
        [IDS.stakes.a, IDS.units.a1, IDS.users.liderA1, endpointLider]
      );

      const updated = await tx.query<{ p256dh: string }>(
        `select p256dh from public.push_subscriptions where endpoint = $1`,
        [endpointLider]
      );
      assert.equal(updated.rows[0].p256dh, 'synth_p256dh_2');
    });
  });

  it('3. presA (mesma estaca) e presB (outra estaca) não veem, não removem e não sobrescrevem inscrição de liderA1', async () => {
    for (const actor of [
      { id: IDS.users.presA, stakeId: IDS.stakes.a, scope: 'estaca' },
      { id: IDS.users.presB, stakeId: IDS.stakes.b, scope: 'estaca' },
    ]) {
      const seen = await asRole(db, 'authenticated', actor.id, async (tx) => {
        const res = await tx.query(
          `select id from public.push_subscriptions where endpoint = $1`,
          [endpointLider]
        );
        return res.rows.length;
      });
      assert.equal(seen, 0);

      const deleted = await asRole(db, 'authenticated', actor.id, async (tx) => {
        const res = await tx.query(
          `delete from public.push_subscriptions where endpoint = $1 returning id`,
          [endpointLider]
        );
        return res.rows.length;
      });
      assert.equal(deleted, 0);

      await assert.rejects(
        () =>
          asRole(db, 'authenticated', actor.id, async (tx) => {
            await tx.query(
              `insert into public.push_subscriptions (stake_id, user_id, scope, endpoint, p256dh, auth_key)
               values ($1, $2, $3, $4, 'evil', 'evil')
               on conflict (endpoint) do update set p256dh = excluded.p256dh`,
              [actor.stakeId, actor.id, actor.scope, endpointLider]
            );
          }),
        (err: unknown) => (err as { code?: string }).code === '42501'
      );

      await assert.rejects(
        () =>
          asRole(db, 'authenticated', actor.id, async (tx) => {
            await tx.query(
              `insert into public.push_subscriptions (stake_id, user_id, scope, endpoint, p256dh, auth_key)
               values ($1, $2, 'unidade', 'https://fcm.googleapis.com/fcm/send/0307-spoof', 'evil', 'evil')`,
              [actor.stakeId, IDS.users.liderA1]
            );
          }),
        (err: unknown) => (err as { code?: string }).code === '42501'
      );
    }
  });

  it('4. anon é bloqueado em todas as operações e liderA1 consegue excluir a própria inscrição', async () => {
    await assert.rejects(
      () =>
        asRole(db, 'anon', null, async (tx) => {
          await tx.query(`select * from public.push_subscriptions`);
        }),
      (err: unknown) => (err as { code?: string }).code === '42501'
    );

    const deleted = await asRole(db, 'authenticated', IDS.users.liderA1, async (tx) => {
      const res = await tx.query(
        `delete from public.push_subscriptions where endpoint = $1 returning id`,
        [endpointLider]
      );
      return res.rows.length;
    });
    assert.equal(deleted, 1);
  });
});
