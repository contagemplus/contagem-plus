import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import { GET as getPublicForm, POST as postPublicForm } from '@/app/api/conference-forms/[token]/route';
import { GET as getPublicMembers } from '@/app/api/conference-forms/[token]/members/route';
import { POST as postSuggestOrg } from '@/app/api/conference-forms/[token]/suggest-organization/route';
import { GET as getUploadedImage } from '@/app/api/conference-forms/image/[filename]/route';
import { formatSafeErrorLog, redactSensitiveText } from '@/lib/server/safe-logger';
import { writeServerAuditLog, type AuditLogRow } from '@/lib/server/audit-log';
import {
  createOrUpdateConferenceForm,
  createDefaultConferenceFormFields,
  isMinorMemberForPublicDirectory,
  toggleConferenceFormStatus,
} from '@/lib/services/conference-confirmation-forms';
import { upsertServerForm, deleteServerForm } from '@/lib/server/conference-forms-store';
import { createStakeConference, createStakeConferenceSession } from '@/lib/services/stake-conferences';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';
import { db } from '@/lib/storage';
import type { ConferenceConfirmationForm, Member, User } from '@/lib/types';

const ROOT = process.cwd();

function collectSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('03.09 — Auditoria independente, privacidade e LGPD', () => {
  it('1. next.config.ts define X-Robots-Tag e HSTS de produção; proxy.ts aplica auth server-side + no-store + X-Robots-Tag', () => {
    const nextConfig = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
    assert.match(nextConfig, /key:\s*'X-Robots-Tag'/);
    assert.match(nextConfig, /value:\s*'noindex, nofollow, noarchive'/);
    assert.match(nextConfig, /!IS_DEV[\s\S]*?Strict-Transport-Security/);
    assert.match(nextConfig, /max-age=31536000; includeSubDomains/);

    const proxy = fs.readFileSync(path.join(ROOT, 'proxy.ts'), 'utf8');
    assert.match(proxy, /const PRIVATE_NO_STORE = 'private, no-store';/);
    assert.match(proxy, /const NO_INDEX_HEADER = 'noindex, nofollow, noarchive';/);
    assert.match(proxy, /pathname === '\/unidade'/);
    assert.match(proxy, /pathname === '\/estaca'/);
    assert.match(proxy, /status:\s*401,\s*headers:\s*\{\s*'Cache-Control':\s*'no-store',\s*'X-Robots-Tag':\s*NO_INDEX_HEADER\s*\}/);
    assert.match(proxy, /redirectRes\.headers\.set\('Cache-Control', PRIVATE_NO_STORE\)/);
    assert.match(proxy, /redirectRes\.headers\.set\('X-Robots-Tag', NO_INDEX_HEADER\)/);
    assert.match(proxy, /response\.headers\.set\('Cache-Control', PRIVATE_NO_STORE\)/);
    assert.match(proxy, /response\.headers\.set\('X-Robots-Tag', NO_INDEX_HEADER\)/);
  });

  it('2. rotas públicas de conference-forms retornam Cache-Control: no-store em erros e X-Robots-Tag em imagens', async () => {
    const invalidToken = 'x'.repeat(130);

    const formGet400 = await getPublicForm(
      new NextRequest(`https://preview.example.test/api/conference-forms/${invalidToken}`),
      { params: Promise.resolve({ token: invalidToken }) }
    );
    assert.equal(formGet400.status, 400);
    assert.equal(formGet400.headers.get('cache-control'), 'no-store');

    const formGet404 = await getPublicForm(
      new NextRequest('https://preview.example.test/api/conference-forms/tok-inexistente-0309', {
        headers: { 'x-forwarded-for': '203.0.113.91' },
      }),
      { params: Promise.resolve({ token: 'tok-inexistente-0309' }) }
    );
    assert.equal(formGet404.status, 404);
    assert.equal(formGet404.headers.get('cache-control'), 'no-store');

    const formPost404 = await postPublicForm(
      new NextRequest('https://preview.example.test/api/conference-forms/tok-inexistente-0309', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.92' },
        body: JSON.stringify({ answers: {} }),
      }),
      { params: Promise.resolve({ token: 'tok-inexistente-0309' }) }
    );
    assert.equal(formPost404.status, 404);
    assert.equal(formPost404.headers.get('cache-control'), 'no-store');

    const members404 = await getPublicMembers(
      new NextRequest('https://preview.example.test/api/conference-forms/tok-inexistente-0309/members?unit=Ala&q=Ana', {
        headers: { 'x-forwarded-for': '203.0.113.93' },
      }),
      { params: Promise.resolve({ token: 'tok-inexistente-0309' }) }
    );
    assert.equal(members404.status, 404);
    assert.equal(members404.headers.get('cache-control'), 'no-store');

    const suggest404 = await postSuggestOrg(
      new NextRequest('https://preview.example.test/api/conference-forms/tok-inexistente-0309/suggest-organization', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.94' },
        body: JSON.stringify({ birthDate: '01/01/2000' }),
      }),
      { params: Promise.resolve({ token: 'tok-inexistente-0309' }) }
    );
    assert.equal(suggest404.status, 404);
    assert.equal(suggest404.headers.get('cache-control'), 'no-store');

    const img404 = await getUploadedImage(
      new NextRequest('https://preview.example.test/api/conference-forms/image/missing.png'),
      { params: Promise.resolve({ filename: 'missing.png' }) }
    );
    assert.equal(img404.status, 404);
    assert.equal(img404.headers.get('cache-control'), 'no-store');

    const imgRouteSrc = fs.readFileSync(
      path.join(ROOT, 'app', 'api', 'conference-forms', 'image', '[filename]', 'route.ts'),
      'utf8'
    );
    assert.match(imgRouteSrc, /'X-Robots-Tag':\s*'noindex, nofollow, noarchive'/);
  });

  it('3. safe-logger mascara CPF, telefone brasileiro, JWT, e-mail e metadados sensíveis', () => {
    const fakeJwt = [
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      'eyJzdWIiOiIxMjM0NTY3ODkwIn0',
      'c2lnbmF0dXJlMTIzNDU2',
    ].join('.');
    const rawSample = [
      'cpf=123.456.789-01',
      'tel=(31) 99876-5432',
      'contato=teste.sintetico@example.test',
      `jwt=${fakeJwt}`,
    ].join(' ');

    const redacted = redactSensitiveText(rawSample);
    assert.equal(redacted.includes('123.456.789-01'), false);
    assert.equal(redacted.includes('99876-5432'), false);
    assert.equal(redacted.includes('teste.sintetico@example.test'), false);
    assert.equal(redacted.includes('eyJhbGciOi'), false);
    assert.ok(redacted.includes('[REDACTED_CPF]'));
    assert.ok(redacted.includes('[REDACTED_PHONE]'));
    assert.ok(redacted.includes('***@***.***'));
    assert.ok(redacted.includes('[REDACTED_JWT]'));

    const entry = formatSafeErrorLog('privacy.test', new Error(rawSample), {
      birthDate: '2012-04-10',
      ministrationNotes: 'Nota pastoral sintética',
      fullName: 'Pessoa Sintética',
      cpf: '123.456.789-01',
      address: 'Rua Exemplo, 100',
      httpStatus: 500,
    });
    assert.equal(entry.metadata?.birthDate, '[REDACTED]');
    assert.equal(entry.metadata?.ministrationNotes, '[REDACTED]');
    assert.equal(entry.metadata?.fullName, '[REDACTED]');
    assert.equal(entry.metadata?.cpf, '[REDACTED]');
    assert.equal(entry.metadata?.address, '[REDACTED]');
    assert.equal(entry.metadata?.httpStatus, 500);
  });

  it('4. app/error.tsx e app/(app)/error.tsx não despejam erro bruto nem stack/message na UI', () => {
    for (const rel of ['app/error.tsx', 'app/(app)/error.tsx']) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.equal(/console\.error\(\s*error\s*\)/.test(content), false, `${rel} não deve chamar console.error(error) bruto`);
      assert.equal(content.includes('.stack'), false, `${rel} não deve expor error.stack`);
      assert.equal(content.includes('.message'), false, `${rel} não deve expor error.message`);
      assert.match(content, /error\?\.digest/);
    }
  });

  it('5. formulário público exibe aviso de privacidade/menores e exportações não incluem notas pastorais', () => {
    const publicFormSrc = fs.readFileSync(
      path.join(ROOT, 'app', 'confirmar-presenca', '[token]', 'PublicConferenceFormClient.tsx'),
      'utf8'
    );
    assert.match(publicFormSrc, /role="note"/);
    assert.match(publicFormSrc, /menores de 18 anos/);
    assert.match(publicFormSrc, /Aplicativo não oficial/);

    const exportFiles = collectSourceFiles(path.join(ROOT, 'lib', 'export'));
    assert.ok(exportFiles.length > 0, 'Arquivos de exportação devem existir');
    for (const filePath of exportFiles) {
      const src = fs.readFileSync(filePath, 'utf8');
      assert.equal(src.includes('ministrationNotes'), false, `ministrationNotes não deve aparecer em ${filePath}`);
      assert.equal(src.includes('coordinationNotes'), false, `coordinationNotes não deve aparecer em ${filePath}`);
    }
  });

  it('6. ausência de SDKs de IA em runtime e de telemetria/rastreadores externos', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const runtimeDeps = Object.keys(pkg.dependencies || {});
    const allDeps = [...runtimeDeps, ...Object.keys(pkg.devDependencies || {})];

    const forbiddenExact = [
      'openai',
      '@anthropic-ai/sdk',
      '@google/genai',
      '@google/generative-ai',
      'ai',
      'posthog-js',
      'posthog-node',
      '@sentry/nextjs',
      '@sentry/node',
      '@sentry/react',
      '@vercel/analytics',
      '@vercel/speed-insights',
      'gtag',
    ];

    for (const dep of forbiddenExact) {
      assert.equal(allDeps.includes(dep), false, `Dependência proibida encontrada em package.json: ${dep}`);
    }

    for (const dep of allDeps) {
      assert.equal(
        /^(@anthropic-ai\/|@sentry\/)/.test(dep),
        false,
        `Pacote de IA/telemetria externa não autorizado encontrado: ${dep}`
      );
    }

    const runtimeDirs = ['app', 'components', 'lib'];
    const forbiddenImports = [
      /from\s+['"](?:openai|@anthropic-ai\/[^'"]+|@google\/genai|@google\/generative-ai|ai|posthog-js|posthog-node|@sentry\/[^'"]+|@vercel\/analytics|@vercel\/speed-insights)['"]/,
      /\b(?:gtag|googletagmanager|fbevents|hotjar)\b/i,
    ];

    for (const dir of runtimeDirs) {
      for (const filePath of collectSourceFiles(path.join(ROOT, dir))) {
        const src = fs.readFileSync(filePath, 'utf8');
        for (const pattern of forbiddenImports) {
          assert.equal(pattern.test(src), false, `Referência proibida de IA/telemetria em ${filePath}`);
        }
      }
    }
  });

  it('7. isMinorMemberForPublicDirectory e buildUnitDirectorySnapshot excluem menores de 18 anos mantendo adultos', () => {
    db.resetDemoData();
    const refDate = new Date(2026, 11, 27, 12, 0, 0);
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const unit = units[0];
    assert.ok(unit);

    const adult: Member = {
      id: 'm_0309_adult',
      unitId: unit.id,
      fullName: 'Adulto Sintético 0309',
      gender: 'M',
      birthDate: '1990-05-10',
      birthDay: 10,
      birthMonth: 5,
      birthYear: 1990,
      participatesInAttendance: true,
      createdAt: refDate.toISOString(),
      updatedAt: refDate.toISOString(),
    };
    const minorByDate: Member = {
      id: 'm_0309_minor_date',
      unitId: unit.id,
      fullName: 'Menor Data Sintético 0309',
      gender: 'F',
      birthDate: '2012-03-15',
      birthDay: 15,
      birthMonth: 3,
      birthYear: 2012,
      participatesInAttendance: true,
      createdAt: refDate.toISOString(),
      updatedAt: refDate.toISOString(),
    };
    const minorByAgeRange: Member = {
      id: 'm_0309_minor_range',
      unitId: unit.id,
      fullName: 'Menor Faixa Sintético 0309',
      gender: 'M',
      ageRange: '12-17',
      participatesInAttendance: true,
      createdAt: refDate.toISOString(),
      updatedAt: refDate.toISOString(),
    };
    const minorByOrg: Member = {
      id: 'm_0309_minor_org',
      unitId: unit.id,
      fullName: 'Menor Org Sintético 0309',
      gender: 'F',
      attendanceGroup: 'Primária',
      participatesInAttendance: true,
      createdAt: refDate.toISOString(),
      updatedAt: refDate.toISOString(),
    };

    assert.equal(isMinorMemberForPublicDirectory(adult, refDate), false);
    assert.equal(isMinorMemberForPublicDirectory(minorByDate, refDate), true);
    assert.equal(isMinorMemberForPublicDirectory(minorByAgeRange, refDate), true);
    assert.equal(isMinorMemberForPublicDirectory(minorByOrg, refDate), true);

    db.saveMember(adult);
    db.saveMember(minorByDate);
    db.saveMember(minorByAgeRange);
    db.saveMember(minorByOrg);

    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Privacidade 0309',
      year: 2027,
      month: 5,
      semester: 'first',
    });
    const session = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral 0309',
      type: 'general_session',
      date: '2027-05-16',
      startTime: '10:00',
    });
    const leader: User = {
      id: 'u_0309_stake',
      username: 'estaca_0309',
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const form = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Formulário 0309',
        sessionIds: [session.id],
        fields: createDefaultConferenceFormFields([unit.name]),
      },
      leader
    );

    const unitDir = (form.unitDirectorySnapshot || []).find((d) => d.unitId === unit.id);
    assert.ok(unitDir);
    const ids = new Set(unitDir.members.map((m) => m.memberId));
    assert.equal(ids.has(adult.id), true);
    assert.equal(ids.has(minorByDate.id), false);
    assert.equal(ids.has(minorByAgeRange.id), false);
    assert.equal(ids.has(minorByOrg.id), false);
  });

  it('8. toggleConferenceFormStatus e upsertServerForm expurgam unitDirectorySnapshot em formulários encerrados ou expirados', async () => {
    db.resetDemoData();
    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Expurgo 0309',
      year: 2027,
      month: 6,
      semester: 'first',
    });
    const session = createStakeConferenceSession(conf.id, {
      title: 'Sessão Única 0309',
      type: 'general_session',
      date: '2027-06-20',
      startTime: '10:00',
    });
    const leader: User = {
      id: 'u_0309_stake_2',
      username: 'estaca_0309_2',
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const opened = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Formulário Expurgo',
        sessionIds: [session.id],
        fields: createDefaultConferenceFormFields(['Ala Barreiro']),
      },
      leader
    );
    assert.ok((opened.unitDirectorySnapshot || []).length > 0);

    const closed = toggleConferenceFormStatus(conf.id, opened.id, leader);
    assert.equal(closed.status, 'closed');
    assert.deepEqual(closed.unitDirectorySnapshot, []);

    const expiredForm: ConferenceConfirmationForm = {
      ...opened,
      id: 'cform-expired-0309',
      token: 'tok-expired-0309-synth',
      status: 'open',
      sessionsSnapshot: [{ id: 's-old', title: 'Antiga', date: '2020-01-01', startTime: '10:00' }],
      unitDirectorySnapshot: [
        {
          unitId: 'u1',
          unitName: 'Ala Teste',
          members: [{ ref: 'mref_1', memberId: 'm1', fullName: 'Pessoa Teste', gender: 'M' }],
        },
      ],
    };

    const prevDataDir = process.env.CONFERENCE_FORMS_DATA_DIR;
    const isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0309-'));
    process.env.CONFERENCE_FORMS_DATA_DIR = isolatedDir;
    try {
      const savedExpired = await upsertServerForm(expiredForm, CONTAGEM_STAKE_ID);
      assert.deepEqual(savedExpired.unitDirectorySnapshot, []);
    } finally {
      await deleteServerForm(expiredForm.id, CONTAGEM_STAKE_ID);
      if (prevDataDir === undefined) {
        delete process.env.CONFERENCE_FORMS_DATA_DIR;
      } else {
        process.env.CONFERENCE_FORMS_DATA_DIR = prevDataDir;
      }
      fs.rmSync(isolatedDir, { recursive: true, force: true });
    }
  });

  it('9. writeServerAuditLog sanitiza PII/segredos, ignora stakeId não-UUID e está integrado em DELETE /api/conference-forms', async () => {
    const captured: AuditLogRow[] = [];

    const skipped = await writeServerAuditLog(
      {
        stakeId: 'not-a-uuid',
        action: 'CONFERENCE_FORM_DELETED',
        entityType: 'conference_confirmation_form',
      },
      { insert: async (row) => { captured.push(row); } }
    );
    assert.equal(skipped.written, false);
    if (!skipped.written) {
      assert.equal(skipped.reason, 'invalid_stake_id');
    }
    assert.equal(captured.length, 0);

    const res = await writeServerAuditLog(
      {
        stakeId: '11111111-1111-4111-8111-111111111111',
        actorUserId: '22222222-2222-4222-8222-222222222222',
        entityId: 'legacy-id-non-uuid',
        action: 'CONFERENCE_RESPONSE_DELETED',
        entityType: 'conference_confirmation_response',
        metadata: {
          deleted: true,
          fullName: 'Pessoa Sintética',
          cpf: '123.456.789-01',
          email: 'teste@example.test',
          note: 'contato (31) 99876-5432',
        },
      },
      { insert: async (row) => { captured.push(row); } }
    );
    assert.equal(res.written, true);
    assert.equal(captured.length, 1);
    assert.equal(captured[0].entity_id, null);
    assert.equal(captured[0].metadata.deleted, true);
    assert.equal(captured[0].metadata.fullName, '[REDACTED]');
    assert.equal(captured[0].metadata.cpf, '[REDACTED]');
    assert.equal(captured[0].metadata.email, '[REDACTED]');
    assert.equal(captured[0].metadata.note, 'contato [REDACTED_PHONE]');

    const routeSrc = fs.readFileSync(
      path.join(ROOT, 'app', 'api', 'conference-forms', 'route.ts'),
      'utf8'
    );
    assert.match(routeSrc, /writeServerAuditLog/);
    assert.match(routeSrc, /CONFERENCE_FORM_DELETED/);
    assert.match(routeSrc, /CONFERENCE_RESPONSE_DELETED/);
  });
});
