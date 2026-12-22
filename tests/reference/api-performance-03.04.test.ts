import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ATTENDANCE_RECORD_COLUMNS,
  ATTENDANCE_SESSION_COLUMNS,
  MEMBER_COLUMNS,
  SACRAMENTAL_MINUTE_COLUMNS,
  UNIT_COLUMNS,
  createSupabaseRepositories,
} from '@/lib/repositories/supabase-repository';
import { loadSupabaseSessionWithClient } from '@/lib/server/auth-guard';
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
} from '@/lib/server/conference-forms-security';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import {
  addServerResponsesBatch,
  upsertServerForm,
} from '@/lib/server/conference-forms-store';
import { GET as getConferenceForms } from '@/app/api/conference-forms/route';

interface RecordedCall {
  table: string;
  selectCols: string;
  ops: Array<{ method: string; args: unknown[] }>;
}

function createMockSupabaseClient(
  rowsByTable: Record<string, unknown[]>
): { client: SupabaseClient; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];

  const client = {
    from(table: string) {
      const call: RecordedCall = { table, selectCols: '', ops: [] };
      calls.push(call);
      const builder = {
        select(cols: string) {
          call.selectCols = cols;
          return builder;
        },
        eq(...args: unknown[]) {
          call.ops.push({ method: 'eq', args });
          return builder;
        },
        is(...args: unknown[]) {
          call.ops.push({ method: 'is', args });
          return builder;
        },
        gte(...args: unknown[]) {
          call.ops.push({ method: 'gte', args });
          return builder;
        },
        lte(...args: unknown[]) {
          call.ops.push({ method: 'lte', args });
          return builder;
        },
        in(...args: unknown[]) {
          call.ops.push({ method: 'in', args });
          return builder;
        },
        order(...args: unknown[]) {
          call.ops.push({ method: 'order', args });
          return builder;
        },
        range(...args: unknown[]) {
          call.ops.push({ method: 'range', args });
          return builder;
        },
        maybeSingle() {
          const rows = rowsByTable[table] || [];
          return Promise.resolve({ data: rows[0] ?? null, error: null });
        },
        then(onFulfilled: (val: { data: unknown[]; error: null }) => unknown) {
          return Promise.resolve({ data: rowsByTable[table] || [], error: null }).then(onFulfilled);
        },
      };
      return builder;
    },
    rpc() {
      return Promise.resolve({ data: null, error: null });
    },
  };

  return { client: client as unknown as SupabaseClient, calls };
}

describe('Etapa 03.04 — Performance de API, Projecoes, Anti-N+1, Paralelismo e Paginacao', () => {
  it('1. Repositorio Supabase usa projecoes explicitas (zero select *), paginacao e filtro de data', async () => {
    const { client, calls } = createMockSupabaseClient({
      units: [],
      members: [],
      attendance_sessions: [],
      sacramental_minutes: [],
    });
    const repos = createSupabaseRepositories(client);

    await repos.units.listByStake('stake-a');
    await repos.members.listByUnit('unit-a1', { limit: 50, offset: 20 });
    await repos.attendance.listSessionsByUnit('unit-a1', {
      limit: 30,
      offset: 10,
      fromDate: '2026-01-01',
      toDate: '2026-12-31',
    });
    await repos.sacramentalMinutes.listByUnit('unit-a1', { limit: 15, offset: 0 });

    assert.equal(calls.length, 4);
    for (const c of calls) {
      assert.doesNotMatch(c.selectCols, /\*/, `Nao deve usar SELECT * em ${c.table}`);
    }

    assert.equal(calls[0].selectCols, UNIT_COLUMNS);
    assert.equal(calls[1].selectCols, MEMBER_COLUMNS);
    assert.deepEqual(
      calls[1].ops.find((o) => o.method === 'range')?.args,
      [20, 69]
    );

    assert.equal(calls[2].selectCols, ATTENDANCE_SESSION_COLUMNS);
    assert.deepEqual(calls[2].ops.find((o) => o.method === 'gte')?.args, ['session_date', '2026-01-01']);
    assert.deepEqual(calls[2].ops.find((o) => o.method === 'lte')?.args, ['session_date', '2026-12-31']);
    assert.deepEqual(calls[2].ops.find((o) => o.method === 'range')?.args, [10, 39]);

    assert.equal(calls[3].selectCols, SACRAMENTAL_MINUTE_COLUMNS);
    assert.deepEqual(calls[3].ops.find((o) => o.method === 'range')?.args, [0, 14]);
  });

  it('2. listRecordsBySessionIds elimina N+1 (0 queries para vazio, 1 query deduplicada para multiplas sessoes)', async () => {
    const { client, calls } = createMockSupabaseClient({
      attendance_records: [
        {
          id: 'r1',
          stake_id: 'stake-a',
          unit_id: 'unit-a1',
          session_id: 's1',
          member_id: 'm1',
          legacy_id: null,
          present: true,
          member_name_snapshot: 'Sintetico 1',
          member_gender_snapshot: 'M',
          member_birth_year_snapshot: 1990,
          member_birth_month_snapshot: 5,
          member_adult_organization_snapshot: null,
          attendance_group_snapshot: null,
        },
        {
          id: 'r2',
          stake_id: 'stake-a',
          unit_id: 'unit-a1',
          session_id: 's2',
          member_id: 'm2',
          legacy_id: null,
          present: false,
          member_name_snapshot: 'Sintetico 2',
          member_gender_snapshot: 'F',
          member_birth_year_snapshot: 1995,
          member_birth_month_snapshot: 3,
          member_adult_organization_snapshot: null,
          attendance_group_snapshot: null,
        },
      ],
    });
    const repos = createSupabaseRepositories(client);

    const empty = await repos.attendance.listRecordsBySessionIds([]);
    assert.deepEqual(empty, {});
    assert.equal(calls.length, 0, 'Array vazio nao deve disparar query');

    const grouped = await repos.attendance.listRecordsBySessionIds(['s1', 's2', 's3', 's1', '  ']);
    assert.equal(calls.length, 1, 'Multiplas sessoes devem usar 1 unica query em lote');
    assert.equal(calls[0].selectCols, ATTENDANCE_RECORD_COLUMNS);
    assert.deepEqual(calls[0].ops.find((o) => o.method === 'in')?.args, [
      'session_id',
      ['s1', 's2', 's3'],
    ]);
    assert.equal(grouped.s1.length, 1);
    assert.equal(grouped.s2.length, 1);
    assert.equal(grouped.s3.length, 0);
  });

  it('3. loadSupabaseSessionWithClient paraleliza AAL, perfil e delegacoes mantendo filtro por estaca', async () => {
    const delayMs = 60;
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const fakeClient = {
      auth: {
        async getUser() {
          return { data: { user: { id: 'u-1', email: 'synth@example.test' } }, error: null };
        },
        mfa: {
          async getAuthenticatorAssuranceLevel() {
            await sleep(delayMs);
            return { data: { currentLevel: 'aal2' } };
          },
        },
      },
      from(table: string) {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          async maybeSingle() {
            await sleep(delayMs);
            assert.equal(table, 'user_profiles');
            return {
              data: {
                stake_id: 'stake-a',
                unit_id: null,
                username: 'sumo_synth',
                email: 'synth@example.test',
                role: 'estaca',
                access_mode: 'restrito',
                unit_access_scope: null,
                unit_full_access: true,
                permissions_override: null,
                status: 'active',
              },
              error: null,
            };
          },
          then(onFulfilled: (v: { data: unknown[]; error: null }) => unknown) {
            return sleep(delayMs).then(() =>
              onFulfilled({
                data: [
                  { unit_id: 'unit-a1', stake_id: 'stake-a' },
                  { unit_id: 'unit-b1', stake_id: 'stake-b' },
                ],
                error: null,
              })
            );
          },
        };
      },
    };

    const t0 = performance.now();
    const session = await loadSupabaseSessionWithClient(fakeClient as never);
    const elapsedMs = performance.now() - t0;

    assert.ok(session);
    assert.equal(session.aal, 'aal2');
    assert.deepEqual(session.delegatedUnitIds, ['unit-a1'], 'Deve descartar delegacao de outra estaca');
    assert.ok(
      elapsedMs < delayMs * 2.5,
      `Esperado execucao paralela (< ${delayMs * 2.5}ms), levou ${elapsedMs.toFixed(1)}ms`
    );
  });

  it('4. checkDistributedRateLimit prioriza consumeBucket (1 RTT) e faz fallback seguro', async () => {
    let consumeCalls = 0;
    let getCalls = 0;
    let upsertCalls = 0;

    const fastRes = await checkDistributedRateLimit('rl:fast', 5, 60_000, {
      store: {
        async consumeBucket() {
          consumeCalls += 1;
          return { allowed: true, retryAfterSec: 0 };
        },
        async getBucket() {
          getCalls += 1;
          return null;
        },
        async upsertBucket() {
          upsertCalls += 1;
        },
      },
    });
    assert.equal(fastRes.allowed, true);
    assert.equal(fastRes.source, 'postgres');
    assert.equal(consumeCalls, 1);
    assert.equal(getCalls, 0);
    assert.equal(upsertCalls, 0);

    // Quando consumeBucket falha, cai para getBucket+upsertBucket sem derrubar a API
    const fallbackRes = await checkDistributedRateLimit('rl:fallback', 5, 60_000, {
      store: {
        async consumeBucket() {
          throw new Error('RPC_UNAVAILABLE');
        },
        async getBucket() {
          getCalls += 1;
          return null;
        },
        async upsertBucket() {
          upsertCalls += 1;
        },
      },
    });
    assert.equal(fallbackRes.allowed, true);
    assert.equal(fallbackRes.source, 'postgres');
    assert.equal(getCalls, 1);
    assert.equal(upsertCalls, 1);
  });

  it('5. GET /api/conference-forms suporta paginacao opcional com totalResponses e isolamento por estaca', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-perf-0304-'));
    const prevDir = process.env.CONFERENCE_FORMS_DATA_DIR;
    process.env.CONFERENCE_FORMS_DATA_DIR = tmpDir;

    try {
      await upsertServerForm({
        id: 'form-synth-a',
        token: 'tok-synth-a-0304',
        conferenceId: 'conf-synth-0304',
        conferenceTitle: 'Conferência Sintética 0304',
        stakeId: 'stake-a',
        stakeName: 'Estaca Sintética A',
        title: 'Conferencia Sintetica 0304',
        status: 'open',
        sessionIds: [],
        fields: [],
        sessionsSnapshot: [],
        transmissionUnitNames: ['Ala Sintetica A1'],
        createdAt: '2026-12-20T10:00:00.000Z',
        updatedAt: '2026-12-20T10:00:00.000Z',
      });

      await addServerResponsesBatch([
        ...Array.from({ length: 5 }, (_, idx) => ({
          id: `resp-a-${idx}`,
          formId: 'form-synth-a',
          formToken: 'tok-synth-a-0304',
          conferenceId: 'conf-synth-0304',
          stakeId: 'stake-a',
          memberName: `Pessoa Sintetica ${idx + 1}`,
          unitName: 'Ala Sintetica A1',
          organization: 'Quórum de Élderes',
          selectedSessionIds: [],
          answers: {},
          submittedAt: `2026-12-20T10:0${idx}:00.000Z`,
        })),
        {
          id: 'resp-b-1',
          formId: 'form-synth-b',
          formToken: 'tok-synth-b-0304',
          conferenceId: 'conf-synth-0304',
          stakeId: 'stake-b',
          memberName: 'Pessoa Outra Estaca',
          unitName: 'Ala Sintetica B1',
          organization: 'Sociedade de Socorro',
          selectedSessionIds: [],
          answers: {},
          submittedAt: '2026-12-20T10:09:00.000Z',
        },
      ]);

      const cookie = createAdminSessionToken({
        userId: 'u-stake-a',
        role: 'estaca',
        stakeId: 'stake-a',
        canManage: true,
      });

      const req = new NextRequest(
        'http://localhost:3000/api/conference-forms?conferenceId=conf-synth-0304&limit=2&offset=1',
        {
          headers: { cookie: `${ADMIN_COOKIE_NAME}=${cookie}` },
        }
      );

      const res = await getConferenceForms(req);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        forms: unknown[];
        responses: Array<{ id: string; stakeId?: string }>;
        totalResponses: number;
      };
      assert.equal(body.forms.length, 1);
      assert.equal(body.totalResponses, 5, 'Nao deve contabilizar respostas de outra estaca');
      assert.equal(body.responses.length, 2);
      assert.ok(body.responses.every((r) => r.stakeId === 'stake-a'));
    } finally {
      if (prevDir === undefined) {
        delete process.env.CONFERENCE_FORMS_DATA_DIR;
      } else {
        process.env.CONFERENCE_FORMS_DATA_DIR = prevDir;
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
