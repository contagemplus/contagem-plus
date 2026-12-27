import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();

describe('03.10 — Auditoria automatizada de segurança integrada (guardas ZAP + CI bloqueante)', () => {
  it('1. run-zap-baseline-03.10.mjs bloqueia alvos externos/produção, redige evidências e opera somente em modo passivo', async () => {
    const mod = (await import('../../scripts/run-zap-baseline-03.10.mjs')) as {
      ZAP_MODE: string;
      assertLoopbackTarget: (url: string) => string;
      redactEvidence: (text: string) => string;
    };

    assert.equal(mod.ZAP_MODE, 'passive-only');
    assert.equal(mod.assertLoopbackTarget('http://127.0.0.1:3000'), 'http://127.0.0.1:3000');
    assert.equal(mod.assertLoopbackTarget('http://localhost:3456/login'), 'http://localhost:3456');

    for (const forbidden of [
      'https://contagem-plus.vercel.app',
      'https://ernnndqpnhwprorqiprs.supabase.co',
      'https://127.0.0.1:3000',
      'http://203.0.113.10:3000',
      'http://example.com',
      'notaurl',
    ]) {
      assert.throws(() => mod.assertLoopbackTarget(forbidden), `Deveria bloquear ${forbidden}`);
    }

    const fakeJwt = [
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      'eyJzdWIiOiIxMjM0NTY3ODkwIn0',
      'c2lnbmF0dXJlMTIzNDU2',
    ].join('.');
    const sample = `Cookie: cf_admin_session=abc123; Authorization: Bearer mytok; cpf=123.456.789-01; mail=user@example.test; jwt=${fakeJwt}`;
    const cleaned = mod.redactEvidence(sample);
    assert.equal(cleaned.includes('abc123'), false);
    assert.equal(cleaned.includes('mytok'), false);
    assert.equal(cleaned.includes('123.456.789-01'), false);
    assert.equal(cleaned.includes('user@example.test'), false);
    assert.equal(cleaned.includes('eyJhbGciOi'), false);
    assert.ok(cleaned.includes('[REDACTED_COOKIE]'));
    assert.ok(cleaned.includes('[REDACTED_TOKEN]'));
    assert.ok(cleaned.includes('[REDACTED_CPF]'));
    assert.ok(cleaned.includes('***@***.***'));
    assert.ok(cleaned.includes('[REDACTED_JWT]'));

    const scriptSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'run-zap-baseline-03.10.mjs'), 'utf8');
    assert.equal(/\bascan\b/i.test(scriptSrc), false, 'Runner passivo nunca pode chamar scan ativo');
  });

  it('2. CI (.github/workflows/ci.yml) fixa SHA-256 e bloqueia falhas críticas em Gitleaks, Opengrep, npm audit e test:db', () => {
    const ci = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

    assert.match(ci, /GITLEAKS_SHA256:\s*"[0-9a-f]{64}"/);
    assert.match(ci, /OPENGREP_SHA256:\s*"[0-9a-f]{64}"/);
    assert.match(ci, /sha256sum -c -/);
    assert.match(ci, /gitleaks dir \. --config \.gitleaks\.toml --redact --no-banner --exit-code 1/);
    assert.match(ci, /gitleaks git \. --config \.gitleaks\.toml --redact --no-banner --exit-code 1/);
    assert.match(ci, /opengrep scan --config \.github\/security\/opengrep-nextjs-security\.yml --severity ERROR --error/);
    assert.match(ci, /npm audit --omit=dev --audit-level=high/);
    assert.match(ci, /npm run test:db/);
    assert.match(ci, /permissions:\s*\r?\n\s*contents:\s*read/);
  });

  it('3. regras Opengrep críticas presentes e allowlist do Gitleaks mantida mínima e sem caminhos de aplicação', () => {
    const opengrep = fs.readFileSync(
      path.join(ROOT, '.github', 'security', 'opengrep-nextjs-security.yml'),
      'utf8'
    );
    for (const ruleId of [
      'ts-dom-xss-sink',
      'ts-eval-or-function',
      'ts-tls-reject-unauthorized-false',
      'ts-hardcoded-provider-secret',
      'ts-child-process-import',
      'ts-service-role-client-leak',
    ]) {
      assert.ok(opengrep.includes(`id: ${ruleId}`), `Regra obrigatória ausente: ${ruleId}`);
    }

    const gitleaks = fs.readFileSync(path.join(ROOT, '.gitleaks.toml'), 'utf8');
    assert.equal(gitleaks.includes('app/'), false, '.gitleaks.toml não deve liberar app/');
    assert.equal(gitleaks.includes('components/'), false, '.gitleaks.toml não deve liberar components/');
    assert.equal(gitleaks.includes('lib/server'), false, '.gitleaks.toml não deve liberar lib/server');
  });
});
