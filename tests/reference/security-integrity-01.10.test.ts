import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { db } from '@/lib/storage';
import {
  auditReferentialIntegrity,
  CORRUPTED_ATAS_BACKUP_KEY,
  CORRUPTED_DB_BACKUP_KEY,
  validateDbDataSnapshot,
} from '@/lib/storage/validation';
import {
  SacramentalMinutesService,
  WelcomeMemberTemplatesService,
} from '@/lib/services/sacramental-minutes';
import {
  BACKUP_SCHEMA_VERSION,
  buildStakeUnifiedBackup,
  MAX_BACKUP_IMPORT_BYTES,
  validateUnifiedBackupPayload,
} from '@/lib/services/local-backup';
import {
  detectImageMimeFromBuffer,
  isValidUploadedImageFilename,
} from '@/lib/server/conference-forms-security';
import { validateConferenceFormSubmission } from '@/lib/services/conference-confirmation-forms';
import { sanitizeExcelString } from '@/lib/export/excel/preparers';
import type { SacramentalMeetingRecord } from '@/lib/types';
import {
  createIsolatedBrowserEnv,
  SYNTHETIC_ATAS_KEY,
  SYNTHETIC_DB_KEY,
} from './helpers/isolated-storage';

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('01.10 — Integridade, privacidade e segurança local', () => {
  it('recupera JSON malformado em contagem_plus_data_v3 preservando cópia bruta e emitindo erro', () => {
    const env = createIsolatedBrowserEnv();
    try {
      localStorage.setItem(SYNTHETIC_DB_KEY, '{corrompido');
      db.invalidateCache();
      env.capturedStorageErrors.length = 0;

      const units = db.getUnits();
      assert.equal(Array.isArray(units), true);
      assert.equal(localStorage.getItem(CORRUPTED_DB_BACKUP_KEY), '{corrompido');
      assert.equal(
        env.capturedStorageErrors.some((e) => String(e.message).includes('corrompidos')),
        true,
        'deve emitir evento contagem_storage_error ao detectar JSON corrompido'
      );
      // Não deve sobrescrever a chave original corrompida automaticamente
      assert.equal(localStorage.getItem(SYNTHETIC_DB_KEY), '{corrompido');

      // Testa também raiz array inválida
      localStorage.setItem(SYNTHETIC_DB_KEY, '[]');
      db.invalidateCache();
      db.getUnits();
      assert.equal(localStorage.getItem(CORRUPTED_DB_BACKUP_KEY), '[]');
    } finally {
      env.restore();
    }
  });

  it('restoreRawData rejeita snapshot inválido sem sobrescrever os dados existentes', () => {
    const env = createIsolatedBrowserEnv();
    try {
      const seed = env.seedSyntheticBase();
      const unitsBefore = db.getUnits().length;

      assert.equal(validateDbDataSnapshot(null).valid, false);
      assert.equal(validateDbDataSnapshot({ units: 'invalido' }).valid, false);

      assert.throws(() => {
        db.restoreRawData({ stakes: [], units: [], members: [], sessions: [], records: 'bad' } as never);
      }, /inválidos/i);

      assert.equal(db.getUnits().length, unitsBefore);
      assert.equal(db.getUnit(seed.unit.id)?.id, seed.unit.id);
    } finally {
      env.restore();
    }
  });

  it('auditReferentialIntegrity detecta órfãos e duplicidade de escopo sem mutar os dados', () => {
    const report = auditReferentialIntegrity({
      units: [{ id: 'u1', name: 'Ala 1', active: true }],
      groups: [{ id: 'g1', name: 'Grupo 1', responsibleUnitId: 'u1', status: 'active', dayOfWeek: 'Domingo', time: '09:00', location: 'Capela', createdAt: '', updatedAt: '' }],
      members: [
        { id: 'm1', unitId: 'u1', fullName: 'A', gender: 'M', participatesInAttendance: true, assignedGroupId: 'g_missing', createdAt: '', updatedAt: '' },
        { id: 'm1', unitId: 'u1', fullName: 'A dup', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      ],
      sessions: [
        { id: 's1', unitId: 'u1', sessionDate: '2026-12-06', visitorsCount: 0, status: 'completed', createdAt: '', updatedAt: '' },
        { id: 's2', unitId: 'u1', sessionDate: '2026-12-06', visitorsCount: 0, status: 'completed', createdAt: '', updatedAt: '' },
        { id: 's3', unitId: 'u_missing', sessionDate: '2026-12-13', visitorsCount: 0, status: 'completed', createdAt: '', updatedAt: '' },
      ],
      records: [
        { id: 'r1', sessionId: 's_missing', memberId: 'm_missing', present: true, memberNameSnapshot: 'X' },
      ],
    });

    assert.equal(report.hasIssues, true);
    assert.deepEqual(report.duplicateMemberIds, ['m1']);
    assert.deepEqual(report.orphanMemberGroupIds, ['m1->g_missing']);
    assert.deepEqual(report.orphanSessionUnitIds, ['s3']);
    assert.deepEqual(report.duplicateSessionScopes, ['u1::main::2026-12-06']);
    assert.deepEqual(report.orphanRecordSessionIds, ['s_missing']);
    assert.deepEqual(report.orphanRecordMemberIds, ['m_missing']);
  });

  it('SacramentalMinutesService aplica OCC (_version / expectedUpdatedAt), quarentena JSON inválido e trata quota', () => {
    const env = createIsolatedBrowserEnv();
    try {
      const seed = env.seedSyntheticBase();
      const nowIso = new Date().toISOString();

      const ata: SacramentalMeetingRecord = {
        id: 'ata_occ_1',
        unitId: seed.unit.id,
        date: seed.sundays[0],
        isFastAndTestimony: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      SacramentalMinutesService.save(ata);
      const saved1 = SacramentalMinutesService.getById(seed.unit.id, ata.id);
      assert.equal(saved1?._version, 1);

      // Conflito por expectedVersion
      assert.throws(() => {
        SacramentalMinutesService.save({ ...saved1!, presidedBy: 'aba velha' }, { expectedVersion: 0 });
      }, /CONCURRENCY_CONFLICT/);

      // Conflito por expectedUpdatedAt
      assert.throws(() => {
        SacramentalMinutesService.save(
          { ...saved1!, presidedBy: 'aba velha' },
          { expectedUpdatedAt: '2020-01-01T00:00:00.000Z' }
        );
      }, /CONCURRENCY_CONFLICT/);

      // Atualização válida incrementa _version
      SacramentalMinutesService.save(
        { ...saved1!, presidedBy: 'atualizada' },
        { expectedVersion: 1 }
      );
      const saved2 = SacramentalMinutesService.getById(seed.unit.id, ata.id);
      assert.equal(saved2?._version, 2);

      // Simulação de QuotaExceededError ao gravar
      env.capturedStorageErrors.length = 0;
      env.simulateQuotaExceeded(true);
      assert.throws(() => {
        SacramentalMinutesService.save({ ...saved2!, presidedBy: 'sem espaço' }, { expectedVersion: 2 });
      }, /QuotaExceededError/);
      assert.equal(env.capturedStorageErrors.length > 0, true);
      env.simulateQuotaExceeded(false);

      // JSON corrompido em atas vai para quarentena
      env.capturedStorageErrors.length = 0;
      localStorage.setItem(SYNTHETIC_ATAS_KEY, '{ata-corrompida');
      assert.deepEqual(SacramentalMinutesService.getAll(seed.unit.id), []);
      assert.equal(localStorage.getItem(CORRUPTED_ATAS_BACKUP_KEY), '{ata-corrompida');
      assert.equal(env.capturedStorageErrors.length > 0, true);
    } finally {
      env.restore();
    }
  });

  it('backup unificado inclui atas/templates/records/families, omite credenciais e valida limites', () => {
    const env = createIsolatedBrowserEnv();
    try {
      const seed = env.seedSyntheticBase();
      const nowIso = new Date().toISOString();

      SacramentalMinutesService.save({
        id: 'ata_bkp_1',
        unitId: seed.unit.id,
        date: seed.sundays[0],
        isFastAndTestimony: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      WelcomeMemberTemplatesService.save({
        ...WelcomeMemberTemplatesService.get(seed.unit.id),
        maleTemplate: 'Boas-vindas sintético',
      });

      const backup = buildStakeUnifiedBackup(seed.stake.id);
      assert.equal(backup.schemaVersion, BACKUP_SCHEMA_VERSION);
      assert.equal(backup.sacramentalMinutes.length, 1);
      assert.equal(backup.welcomeTemplates[seed.unit.id]?.maleTemplate, 'Boas-vindas sintético');
      assert.equal(Array.isArray(backup.records), true);
      assert.equal(Array.isArray(backup.families), true);
      assert.equal(Array.isArray(backup.groups), true);

      // Garante ausência de credenciais / contas / tokens no backup operacional
      const raw = JSON.stringify(backup);
      assert.equal(raw.includes('userAccounts'), false);
      assert.equal(raw.includes('passwordHash'), false);
      assert.equal(raw.includes('passwordResetTokens'), false);
      assert.equal(raw.includes('userInvites'), false);

      assert.equal(validateUnifiedBackupPayload(raw).valid, true);
      assert.equal(validateUnifiedBackupPayload('{bad').valid, false);
      assert.equal(
        validateUnifiedBackupPayload('x'.repeat(MAX_BACKUP_IMPORT_BYTES + 10)).valid,
        false
      );
    } finally {
      env.restore();
    }
  });

  it('uploads bloqueiam SVG, ZIP, HTML e path traversal, aceitando apenas magic bytes JPG/PNG/WebP', () => {
    assert.equal(detectImageMimeFromBuffer(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
    assert.equal(detectImageMimeFromBuffer(Buffer.from('PK\x03\x04\x14\x00\x00\x00\x00\x00\x00\x00')), null);
    assert.equal(detectImageMimeFromBuffer(Buffer.from('<!doctype html><html></html>')), null);

    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ');
    assert.equal(detectImageMimeFromBuffer(jpg)?.ext, 'jpg');
    assert.equal(detectImageMimeFromBuffer(png)?.ext, 'png');
    assert.equal(detectImageMimeFromBuffer(webp)?.ext, 'webp');

    assert.equal(isValidUploadedImageFilename('../img_1.png'), false);
    assert.equal(isValidUploadedImageFilename('img_1.svg'), false);
    assert.equal(isValidUploadedImageFilename('img_abc123.webp'), true);
  });

  it('validação pública de conferências aplica limites de tamanho e cardinalidade', () => {
    const form = {
      status: 'open' as const,
      sessionIds: ['s1'],
      fields: [
        { id: 'f_name', type: 'short_text' as const, label: 'Nome', required: true, systemRole: 'full_name' as const },
        { id: 'f_note', type: 'paragraph' as const, label: 'Observação', required: false },
        { id: 'f_multi', type: 'multiple_choice' as const, label: 'Opções', required: false, options: ['A'] },
      ],
    };

    assert.equal(
      validateConferenceFormSubmission(form, ['s1'], { f_name: 'A'.repeat(161) }).valid,
      false
    );
    assert.equal(
      validateConferenceFormSubmission(form, ['s1'], { f_name: 'Ana Sintética', f_note: 'B'.repeat(2001) }).valid,
      false
    );
    assert.equal(
      validateConferenceFormSubmission(form, ['s1'], { f_name: 'Ana Sintética', f_multi: Array(31).fill('A') }).valid,
      false
    );
    assert.equal(
      validateConferenceFormSubmission(form, ['s1'], { f_name: 'Ana Sintética', f_note: 'Observação ok' }).valid,
      true
    );
  });

  it('sanitizeExcelString neutraliza fórmulas de planilha', () => {
    assert.equal(sanitizeExcelString('=CMD|" /C calc"!A0'), "'=CMD|\" /C calc\"!A0");
    assert.equal(sanitizeExcelString('+SUM(A1:A2)'), "'+SUM(A1:A2)");
    assert.equal(sanitizeExcelString('-2+3'), "'-2+3");
    assert.equal(sanitizeExcelString('@SUM(1,2)'), "'@SUM(1,2)");
    assert.equal(sanitizeExcelString('-'), '-');
  });

  it('varredura estática não encontra segredos hardcoded nem sinks XSS perigosos', () => {
    const files = [
      ...collectSourceFiles(path.resolve('app')),
      ...collectSourceFiles(path.resolve('components')),
      ...collectSourceFiles(path.resolve('lib')),
    ];

    const dangerousSinkHits: string[] = [];
    const secretHits: string[] = [];
    const secretPatterns = [
      /AKIA[0-9A-Z]{16}/,
      /ghp_[A-Za-z0-9]{36}/,
      /sk-[A-Za-z0-9]{20,}/,
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/,
    ];

    for (const file of files) {
      const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split(/\r?\n/);

      lines.forEach((line, idx) => {
        if (/\b(innerHTML|outerHTML|document\.write|new Function)\b|\beval\(|javascript:/.test(line)) {
          dangerousSinkHits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 80)}`);
        }
        if (line.includes('dangerouslySetInnerHTML') && rel !== 'app/layout.tsx') {
          dangerousSinkHits.push(`${rel}:${idx + 1}: dangerouslySetInnerHTML inesperado`);
        }
        for (const pat of secretPatterns) {
          if (pat.test(line)) {
            secretHits.push(`${rel}:${idx + 1}: possível segredo [REDIGIDO]`);
          }
        }
      });
    }

    assert.deepEqual(dangerousSinkHits, [], `Sinks perigosos encontrados:\n${dangerousSinkHits.join('\n')}`);
    assert.deepEqual(secretHits, [], `Possíveis segredos encontrados:\n${secretHits.join('\n')}`);
  });
});
