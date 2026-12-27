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
  addServerResponsesBatch,
  listServerFormsAndResponsesByConference,
  upsertServerForm,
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
});
