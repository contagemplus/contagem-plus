import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import {
  assertSafeDatabaseUrl,
  formatRedactedAggregateReport,
  parseMigrationCliArgs,
} from '@/lib/migration/cli-runner';
import { runTransactionalMigration } from '@/lib/migration/postgres-importer';
import {
  MigrationValidationError,
  type MigrationBundleInput,
  type SqlExecutor,
} from '@/lib/migration/types';
import {
  ConflictError,
  createSupabaseRepositories,
  getRepositories,
  mapMemberRowToDomain,
  mapRecordRowToDomain,
  mapSessionRowToDomain,
  mapUnitRowToDomain,
  type AttendanceRecordRow,
  type AttendanceSessionRow,
  type MemberRow,
  type UnitRow,
} from '@/lib/repositories';

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');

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
  create table if not exists auth.users (id uuid primary key, email text unique);
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  create schema if not exists storage;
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

function wrapPGliteAsExecutor(db: PGlite): SqlExecutor {
  return {
    async query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
      const res = await db.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      return await db.transaction(async (inner) => {
        const wrapped: SqlExecutor = {
          async query<R = Record<string, unknown>>(sql: string, params?: unknown[]) {
            const res = await inner.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
          transaction: async () => {
            throw new Error('Transação aninhada não suportada');
          },
        };
        return await fn(wrapped);
      });
    },
  };
}

function buildSyntheticBundle(): Record<string, unknown> {
  const now = '2026-12-21T12:00:00.000Z';
  const bundle: MigrationBundleInput & Record<string, unknown> = {
    schemaVersion: 2,
    storageVersion: 14,
    exportedAt: now,
    stake: {
      id: 'stake-synth-0205',
      name: 'Estaca Sintetica Ensaio',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
    indicatorSettings: {
      showPercentage: true,
    } as never,
    units: [
      { id: 'unit-s1', name: 'Ala Sintetica Uno', active: true, stakeId: 'stake-synth-0205' },
      { id: 'unit-s2', name: 'Ala Sintetica Dois', active: true, stakeId: 'stake-synth-0205' },
    ],
    groups: [
      {
        id: 'grp-s1',
        name: 'Grupo Ativo S1',
        responsibleUnitId: 'unit-s1',
        dayOfWeek: 'Domingo',
        time: '09:00',
        location: 'Salão Sintético',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'grp-s2',
        name: 'Grupo Inativo S1',
        responsibleUnitId: 'unit-s1',
        dayOfWeek: 'Domingo',
        time: '11:00',
        location: 'Salão Antigo',
        status: 'inactive',
        inactivatedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ],
    unitProfiles: [
      {
        unitId: 'unit-s1',
        unitType: 'ala',
        location: { city: 'Contagem' },
        sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
        otherMeetings: [],
        leadership: [],
        updatedAt: now,
      },
      {
        unitId: 'unit-s2',
        unitType: 'ala',
        location: { city: 'Contagem' },
        sacramentMeeting: { dayOfWeek: 'Domingo', time: '10:00' },
        otherMeetings: [],
        leadership: [],
        updatedAt: now,
      },
    ],
    members: [
      {
        id: 'mem-1',
        unitId: 'unit-s1',
        fullName: 'Pessoa Sintetica 01',
        gender: 'M',
        birthDate: '1990-05-12T00:00:00.000Z',
        address: 'Rua Sintética 100',
        participatesInAttendance: true,
        memberStatus: 'membro',
        unitHistory: [
          { unitId: 'unit-s2', startDate: '2024-01-01', endDate: '2025-12-31', notes: 'Origem' },
          { unitId: 'unit-s1', startDate: '2026-01-01', notes: 'Transferência sintética' },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem-2',
        unitId: 'unit-s1',
        fullName: 'Pessoa Sintetica 02',
        gender: 'F',
        birthDate: '1992-07-01',
        participatesInAttendance: true,
        memberStatus: 'novo_membro',
        covenantProgress: { churchAccount: 'ativa' },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem-3',
        unitId: 'unit-s1',
        assignedGroupId: 'grp-s1',
        fullName: 'Pessoa Sintetica 03',
        gender: 'M',
        participatesInAttendance: true,
        memberStatus: 'membro',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem-4',
        unitId: 'unit-s2',
        fullName: 'Pessoa Sintetica 04',
        gender: 'F',
        participatesInAttendance: true,
        memberStatus: 'membro',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem-5',
        unitId: 'unit-s2',
        fullName: 'Pessoa Sintetica 05',
        gender: 'M',
        participatesInAttendance: true,
        memberStatus: 'amigo_da_igreja',
        isFriendOfChurch: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem-6',
        unitId: 'unit-s2',
        fullName: 'Pessoa Sintetica 06',
        gender: 'F',
        participatesInAttendance: true,
        memberStatus: 'membro',
        createdAt: now,
        updatedAt: now,
      },
    ],
    families: [
      {
        id: 'fam-1',
        unitId: 'unit-s1',
        name: 'Sintetica Uno',
        leaderMemberId: 'mem-1',
        members: [
          { memberId: 'mem-1', role: 'pai' },
          { memberId: 'mem-2', role: 'mae' },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'fam-2',
        unitId: 'unit-s2',
        name: 'Sintetica Dois',
        leaderMemberId: 'mem-4',
        members: [
          { memberId: 'mem-4', role: 'mae' },
          { memberId: 'mem-6', role: 'filho' },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ],
    unitCallings: [
      {
        id: 'cal-1',
        unitId: 'unit-s1',
        organization: 'Bispado',
        title: 'Bispo',
        memberId: 'mem-1',
        memberName: 'Pessoa Sintetica 01',
        dateAssigned: '2026-01-10',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cal-2',
        unitId: 'unit-s1',
        organization: 'Sociedade de Socorro',
        title: 'Presidente',
        memberId: 'mem-2',
        memberName: 'Pessoa Sintetica 02',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cal-3',
        unitId: 'unit-s2',
        organization: 'Primária',
        title: 'Presidente',
        memberId: 'mem-4',
        memberName: 'Pessoa Sintetica 04',
        createdAt: now,
        updatedAt: now,
      },
    ],
    sessions: [
      {
        id: 'sess-1',
        unitId: 'unit-s1',
        sessionDate: '2026-12-13',
        visitorsCount: 2,
        numericCount: 15,
        onlineCount: 3,
        status: 'completed',
        rosterSnapshot: ['mem-1', 'mem-2', 'mem-3'],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sess-2',
        unitId: 'unit-s1',
        groupId: 'grp-s1',
        sessionDate: '2026-12-13',
        visitorsCount: 1,
        status: 'completed',
        rosterSnapshot: ['mem-3'],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sess-3',
        unitId: 'unit-s2',
        sessionDate: '2026-12-13',
        visitorsCount: 3,
        status: 'completed',
        rosterSnapshot: ['mem-4', 'mem-5', 'mem-6'],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'sess-4',
        unitId: 'unit-s2',
        sessionDate: '2026-12-20',
        visitorsCount: 0,
        status: 'no_meeting',
        justificationReason: 'Conferência sintética',
        createdAt: now,
        updatedAt: now,
      },
    ],
    records: [
      { id: 'rec-1', sessionId: 'sess-1', memberId: 'mem-1', present: true, memberNameSnapshot: 'Pessoa Sintetica 01' },
      { id: 'rec-2', sessionId: 'sess-1', memberId: 'mem-2', present: true, memberNameSnapshot: 'Pessoa Sintetica 02' },
      { id: 'rec-3', sessionId: 'sess-1', memberId: 'mem-3', present: false, memberNameSnapshot: 'Pessoa Sintetica 03' },
      { id: 'rec-4', sessionId: 'sess-2', memberId: 'mem-3', present: true, memberNameSnapshot: 'Pessoa Sintetica 03' },
      { id: 'rec-5', sessionId: 'sess-3', memberId: 'mem-4', present: true, memberNameSnapshot: 'Pessoa Sintetica 04' },
      { id: 'rec-6', sessionId: 'sess-3', memberId: 'mem-5', present: false, memberNameSnapshot: 'Pessoa Sintetica 05' },
      { id: 'rec-7', sessionId: 'sess-3', memberId: 'mem-6', present: true, memberNameSnapshot: 'Pessoa Sintetica 06' },
      { id: 'rec-8', sessionId: 'sess-4', memberId: 'mem-4', present: false, memberNameSnapshot: 'Pessoa Sintetica 04' },
      { id: 'rec-9', sessionId: 'sess-4', memberId: 'mem-5', present: false, memberNameSnapshot: 'Pessoa Sintetica 05' },
      { id: 'rec-10', sessionId: 'sess-4', memberId: 'mem-6', present: false, memberNameSnapshot: 'Pessoa Sintetica 06' },
    ],
    sacramentalMinutes: [
      { id: 'min-1', unitId: 'unit-s1', date: '2026-12-13', presiding: 'Bispo Sintetico' } as never,
      { id: 'min-2', unitId: 'unit-s2', date: '2026-12-13', presiding: 'Bispo Dois' } as never,
    ],
    welcomeTemplates: {
      'unit-s1': { items: [] } as never,
      'unit-s2': { items: [] } as never,
    },
    guideOverrides: [
      { guideType: 'sumo', content: { custom: true } },
      { guideType: 'missionary', content: { custom: true } },
    ],
    missionaryMeetings: [
      {
        id: 'mm-1',
        unitId: 'unit-s1',
        date: '2026-12-12',
        month: 12,
        weekNumber: 2,
        format: 'presencial',
        isDraft: false,
      } as never,
    ],
    missionaryActions: [
      { id: 'ma-1', unitId: 'unit-s1', meetingId: 'mm-1', what: 'Visita sintética 1', status: 'pendente' } as never,
      { id: 'ma-2', unitId: 'unit-s1', meetingId: 'mm-1', what: 'Visita sintética 2', status: 'completed' } as never,
    ],
    integritySummary: {
      orphanRecordSessionIds: [],
      orphanRecordMemberIds: [],
      orphanSessionUnitIds: [],
      duplicateSessionScopes: [],
      duplicateMemberIds: [],
      orphanMemberGroupIds: [],
      hasIssues: false,
    },
    // Campos proibidos injetados para validar sanitizacao obrigatoria
    auth_user: { id: 'forged' },
    passwordHash: 'legacy-should-be-stripped',
    userAccounts: [{ id: 'acc-legacy', passwordHash: 'legacy-2' }],
  };
  return bundle;
}

describe('02.05 — Persistência, migração idempotente, rollback e paridade (PostgreSQL real)', () => {
  it('1. carga sintetica completa, descarte de campos proibidos, reconciliacao 100% e origem intacta', async () => {
    const db = await createMigratedDb();
    try {
      const source = buildSyntheticBundle();
      const snapshotBefore = structuredClone(source);

      const result = await runTransactionalMigration(wrapPGliteAsExecutor(db), source);

      assert.equal(result.validation.valid, true);
      assert.ok(result.validation.strippedForbiddenKeys.includes('auth_user'));
      assert.ok(result.validation.strippedForbiddenKeys.includes('passwordHash'));
      assert.ok(result.validation.strippedForbiddenKeys.includes('userAccounts'));
      assert.equal(result.reconciliation.matched, true);
      assert.deepEqual(result.reconciliation.mismatches, []);
      assert.equal(result.reconciliation.sampleChecks.memberNameSnapshotMatched, true);
      assert.equal(result.reconciliation.sampleChecks.birthDateMatched, true);
      assert.equal(result.reconciliation.sampleChecks.unitHistoryMatched, true);
      assert.equal(result.reconciliation.sampleChecks.sacramentalContentMatched, true);
      assert.equal(result.reconciliation.sampleChecks.zeroLegacyPasswordColumns, true);

      // Origem 100% intacta (nao mutada)
      assert.deepEqual(source, snapshotBefore);
    } finally {
      await db.close();
    }
  });

  it('2. importacao repetida (2a e 3a execucoes) e estritamente idempotente (0 duplicatas)', async () => {
    const db = await createMigratedDb();
    try {
      const exec = wrapPGliteAsExecutor(db);
      const source = buildSyntheticBundle();

      const r1 = await runTransactionalMigration(exec, source);
      const r2 = await runTransactionalMigration(exec, source);
      const r3 = await runTransactionalMigration(exec, source);

      assert.equal(r1.stakeUuid, r2.stakeUuid);
      assert.equal(r2.stakeUuid, r3.stakeUuid);
      assert.deepEqual(r1.idMaps, r2.idMaps);
      assert.equal(r2.reconciliation.matched, true);
      assert.equal(r3.reconciliation.matched, true);

      for (const [table, expected] of Object.entries({
        stakes: 1,
        units: 2,
        unit_groups: 2,
        members: 6,
        member_unit_history: 2,
        unit_families: 2,
        unit_family_members: 4,
        unit_callings: 3,
        attendance_sessions: 4,
        attendance_records: 10,
        sacramental_minutes: 2,
        welcome_member_templates: 2,
        stake_guide_overrides: 2,
        missionary_coordination_meetings: 1,
        missionary_coordination_actions: 2,
      })) {
        const res = await db.query<{ c: number }>(`select count(*)::int as c from public.${table};`);
        assert.equal(res.rows[0].c, expected, `Duplicata/divergência em ${table} após 3 execuções`);
      }
    } finally {
      await db.close();
    }
  });

  it('3. rejeita JSON malformado, legacy_id duplicado, sessao duplicada, visitors negativo e FK orfa sem gravar linhas', async () => {
    const db = await createMigratedDb();
    try {
      const exec = wrapPGliteAsExecutor(db);

      await assert.rejects(() => runTransactionalMigration(exec, '{json invalido'), MigrationValidationError);

      const dupMember = buildSyntheticBundle();
      (dupMember.members as Array<Record<string, unknown>>).push({
        ...(dupMember.members as Array<Record<string, unknown>>)[0],
      });
      await assert.rejects(() => runTransactionalMigration(exec, dupMember), MigrationValidationError);

      const dupSession = buildSyntheticBundle();
      (dupSession.sessions as Array<Record<string, unknown>>).push({
        ...(dupSession.sessions as Array<Record<string, unknown>>)[0],
        id: 'sess-dup-date',
      });
      await assert.rejects(() => runTransactionalMigration(exec, dupSession), MigrationValidationError);

      const negVisitors = buildSyntheticBundle();
      ((negVisitors.sessions as Array<Record<string, unknown>>)[0]).visitorsCount = -3;
      await assert.rejects(() => runTransactionalMigration(exec, negVisitors), MigrationValidationError);

      const orphanRecord = buildSyntheticBundle();
      (orphanRecord.records as Array<Record<string, unknown>>).push({
        id: 'rec-orphan',
        sessionId: 'sess-inexistente',
        memberId: 'mem-1',
        present: true,
        memberNameSnapshot: 'Órfão',
      });
      await assert.rejects(() => runTransactionalMigration(exec, orphanRecord), MigrationValidationError);

      const countStakes = await db.query<{ c: number }>(`select count(*)::int as c from public.stakes;`);
      assert.equal(countStakes.rows[0].c, 0, 'Nenhuma linha deve ter sido gravada após rejeição no pré-voo');
    } finally {
      await db.close();
    }
  });

  it('4. falha parcial no meio da carga executa ROLLBACK transacional integral (0 linhas parciais)', async () => {
    const db = await createMigratedDb();
    try {
      await assert.rejects(
        () =>
          runTransactionalMigration(wrapPGliteAsExecutor(db), buildSyntheticBundle(), {
            injectFailureAtStep: 'attendance_records',
          }),
        /Falha simulada controlada/
      );

      for (const table of [
        'stakes',
        'units',
        'unit_groups',
        'members',
        'attendance_sessions',
        'attendance_records',
        'sacramental_minutes',
      ]) {
        const res = await db.query<{ c: number }>(`select count(*)::int as c from public.${table};`);
        assert.equal(res.rows[0].c, 0, `Rollback falhou: ${table} manteve linhas parciais`);
      }
    } finally {
      await db.close();
    }
  });

  it('5. paridade analitica origem x PostgreSQL migrado via mappers (0 divergencia numerica)', async () => {
    const db = await createMigratedDb();
    try {
      const source = buildSyntheticBundle() as unknown as MigrationBundleInput;
      await runTransactionalMigration(wrapPGliteAsExecutor(db), source);

      const unitsRows = (await db.query<UnitRow>(`select * from public.units;`)).rows;
      const memberRows = (await db.query<MemberRow>(`select * from public.members;`)).rows;
      const sessionRows = (await db.query<AttendanceSessionRow>(`select * from public.attendance_sessions;`)).rows;
      const recordRows = (await db.query<AttendanceRecordRow>(`select * from public.attendance_records;`)).rows;

      const unitLegacyById = new Map(unitsRows.map((u) => [u.id, u.legacy_id || u.id]));
      const memberLegacyById = new Map(memberRows.map((m) => [m.id, m.legacy_id || m.id]));
      const sessionLegacyById = new Map(sessionRows.map((s) => [s.id, s.legacy_id || s.id]));

      const migratedUnits = unitsRows.map((u) => mapUnitRowToDomain(u));
      const migratedMembers = memberRows.map((m) => mapMemberRowToDomain(m, { unitLegacyById }));
      const migratedSessions = sessionRows.map((s) =>
        mapSessionRowToDomain(s, { unitLegacyById, memberLegacyById })
      );
      const migratedRecords = recordRows.map((r) =>
        mapRecordRowToDomain(r, { sessionLegacyById, memberLegacyById })
      );

      assert.equal(migratedUnits.length, source.units.length);
      assert.equal(migratedMembers.length, source.members.length);
      assert.equal(migratedSessions.length, source.sessions.length);
      assert.equal(migratedRecords.length, source.records.length);

      const srcPresent = source.records.filter((r) => r.present).length;
      const migPresent = migratedRecords.filter((r) => r.present).length;
      assert.equal(migPresent, srcPresent);

      const srcVisitors = source.sessions.reduce((s, x) => s + x.visitorsCount, 0);
      const migVisitors = migratedSessions.reduce((s, x) => s + x.visitorsCount, 0);
      assert.equal(migVisitors, srcVisitors);

      const srcNoMeeting = source.sessions.filter((s) => s.status === 'no_meeting').length;
      const migNoMeeting = migratedSessions.filter((s) => s.status === 'no_meeting').length;
      assert.equal(migNoMeeting, srcNoMeeting);

      const srcRate = srcPresent / source.records.length;
      const migRate = migPresent / migratedRecords.length;
      assert.equal(migRate, srcRate);
    } finally {
      await db.close();
    }
  });

  it('6. repositorios dual-backend: LocalRepository padrao e traducao OCC 40001 -> ConflictError (409)', async () => {
    const localRepo = getRepositories({ backend: 'local' });
    assert.equal(localRepo.backend, 'local');

    const mockSupabaseClient = {
      rpc: async () => ({
        data: null,
        error: { code: '40001', message: 'Conflito de concorrencia (OCC): esperado 1, atual 2' },
      }),
    };
    const supaRepo = createSupabaseRepositories(mockSupabaseClient as never);
    assert.equal(supaRepo.backend, 'supabase');

    await assert.rejects(
      () =>
        supaRepo.attendance.saveSessionAtomic({
          stakeId: 'stake-a',
          unitId: 'unit-a',
          sessionDate: '2026-12-20',
          expectedVersion: 1,
          records: [],
        }),
      (err: unknown) => err instanceof ConflictError && err.status === 409
    );
  });

  it('7. V4 dry-run sem escrita: reconcilia na transacao e executa ROLLBACK real (0 linhas gravadas)', async () => {
    const db = await createMigratedDb();
    try {
      const source = buildSyntheticBundle();
      const result = await runTransactionalMigration(wrapPGliteAsExecutor(db), source, {
        dryRun: true,
      });

      assert.equal(result.dryRun, true);
      assert.equal(result.reconciliation.matched, true);
      assert.deepEqual(result.reconciliation.mismatches, []);

      for (const table of [
        'stakes',
        'units',
        'members',
        'attendance_sessions',
        'attendance_records',
        'sacramental_minutes',
      ]) {
        const res = await db.query<{ cnt: string }>(`select count(*)::text as cnt from public.${table};`);
        assert.equal(Number(res.rows[0].cnt), 0, `Esperado 0 linhas apos dry-run em ${table}`);
      }
    } finally {
      await db.close();
    }
  });

  it('8. V4 CLI seguro: padrao dry-run, bloqueio de credenciais na CLI e relatorio agregado expurgado', async () => {
    // Padrao seguro: dryRun=true
    const dryOpts = parseMigrationCliArgs(['--input', 'C:/externo/backup.json']);
    assert.equal(dryOpts.dryRun, true);
    assert.equal(dryOpts.inputPath, 'C:/externo/backup.json');

    // --apply exige --confirm-target
    assert.throws(
      () => parseMigrationCliArgs(['--input', 'C:/externo/backup.json', '--apply']),
      /confirm-target/i
    );

    const applyOpts = parseMigrationCliArgs([
      '--input',
      'C:/externo/backup.json',
      '--apply',
      '--confirm-target',
      'proj-staging-synth',
    ]);
    assert.equal(applyOpts.dryRun, false);
    assert.equal(applyOpts.confirmTarget, 'proj-staging-synth');

    // Bloqueio de segredos/URLs na linha de comando
    for (const forbidden of [
      ['--input', 'a.json', '--db-url', 'postgres://u:s@h/db'],
      ['--input', 'a.json', '--password=supersecret'],
      ['--input', 'a.json', '--token', 'tok_123'],
    ]) {
      assert.throws(() => parseMigrationCliArgs(forbidden), /proibido/i);
    }

    // assertSafeDatabaseUrl nao vaza senha em erros
    const fakeSecret = 'S3cr3tP4ss!DoNotLeak';
    assert.throws(
      () =>
        assertSafeDatabaseUrl(
          `postgresql://postgres.otherref:${fakeSecret}@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`,
          'proj-staging-synth'
        ),
      (err: unknown) =>
        err instanceof Error &&
        /divergente/i.test(err.message) &&
        !err.message.includes(fakeSecret)
    );
    assert.throws(
      () => assertSafeDatabaseUrl(`http://user:${fakeSecret}@example.com/db`),
      (err: unknown) => err instanceof Error && !err.message.includes(fakeSecret)
    );

    // Relatorio agregado nao contem nomes, telefones, notas, idMaps ou URL
    const db = await createMigratedDb();
    try {
      const source = buildSyntheticBundle();
      const res = await runTransactionalMigration(wrapPGliteAsExecutor(db), source, {
        dryRun: true,
      });
      const report = formatRedactedAggregateReport(res, {
        targetRef: 'proj-staging-synth',
        executedAt: '2026-12-22T12:00:00.000Z',
      });
      const serialized = JSON.stringify(report);

      assert.equal(report.status, 'ok');
      assert.equal(report.dryRun, true);
      assert.equal(report.targetRef, 'proj-staging-synth');
      assert.equal('idMaps' in report, false);

      const firstMember = (source.members as Array<{ fullName: string; phone?: string; ministrationNotes?: string }>)[0];
      assert.equal(serialized.includes(firstMember.fullName), false);
      if (firstMember.phone) {
        assert.equal(serialized.includes(firstMember.phone), false);
      }
      if (firstMember.ministrationNotes) {
        assert.equal(serialized.includes(firstMember.ministrationNotes), false);
      }
      assert.equal(serialized.includes(fakeSecret), false);
    } finally {
      await db.close();
    }
  });
});
