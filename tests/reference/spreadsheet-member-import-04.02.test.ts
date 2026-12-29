import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import {
  buildMembersSpreadsheetTemplateBuffer,
  generateMembersSpreadsheetTemplate,
  normalizeSpreadsheetGender,
  normalizeSpreadsheetMemberName,
  normalizeSpreadsheetPhone,
  parseMembersSpreadsheetFile,
  parseSpreadsheetBirthDate,
  resolveImportedAdultClassification,
} from '@/lib/migration/spreadsheet-members';
import {
  handleSpreadsheetImportPost,
  handleSpreadsheetTemplateDownload,
} from '@/lib/server/members-spreadsheet-import';
import { parseSpreadsheetCliArgs } from '../../scripts/import-members-spreadsheet';

describe('04.02 — Importador offline de planilhas de membros (.xlsx / .csv)', () => {
  it('1. normaliza nomes invertidos (Sobrenome, Nome), preposições e apóstrofos', () => {
    assert.deepEqual(normalizeSpreadsheetMemberName('SILVA, MARIA CLARA DA'), {
      ok: true,
      fullName: 'Maria Clara da Silva',
    });
    assert.deepEqual(normalizeSpreadsheetMemberName("D'Ávila, Pedro Henrique"), {
      ok: true,
      fullName: "Pedro Henrique D'Ávila",
    });
    assert.deepEqual(normalizeSpreadsheetMemberName('  João   Souza  '), {
      ok: true,
      fullName: 'João Souza',
    });
    assert.equal(normalizeSpreadsheetMemberName('   ').ok, false);
    assert.equal(normalizeSpreadsheetMemberName('A').ok, false);
  });

  it('2. normaliza sexo M/F e variações sem diferenciar acento ou caixa', () => {
    assert.deepEqual(normalizeSpreadsheetGender('m'), { ok: true, gender: 'M' });
    assert.deepEqual(normalizeSpreadsheetGender('Feminino'), { ok: true, gender: 'F' });
    assert.deepEqual(normalizeSpreadsheetGender('MASC'), { ok: true, gender: 'M' });
    assert.equal(normalizeSpreadsheetGender('').ok, false);
    assert.equal(normalizeSpreadsheetGender('Outro').ok, false);
  });

  it('3. interpreta datas de nascimento completas, sem ano e rejeita datas inexistentes', () => {
    assert.deepEqual(parseSpreadsheetBirthDate('18/01/2013', 2026), {
      ok: true,
      birthDate: '2013-01-18',
      birthDay: 18,
      birthMonth: 1,
      birthYear: 2013,
    });
    assert.deepEqual(parseSpreadsheetBirthDate('15/03', 2026), {
      ok: true,
      birthDate: null,
      birthDay: 15,
      birthMonth: 3,
      birthYear: null,
    });
    assert.deepEqual(parseSpreadsheetBirthDate('18 jan', 2026), {
      ok: true,
      birthDate: null,
      birthDay: 18,
      birthMonth: 1,
      birthYear: null,
    });
    assert.deepEqual(parseSpreadsheetBirthDate('29/02', 2026), {
      ok: true,
      birthDate: null,
      birthDay: 29,
      birthMonth: 2,
      birthYear: null,
    });
    assert.deepEqual(parseSpreadsheetBirthDate('2015-07-04', 2026), {
      ok: true,
      birthDate: '2015-07-04',
      birthDay: 4,
      birthMonth: 7,
      birthYear: 2015,
    });
    assert.deepEqual(parseSpreadsheetBirthDate(new Date(Date.UTC(1900, 4, 22)), 2026), {
      ok: true,
      birthDate: null,
      birthDay: 22,
      birthMonth: 5,
      birthYear: null,
    });
    assert.deepEqual(parseSpreadsheetBirthDate('', 2026), {
      ok: true,
      birthDate: null,
      birthDay: null,
      birthMonth: null,
      birthYear: null,
    });
    assert.equal(parseSpreadsheetBirthDate('31/02/2013', 2026).ok, false);
    assert.equal(parseSpreadsheetBirthDate('31/04', 2026).ok, false);
    assert.equal(parseSpreadsheetBirthDate('32/01', 2026).ok, false);
    assert.equal(parseSpreadsheetBirthDate('10/10/2099', 2026).ok, false);
  });

  it('4. classifica membros sem ano como adulto (M -> Élderes, F -> Sociedade de Socorro)', () => {
    assert.deepEqual(resolveImportedAdultClassification('M', null, true), {
      attendanceGroup: 'Quórum de élderes',
      adultOrganizationManual: 'elders_quorum',
      ageRange: 'Adulto',
    });
    assert.deepEqual(resolveImportedAdultClassification('F', null, true), {
      attendanceGroup: 'Sociedade de Socorro',
      adultOrganizationManual: 'relief_society',
      ageRange: 'Adulto',
    });
    assert.deepEqual(resolveImportedAdultClassification('F', 2013, true), {
      attendanceGroup: null,
      adultOrganizationManual: null,
      ageRange: null,
    });
    assert.deepEqual(resolveImportedAdultClassification('M', null, false), {
      attendanceGroup: null,
      adultOrganizationManual: null,
      ageRange: null,
    });
  });

  it('5. higieniza e padroniza telefones brasileiros e descarta números inválidos/suspeitos', () => {
    assert.deepEqual(normalizeSpreadsheetPhone('8800-0001', '31'), {
      status: 'normalized_added_ddd_and_9',
      phone: '(31) 98800-0001',
      reason: null,
    });
    assert.deepEqual(normalizeSpreadsheetPhone('3000-0002', '31'), {
      status: 'normalized_added_ddd_landline',
      phone: '(31) 3000-0002',
      reason: null,
    });
    assert.deepEqual(normalizeSpreadsheetPhone('98800-0003', '31'), {
      status: 'normalized_added_ddd_mobile',
      phone: '(31) 98800-0003',
      reason: null,
    });
    assert.deepEqual(normalizeSpreadsheetPhone('(19) 98000-0004', '31'), {
      status: 'valid_other_ddd_mobile',
      phone: '(19) 98000-0004',
      reason: null,
    });
    assert.deepEqual(normalizeSpreadsheetPhone('(31) 3000-0005', '31'), {
      status: 'valid_landline',
      phone: '(31) 3000-0005',
      reason: null,
    });
    assert.deepEqual(normalizeSpreadsheetPhone('+55 (31) 8800-0006', '31'), {
      status: 'normalized_added_9',
      phone: '(31) 98800-0006',
      reason: null,
    });
    assert.equal(normalizeSpreadsheetPhone('9999999999999999', '31').status, 'discarded_invalid');
    assert.equal(normalizeSpreadsheetPhone('1234567890123456', '31').status, 'discarded_invalid');
    assert.equal(normalizeSpreadsheetPhone('4180001111', '31').status, 'discarded_suspect_other_ddd_10_digit');
    assert.equal(normalizeSpreadsheetPhone('0000000000', '31').status, 'discarded_invalid');
    assert.equal(normalizeSpreadsheetPhone('(31) 99999-9999', '31').status, 'discarded_invalid');
    assert.equal(normalizeSpreadsheetPhone('12345', '31').status, 'discarded_invalid');
  });

  it('6. lê .xlsx e .csv (;), deduplica registros e mantém relatório livre de PII', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-sheet-0402-'));
    try {
      const xlsxPath = path.join(tmpDir, 'ala-teste.xlsx');
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Batizados');
      ws.addRow(['Relatório Sintético da Ala Teste']);
      ws.addRow([]);
      ws.addRow(['Nome completo', 'Sexo', 'Data de nascimento', 'Telefone']);
      ws.addRow(['Silva, Maria Exemplo', 'F', '15/03', '8800-0001']);
      ws.addRow(['Santos, Pedro Exemplo', 'M', '18/01/2013', '(31) 3000-0002']);
      ws.addRow(['Silva, Maria Exemplo', 'F', '15/03', '8800-0001']); // duplicata
      ws.addRow(['Oliveira, Ana Exemplo', 'F', '', '1234567890123456']); // lixo descartado
      await wb.xlsx.writeFile(xlsxPath);

      const parsedXlsx = await parseMembersSpreadsheetFile(xlsxPath, {
        unitName: 'Ala Teste Sintética',
        defaultDdd: '31',
        referenceYear: 2026,
      });

      assert.equal(parsedXlsx.summary.validMembers, 3);
      assert.equal(parsedXlsx.summary.duplicatesInFile, 1);
      assert.equal(parsedXlsx.summary.withFullBirthDate, 1);
      assert.equal(parsedXlsx.summary.withYearlessBirthDate, 1);
      assert.equal(parsedXlsx.summary.withoutBirthDate, 1);
      assert.equal(parsedXlsx.summary.classifiedAsAdultFallback, 2);
      assert.equal(parsedXlsx.summary.phones.discarded_invalid, 1);
      assert.equal(parsedXlsx.members[0].fullName, 'Maria Exemplo Silva');
      assert.equal(parsedXlsx.members[0].phone, '(31) 98800-0001');
      assert.equal(parsedXlsx.members[2].phone, null);

      // issues não devem vazar nome ou telefone
      const issuesJson = JSON.stringify(parsedXlsx.issues);
      assert.equal(issuesJson.includes('Maria'), false);
      assert.equal(issuesJson.includes('1234567890123456'), false);

      const csvPath = path.join(tmpDir, 'ala-teste.csv');
      const csvContent = [
        '\uFEFFNome completo;Sexo;Data de nascimento;Telefone',
        '"Costa, Lucas Exemplo";M;20/05/2014;(19) 98000-0007',
        '"Lima, Carla Exemplo";F;10/08;98800-0008',
      ].join('\r\n');
      fs.writeFileSync(csvPath, csvContent, 'utf8');

      const parsedCsv = await parseMembersSpreadsheetFile(csvPath, {
        unitName: 'Ala CSV Sintética',
        defaultDdd: '31',
        referenceYear: 2026,
      });
      assert.equal(parsedCsv.summary.validMembers, 2);
      assert.equal(parsedCsv.members[0].fullName, 'Lucas Exemplo Costa');
      assert.equal(parsedCsv.members[0].phone, '(19) 98000-0007');
      assert.equal(parsedCsv.members[1].phone, '(31) 98800-0008');

      // Template generator
      const templatePath = path.join(tmpDir, 'modelo.xlsx');
      await generateMembersSpreadsheetTemplate(templatePath);
      assert.equal(fs.existsSync(templatePath), true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('7. CLI bloqueia flags com credenciais e valida parâmetros obrigatórios', () => {
    for (const flag of ['--db-url', '--database-url', '--password', '--token', '--secret']) {
      assert.throws(
        () => parseSpreadsheetCliArgs(['--input', 'x.xlsx', '--unit', 'Ala A', flag, 'fake']),
        /Argumento proibido/
      );
    }
    assert.throws(
      () => parseSpreadsheetCliArgs(['--input', 'x.xlsx', '--unit', 'Ala A', '--dry-run', '--apply']),
      /apenas um modo/
    );
    assert.throws(
      () => parseSpreadsheetCliArgs(['--input', 'x.xlsx']),
      /--unit/
    );
  });

  it('8. API de importação aplica auth (401/403), CSRF (403), limite (413), valida magic bytes e audita sem PII', async () => {
    const STAKE_ID = '20000000-0000-4000-8000-00000000000a';
    const UNIT_ID = '30000000-0000-4000-8000-0000000000a1';
    const SYS_ADMIN_ID = '10000000-0000-4000-8000-000000000099';

    const makeSessionDeps = (
      role: 'estaca' | 'unidade',
      accessMode: 'geral' | 'restrito'
    ) => ({
      useSupabase: true,
      rateLimitChecker: async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const }),
      getSupabaseSession: async () => ({
        userId: SYS_ADMIN_ID,
        email: 'admin-sys@example.test',
        aal: 'aal1' as const,
        profile: {
          stake_id: STAKE_ID,
          unit_id: role === 'unidade' ? UNIT_ID : null,
          username: 'tester',
          email: 'admin-sys@example.test',
          role,
          access_mode: accessMode,
          unit_access_scope: role === 'unidade' ? ('full' as const) : null,
          unit_full_access: true,
          permissions_override: null,
          status: 'active' as const,
        },
        delegatedUnitIds: [],
      }),
    });

    const csvBuf = Buffer.from(
      'Nome completo;Sexo;Data de nascimento;Telefone\n"Silva, Maria Teste";F;15/03;8800-0001\n',
      'utf8'
    );

    const makeUploadReq = (
      fileBytes: Buffer,
      fileName: string,
      mode: 'preview' | 'apply',
      origin = 'http://127.0.0.1:3000'
    ) => {
      const fd = new FormData();
      fd.append('file', new File([new Uint8Array(fileBytes)], fileName));
      fd.append('mode', mode);
      fd.append('unitName', 'Ala Teste API');
      fd.append('createUnit', 'true');
      return new NextRequest('http://127.0.0.1:3000/api/members/import-spreadsheet', {
        method: 'POST',
        headers: { origin, host: '127.0.0.1:3000' },
        body: fd,
      });
    };

    // 1. Não autenticado -> 401
    const unauthRes = await handleSpreadsheetImportPost(
      makeUploadReq(csvBuf, 'ala.csv', 'preview'),
      {
        useSupabase: true,
        rateLimitChecker: async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const }),
        getSupabaseSession: async () => null,
      }
    );
    assert.equal(unauthRes.status, 401);

    // 2. Líder de unidade -> 403
    const unitRes = await handleSpreadsheetImportPost(
      makeUploadReq(csvBuf, 'ala.csv', 'preview'),
      makeSessionDeps('unidade', 'restrito')
    );
    assert.equal(unitRes.status, 403);

    // 3. Sumo Conselheiro (restrito) -> 403
    const sumoRes = await handleSpreadsheetImportPost(
      makeUploadReq(csvBuf, 'ala.csv', 'preview'),
      makeSessionDeps('estaca', 'restrito')
    );
    assert.equal(sumoRes.status, 403);

    // 4. Cross-site CSRF -> 403 (Origin divergente e Sec-Fetch-Site cross-site)
    const csrfRes = await handleSpreadsheetImportPost(
      makeUploadReq(csvBuf, 'ala.csv', 'preview', 'https://evil.example.test'),
      makeSessionDeps('estaca', 'geral')
    );
    assert.equal(csrfRes.status, 403);

    const secFetchFd = new FormData();
    secFetchFd.append('file', new File([new Uint8Array(csvBuf)], 'ala.csv'));
    secFetchFd.append('mode', 'preview');
    secFetchFd.append('unitName', 'Ala Teste API');
    const secFetchRes = await handleSpreadsheetImportPost(
      new NextRequest('http://127.0.0.1:3000/api/members/import-spreadsheet', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'cross-site' },
        body: secFetchFd,
      }),
      makeSessionDeps('estaca', 'geral')
    );
    assert.equal(secFetchRes.status, 403);

    // 5. Extensão inválida / .xlsx falso sem magic bytes PK -> 400
    const badExtRes = await handleSpreadsheetImportPost(
      makeUploadReq(csvBuf, 'ala.txt', 'preview'),
      makeSessionDeps('estaca', 'geral')
    );
    assert.equal(badExtRes.status, 400);

    const fakeXlsxRes = await handleSpreadsheetImportPost(
      makeUploadReq(Buffer.from('not-a-zip-file'), 'falso.xlsx', 'preview'),
      makeSessionDeps('estaca', 'geral')
    );
    assert.equal(fakeXlsxRes.status, 400);

    // 6. Arquivo > 2 MB -> 413
    const hugeBuf = Buffer.alloc(2 * 1024 * 1024 + 10, 0x61);
    const tooBigRes = await handleSpreadsheetImportPost(
      makeUploadReq(hugeBuf, 'grande.csv', 'preview'),
      makeSessionDeps('estaca', 'geral')
    );
    assert.equal(tooBigRes.status, 413);

    // 7. Preview OK
    const previewRes = await handleSpreadsheetImportPost(
      makeUploadReq(csvBuf, 'ala.csv', 'preview'),
      makeSessionDeps('estaca', 'geral')
    );
    assert.equal(previewRes.status, 200);
    const previewJson = (await previewRes.json()) as {
      ok: boolean;
      summary: { validMembers: number };
      previewRows: Array<{ fullName: string; phone: string; attendanceGroup: string }>;
    };
    assert.equal(previewJson.ok, true);
    assert.equal(previewJson.summary.validMembers, 1);
    assert.equal(previewJson.previewRows[0].fullName, 'Maria Teste Silva');
    assert.equal(previewJson.previewRows[0].phone, '(31) 98800-0001');
    assert.equal(previewJson.previewRows[0].attendanceGroup, 'Sociedade de Socorro');

    // 8. Apply OK com auditoria expurgada (zero PII)
    let capturedAudit: Record<string, unknown> | null = null;
    const applyRes = await handleSpreadsheetImportPost(
      makeUploadReq(csvBuf, 'ala.csv', 'apply'),
      {
        ...makeSessionDeps('estaca', 'geral'),
        persistToSupabase: async () => ({
          ok: true,
          data: {
            unitId: UNIT_ID,
            unitName: 'Ala Teste API',
            unitCreated: true,
            importedCount: 1,
          },
        }),
        writeAuditLog: async (entry) => {
          capturedAudit = entry.metadata;
        },
      }
    );
    assert.equal(applyRes.status, 200);
    assert.ok(capturedAudit);
    const auditStr = JSON.stringify(capturedAudit);
    assert.equal(auditStr.includes('Maria'), false);
    assert.equal(auditStr.includes('8800-0001'), false);

    // 9. GET template retorna .xlsx válido (magic bytes PK\x03\x04)
    const tplRes = await handleSpreadsheetTemplateDownload(
      new NextRequest('http://127.0.0.1:3000/api/members/import-spreadsheet'),
      makeSessionDeps('estaca', 'geral')
    );
    assert.equal(tplRes.status, 200);
    const tplBytes = Buffer.from(await tplRes.arrayBuffer());
    assert.equal(tplBytes[0], 0x50);
    assert.equal(tplBytes[1], 0x4b);
    assert.equal(tplBytes[2], 0x03);
    assert.equal(tplBytes[3], 0x04);
    const directTpl = await buildMembersSpreadsheetTemplateBuffer();
    assert.ok(directTpl.length > 0);
  });

  it('9. página de importação respeita guardas MD3, WCAG 2.2 AA e terminologia oficial', () => {
    const pageSrc = fs.readFileSync(
      path.join(process.cwd(), 'app', '(app)', 'estaca', 'gestao', 'base-dados', 'importar', 'page.tsx'),
      'utf8'
    );
    assert.match(pageSrc, /GestaoModuleGuard/);
    assert.equal(/\bdark:/.test(pageSrc), false, 'Não usar classes dark:* avulsas');
    assert.equal(/\b(min-h-screen|h-screen|w-screen|100vw)\b/.test(pageSrc), false);
    assert.equal(/\bpastora(?:l|is)\b/i.test(pageSrc), false, 'Não usar termo proibido');
  });
});
