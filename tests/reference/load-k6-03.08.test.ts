import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  checkRateLimit,
  getRateLimitBucketCountForTests,
  resetRateLimitsForTests,
} from '@/lib/server/conference-forms-security';
import {
  FORM_SELECT_COLUMNS,
  RESPONSE_SELECT_COLUMNS,
  addServerResponsesBatch,
  deleteServerForm,
  deleteServerResponse,
  getServerFormByToken,
  listServerFormsAndResponsesByConference,
  mapFormToSupabaseRow,
  mapResponseToSupabaseRow,
  mapSupabaseRowToForm,
  mapSupabaseRowToResponse,
  upsertServerForm,
  type ConferenceDbQueryLike,
  type ConferenceSupabaseClientLike,
  type SupabaseFormRow,
  type SupabaseResponseRow,
} from '@/lib/server/conference-forms-store';
import type { ConferenceConfirmationForm, ConferenceConfirmationResponse } from '@/lib/types';

const ROOT = process.cwd();

describe('03.08 — Teste de carga com k6, integridade concorrente e rate limit', () => {
  it('1. tests/load/k6-contagem-plus.js bloqueia alvos não-loopback e exige abortOnFail nos thresholds', () => {
    const k6Path = path.join(ROOT, 'tests', 'load', 'k6-contagem-plus.js');
    assert.ok(fs.existsSync(k6Path), 'Script k6 deve existir');
    const src = fs.readFileSync(k6Path, 'utf8');

    assert.match(src, /LOOPBACK_RE\s*=\s*\/\^http:\\\/\\\/\(127\\\.0\\\.0\\\.1\|localhost\)/);
    assert.match(src, /BLOQUEADO:\s*BASE_URL deve ser loopback local/);
    assert.match(src, /abortOnFail:\s*true/);
    assert.match(src, /confirmed_writes_ok/);
    assert.match(src, /rate_limit_triggered/);
    assert.equal(src.includes('vercel.app'), false, 'k6 nunca deve apontar para Preview/Produção Vercel');
    assert.equal(src.includes('supabase.co'), false, 'k6 nunca deve apontar diretamente para Supabase remoto');
  });

  it('2. conference-forms-store preserva 100% das gravações concorrentes (30 writes + reads simultâneos)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-store-0308-'));
    const prevDir = process.env.CONFERENCE_FORMS_DATA_DIR;
    process.env.CONFERENCE_FORMS_DATA_DIR = tmpDir;

    try {
      const form: ConferenceConfirmationForm = {
        id: 'cform_load_0308',
        token: 'token-load-0308',
        conferenceId: 'conf_load_0308',
        conferenceTitle: 'Conferência Sintética',
        stakeId: 'stake_load_0308',
        stakeName: 'Estaca Sintética',
        title: 'Conferência Sintética Concorrente',
        status: 'open',
        sessionIds: ['csess_load_0308'],
        sessionsSnapshot: [
          {
            id: 'csess_load_0308',
            title: 'Sessão Sintética',
            date: '2099-12-20',
            startTime: '10:00',
          },
        ],
        fields: [
          {
            id: 'fld_name',
            type: 'short_text',
            systemRole: 'full_name',
            label: 'Nome completo',
            required: true,
          },
        ],
        createdAt: '2026-12-27T00:00:00.000Z',
        updatedAt: '2026-12-27T00:00:00.000Z',
      };

      await upsertServerForm(form, form.stakeId);

      const totalWrites = 30;
      const tasks: Array<Promise<unknown>> = [];
      for (let i = 0; i < totalWrites; i++) {
        const resp: ConferenceConfirmationResponse = {
          id: `cresp_load_0308_${i}`,
          formId: form.id,
          formToken: form.token,
          conferenceId: form.conferenceId,
          stakeId: form.stakeId,
          memberName: `Pessoa Sintética ${i}`,
          unitName: 'Ala Sintética',
          selectedSessionIds: ['csess_load_0308'],
          answers: { fld_name: `Pessoa Sintética ${i}` },
          submittedAt: new Date(1_800_000_000_000 + i * 1000).toISOString(),
        };
        tasks.push(addServerResponsesBatch([resp]));
        if (i % 3 === 0) {
          tasks.push(listServerFormsAndResponsesByConference(form.conferenceId));
        }
      }

      await Promise.all(tasks);

      const finalData = await listServerFormsAndResponsesByConference(form.conferenceId);
      assert.equal(finalData.responses.length, totalWrites, 'Nenhuma gravação concorrente pode ser perdida');
      const uniqueIds = new Set(finalData.responses.map((r) => r.id));
      assert.equal(uniqueIds.size, totalWrites, 'Não deve haver duplicação de IDs');

      // Valida persistência real em disco em formato compacto (sem indentação 2 espaços)
      const rawDisk = fs.readFileSync(path.join(tmpDir, 'conference-forms.json'), 'utf8');
      assert.equal(rawDisk.includes('\n  '), false, 'JSON em disco deve ser compacto');
      const parsedDisk = JSON.parse(rawDisk) as { responses: unknown[] };
      assert.equal(parsedDisk.responses.length, totalWrites);
    } finally {
      if (prevDir === undefined) delete process.env.CONFERENCE_FORMS_DATA_DIR;
      else process.env.CONFERENCE_FORMS_DATA_DIR = prevDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('3. checkRateLimit poda buckets expirados respeitando windowMs individual e mantém bloqueio 429', () => {
    resetRateLimitsForTests();
    const baseNow = 1_800_000_000_000;

    // Bucket de janela longa (5 min)
    const longBucket = checkRateLimit('long-window:ip1', 2, 5 * 60_000, baseNow);
    assert.equal(longBucket.allowed, true);

    // 1.050 buckets de janela curta (60s) que vão expirar antes do bucket longo
    for (let i = 0; i < 1050; i++) {
      checkRateLimit(`short:${i}`, 1, 60_000, baseNow);
    }

    // Após 90s: os 1.050 buckets curtos expiram, mas o bucket longo de 5 min deve permanecer íntegro
    const after90s = baseNow + 90_000;
    const triggerPrune = checkRateLimit('short:trigger', 1, 60_000, after90s);
    assert.equal(triggerPrune.allowed, true);

    assert.ok(
      getRateLimitBucketCountForTests() <= 10,
      `Esperado poda dos buckets expirados; restaram ${getRateLimitBucketCountForTests()}`
    );

    const longSecond = checkRateLimit('long-window:ip1', 2, 5 * 60_000, after90s);
    assert.equal(longSecond.allowed, true);
    const longThird = checkRateLimit('long-window:ip1', 2, 5 * 60_000, after90s);
    assert.equal(longThird.allowed, false, 'Janela longa de 5 min não deve ter sido apagada pela poda de 60s');
    assert.ok(longThird.retryAfterSec >= 1);

    resetRateLimitsForTests();
  });

  it('4. conference-forms-store persiste em Supabase com projeções explícitas, round-trip de mappers e bloqueio cross-stake', async () => {
    const stakeA = '20000000-0000-4000-8000-00000000000a';
    const stakeB = '20000000-0000-4000-8000-00000000000b';
    const confA = '91000000-0000-4000-8000-0000000000a1';
    const formUuid = '92000000-0000-4000-8000-0000000000a1';
    const respUuid = '93000000-0000-4000-8000-0000000000a1';

    const form: ConferenceConfirmationForm = {
      id: 'cform_legacy_0308',
      token: 'token-supabase-0308-synthetic',
      conferenceId: confA,
      conferenceTitle: 'Conferência Sintética Supabase',
      stakeId: stakeA,
      stakeName: 'Estaca Sintética A',
      title: 'Confirmação de Presença',
      description: 'Descrição sintética',
      status: 'open',
      sessionIds: ['csess_1'],
      sessionsSnapshot: [{ id: 'csess_1', title: 'Sessão Geral', date: '2099-12-20', startTime: '10:00' }],
      fields: [
        { id: 'fld_name', type: 'short_text', systemRole: 'full_name', label: 'Nome', required: true },
      ],
      unitDirectorySnapshot: [{ unitId: 'u1', unitName: 'Ala 1', members: [] }],
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
    };

    const formRow = mapFormToSupabaseRow(form);
    const fullFormRow: SupabaseFormRow = { ...formRow, id: formUuid };
    const mappedBack = mapSupabaseRowToForm(fullFormRow);
    assert.equal(mappedBack.id, 'cform_legacy_0308');
    assert.equal(mappedBack.token, form.token);
    assert.equal(mappedBack.stakeName, form.stakeName);
    assert.equal(mappedBack.description, form.description);
    assert.equal(mappedBack.fields.length, 1);

    const response: ConferenceConfirmationResponse = {
      id: respUuid,
      formId: formUuid,
      formToken: form.token,
      conferenceId: confA,
      stakeId: stakeA,
      memberName: 'Pessoa Sintética Supabase',
      unitName: 'Ala 1',
      birthDateIso: '1990-05-10',
      selectedSessionIds: ['csess_1'],
      answers: { fld_name: 'Pessoa Sintética Supabase' },
      submittedAt: '2026-12-27T01:00:00.000Z',
    };
    const respRow = mapResponseToSupabaseRow(response, formUuid);
    const fullRespRow: SupabaseResponseRow = { ...respRow, id: respUuid };
    const mappedRespBack = mapSupabaseRowToResponse(fullRespRow, form.token);
    assert.equal(mappedRespBack.memberName, response.memberName);
    assert.equal(mappedRespBack.birthDateIso, '1990-05-10');
    assert.equal(mappedRespBack.formToken, form.token);

    // Fake Supabase client em memória validando projeções explícitas e CRUD
    const formsTable: Array<Record<string, unknown>> = [];
    const responsesTable: Array<Record<string, unknown>> = [];
    const selectColsSeen: string[] = [];

    const makeFakeClient = (): ConferenceSupabaseClientLike => ({
      from(table: string): ConferenceDbQueryLike {
        const rows =
          table === 'conference_confirmation_forms' ? formsTable : responsesTable;
        let op: 'select' | 'upsert' | 'insert' | 'delete' = 'select';
        const filters: Array<[string, string]> = [];
        let pendingPayload: Array<Record<string, unknown>> = [];

        const applyFilters = () =>
          rows.filter((r) => filters.every(([col, val]) => String(r[col] ?? '') === val));

        const exec = (): { data: Record<string, unknown>[]; error: null } => {
          if (op === 'upsert') {
            const out: Record<string, unknown>[] = [];
            for (const item of pendingPayload) {
              const idx = rows.findIndex((r) => r.token === item.token);
              const stored = { id: formUuid, ...item };
              if (idx >= 0) rows[idx] = stored;
              else rows.push(stored);
              out.push(stored);
            }
            return { data: out, error: null };
          }
          if (op === 'insert') {
            for (const item of pendingPayload) {
              rows.push({ id: respUuid, ...item });
            }
            return { data: pendingPayload, error: null };
          }
          if (op === 'delete') {
            const matches = new Set(applyFilters());
            for (let i = rows.length - 1; i >= 0; i--) {
              if (matches.has(rows[i])) rows.splice(i, 1);
            }
            return { data: [], error: null };
          }
          return { data: applyFilters(), error: null };
        };

        type Result = { data?: unknown[] | null; error?: null };
        const q: ConferenceDbQueryLike & PromiseLike<Result> = {
          select(columns) {
            selectColsSeen.push(columns);
            return q;
          },
          upsert(values) {
            op = 'upsert';
            pendingPayload = Array.isArray(values) ? values : [values];
            return q;
          },
          insert(values) {
            op = 'insert';
            pendingPayload = Array.isArray(values) ? values : [values];
            return q;
          },
          delete() {
            op = 'delete';
            return q;
          },
          eq(col, val) {
            filters.push([col, val]);
            return q;
          },
          async maybeSingle() {
            const res = exec();
            return { data: res.data[0] ?? null, error: null };
          },
          async single() {
            const res = exec();
            return { data: res.data[0] ?? null, error: null };
          },
          then<T1 = Result, T2 = never>(
            onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
            onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null
          ) {
            return Promise.resolve(exec()).then(onfulfilled, onrejected);
          },
        };
        return q;
      },
    });

    const sbDeps = { supabaseClient: makeFakeClient() };

    const saved = await upsertServerForm(form, stakeA, sbDeps);
    assert.equal(saved.token, form.token);

    // Bloqueia atualização cross-stake
    await assert.rejects(
      () => upsertServerForm(form, stakeB, sbDeps),
      /FORBIDDEN_STAKE_SCOPE/
    );

    const fetched = await getServerFormByToken(form.token, sbDeps);
    assert.equal(fetched?.id, 'cform_legacy_0308');

    await addServerResponsesBatch([response], sbDeps);
    const listed = await listServerFormsAndResponsesByConference(confA, sbDeps);
    assert.equal(listed.forms.length, 1);
    assert.equal(listed.responses.length, 1);
    assert.equal(listed.responses[0].formToken, form.token);

    // Bloqueia delete cross-stake
    const forbidFormDel = await deleteServerForm('cform_legacy_0308', stakeB, sbDeps);
    assert.equal(forbidFormDel.forbidden, true);
    const forbidRespDel = await deleteServerResponse(respUuid, stakeB, sbDeps);
    assert.equal(forbidRespDel.forbidden, true);

    const okRespDel = await deleteServerResponse(respUuid, stakeA, sbDeps);
    assert.equal(okRespDel.deleted, true);
    const okFormDel = await deleteServerForm('cform_legacy_0308', stakeA, sbDeps);
    assert.equal(okFormDel.deleted, true);

    assert.equal(selectColsSeen.includes('*'), false, 'Nunca deve executar SELECT *');
    assert.ok(selectColsSeen.includes(FORM_SELECT_COLUMNS));
    assert.ok(selectColsSeen.includes(RESPONSE_SELECT_COLUMNS));
  });
});
