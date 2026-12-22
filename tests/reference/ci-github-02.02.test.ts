import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('02.02 — GitHub privado e integração contínua (contratos locais)', () => {
  it('1. workflow ci.yml define gatilhos seguros, permissoes minimas, sem secrets e 4 jobs obrigatorios', () => {
    const ci = readText('.github/workflows/ci.yml');

    assert.match(ci, /push:\s*\r?\n\s*branches:\s*\[main\]/);
    assert.match(ci, /pull_request:\s*\r?\n\s*branches:\s*\[main\]/);
    assert.doesNotMatch(ci, /pull_request_target/, 'pull_request_target é proibido');
    assert.match(ci, /permissions:\s*\r?\n\s*contents:\s*read/);
    assert.match(ci, /concurrency:/);
    assert.match(ci, /cancel-in-progress:\s*true/);
    assert.doesNotMatch(ci, /\$\{\{\s*secrets\./, 'CI local/inicial não deve depender de secrets');

    for (const jobId of [
      'quality-and-build:',
      'security-gitleaks:',
      'security-opengrep:',
      'security-dependencies:',
    ]) {
      assert.ok(ci.includes(jobId), `Job ausente em ci.yml: ${jobId}`);
    }

    assert.match(ci, /GITLEAKS_VERSION:\s*"8\.30\.1"/);
    assert.match(
      ci,
      /GITLEAKS_SHA256:\s*"551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb"/
    );
    assert.match(ci, /OPENGREP_VERSION:\s*"v2\.1\.0"/);
    assert.match(
      ci,
      /OPENGREP_SHA256:\s*"d6a68a84c01a3d8ee933f60847decf1b4d0fd7791a26833b32b95922baf28974"/
    );
    assert.match(ci, /sha256sum -c -/);
    assert.match(ci, /fetch-depth:\s*0/);
    assert.match(ci, /--redact/);
    assert.match(ci, /--exit-code 1/);
    assert.match(ci, /--severity ERROR --error/);
    assert.match(ci, /public\/sw-bootstrap\.js/);
    assert.match(ci, /npm audit --omit=dev --audit-level=high/);
  });

  it('2. .gitleaks.toml esta sem BOM, estende regras padrao e mantem allowlist minima', () => {
    const buf = fs.readFileSync(path.join(ROOT, '.gitleaks.toml'));
    assert.equal(
      buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf,
      false,
      '.gitleaks.toml não pode conter BOM UTF-8'
    );

    const cfg = buf.toString('utf8');
    assert.match(cfg, /\[extend\]\s*\r?\nuseDefault\s*=\s*true/);
    assert.match(cfg, /\[allowlist\]/);
    assert.match(cfg, /bug-hunter-install-manifest/);
    assert.match(cfg, /benchmark-suite/);
    assert.match(cfg, /account-management/);
    assert.match(cfg, /missionary-only-account-access/);
  });

  it('3. regras Opengrep cobrem XSS (sem exclusoes), eval, TLS, segredos, child_process, SERVICE_ROLE e Math.random', () => {
    const rules = readText('.github/security/opengrep-nextjs-security.yml');
    for (const ruleId of [
      'ts-dom-xss-sink',
      'ts-eval-or-function',
      'ts-tls-reject-unauthorized-false',
      'ts-hardcoded-provider-secret',
      'ts-child-process-import',
      'ts-service-role-client-leak',
      'ts-math-random-in-security-token',
    ]) {
      assert.ok(rules.includes(`id: ${ruleId}`), `Regra Opengrep ausente: ${ruleId}`);
    }
    assert.match(rules, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(rules, /paths:\s*\r?\n\s*exclude:/, 'Nao deve haver exclusoes de arquivo em regras ERROR');
    assert.doesNotMatch(rules, /app\/layout\.tsx/, 'Excecao para app/layout.tsx deve estar eliminada');
    assert.match(rules, /NEXT_PUBLIC_\[A-Z0-9_\]\*SERVICE_ROLE/);
    assert.match(rules, /severity:\s*ERROR/);
    assert.match(rules, /severity:\s*WARNING/);
  });

  it('4. PR template e .vercelignore protegem o fluxo de revisao e deploy', () => {
    const pr = readText('.github/PULL_REQUEST_TEMPLATE.md');
    assert.match(pr, /Segurança e privacidade/);
    assert.match(pr, /Qualidade e testes/);
    assert.match(pr, /Como reverter/);
    assert.match(pr, /NEXT_PUBLIC_\*/);

    const vercelIgnore = readText('.vercelignore');
    assert.match(vercelIgnore, /^\.github$/m);
    assert.match(vercelIgnore, /^\.gitleaks\.toml$/m);
  });
});
