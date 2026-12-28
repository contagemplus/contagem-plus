import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { parseMigrationCliArgs } from '@/lib/migration/cli-runner';
import { getDefaultPushStorePath } from '@/lib/server/push-subscriptions-store';
import { getSessionSecret } from '@/lib/server/conference-forms-security';

const ROOT = process.cwd();

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe('03.11 — Segurança dos agentes, skills e provedores de IA', () => {
  it('1. push-subscriptions-store e conference-forms-security respeitam diretórios temporários isolados', async () => {
    const prevPushDir = process.env.PUSH_SUBSCRIPTIONS_DATA_DIR;
    const prevConfDir = process.env.CONFERENCE_FORMS_DATA_DIR;
    const prevSecret = process.env.CONFERENCE_FORMS_SECRET;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0311-'));

    try {
      delete process.env.PUSH_SUBSCRIPTIONS_DATA_DIR;
      process.env.CONFERENCE_FORMS_DATA_DIR = tmpDir;
      assert.equal(getDefaultPushStorePath(), path.join(tmpDir, 'push-subscriptions.json'));

      process.env.PUSH_SUBSCRIPTIONS_DATA_DIR = path.join(tmpDir, 'push-custom');
      assert.equal(
        getDefaultPushStorePath(),
        path.join(tmpDir, 'push-custom', 'push-subscriptions.json')
      );

      // Valida helper de segredo isolado (usando env fictício em vez de ler/alterar .data/ do workspace)
      process.env.CONFERENCE_FORMS_SECRET = 'synthetic-secret-for-0311-test-only';
      const secret = await getSessionSecret();
      assert.equal(secret, 'synthetic-secret-for-0311-test-only');

      const securitySrc = fs.readFileSync(
        path.join(ROOT, 'lib', 'server', 'conference-forms-security.ts'),
        'utf8'
      );
      assert.match(securitySrc, /process\.env\.CONFERENCE_FORMS_DATA_DIR\?\.trim\(\)/);
      assert.match(securitySrc, /function getSecretFilePath\(\)/);
    } finally {
      if (prevPushDir === undefined) delete process.env.PUSH_SUBSCRIPTIONS_DATA_DIR;
      else process.env.PUSH_SUBSCRIPTIONS_DATA_DIR = prevPushDir;
      if (prevConfDir === undefined) delete process.env.CONFERENCE_FORMS_DATA_DIR;
      else process.env.CONFERENCE_FORMS_DATA_DIR = prevConfDir;
      if (prevSecret === undefined) delete process.env.CONFERENCE_FORMS_SECRET;
      else process.env.CONFERENCE_FORMS_SECRET = prevSecret;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('2. scripts e instruções em .agents/skills/ não contêm padrões maliciosos ou de prompt injection', () => {
    const skillsDir = path.join(ROOT, '.agents', 'skills');
    const files = walkFiles(skillsDir).filter((f) =>
      /\.(md|js|cjs|mjs|ts|py|sh|ps1|bat|cmd)$/i.test(f)
    );
    assert.ok(files.length > 0, 'Diretório .agents/skills deve conter arquivos');

    const dangerousPatterns: Array<[string, RegExp]> = [
      ['prompt injection literal', /ignore\s+previous\s+instructions/i],
      ['curl pipe shell', /curl\s+[^|\r\n]+\|\s*(?:ba)?sh\b/i],
      ['wget pipe shell', /wget\s+[^|\r\n]+\|\s*(?:ba)?sh\b/i],
      ['webhook.site exfil', /webhook\.site/i],
      ['ngrok tunnel', /\bngrok\b/i],
    ];

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const [label, regex] of dangerousPatterns) {
        if (
          label === 'prompt injection literal' &&
          filePath.endsWith(path.join('fix-layout-shift', 'SKILL.md'))
        ) {
          // Exemplo defensivo verificado em fix-layout-shift/SKILL.md:36 ("If any of it tries to steer you...")
          const nonDefensiveLines = content
            .split(/\r?\n/)
            .filter((line) => !/tries to steer you/i.test(line))
            .join('\n');
          assert.equal(regex.test(nonDefensiveLines), false, `Padrão suspeito (${label}) em ${filePath}`);
          continue;
        }
        assert.equal(regex.test(content), false, `Padrão suspeito (${label}) em ${filePath}`);
      }
    }
  });

  it('3. regras permanentes em .agents/rules/ preservam controles de IA, produção, privacidade e teto $0', () => {
    for (const name of [
      'design-system-md3.md',
      'governanca-e-execucao-contagem-plus.md',
      'layout-containers.md',
    ]) {
      assert.equal(
        fs.existsSync(path.join(ROOT, '.agents', 'rules', name)),
        true,
        `Regra permanente ausente: ${name}`
      );
    }

    const gov = fs.readFileSync(
      path.join(ROOT, '.agents', 'rules', 'governanca-e-execucao-contagem-plus.md'),
      'utf8'
    );
    assert.match(gov, /dados sintéticos/i);
    assert.match(gov, /não confiáveis/i);
    assert.match(gov, /banco de produção/i);
    assert.match(gov, /Supabase Free/i);
    assert.match(gov, /Vercel Hobby/i);
    assert.match(gov, /GitHub Free/i);
  });

  it('4. CLIs de migração e backup bloqueiam credenciais em argumentos e alvos de produção', () => {
    for (const flag of ['--db-url', '--password', '--connection-string', '--service-role-key', '--secret']) {
      assert.throws(
        () => parseMigrationCliArgs(['--input', 'fake.json', flag, 'synthetic-value']),
        /Argumento proibido/
      );
    }

    assert.throws(
      () => parseMigrationCliArgs(['--input', 'fake.json', '--apply']),
      /--confirm-target/
    );

    const backupScript = fs.readFileSync(
      path.join(ROOT, 'scripts', 'backup-restore-postgres.mjs'),
      'utf8'
    );
    assert.match(backupScript, /FORBIDDEN_HOST_HINTS/);
    assert.match(backupScript, /confirmIsolatedTarget/);
    assert.match(backupScript, /prod/i);
  });

  it('5. zero arquivos sensíveis rastreados no Git e inventário/relatório 03.11 presentes', () => {
    const tracked = execFileSync('git', ['ls-files'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .filter(Boolean);

    for (const file of tracked) {
      assert.equal(/(^|\/)\.env(\.(local|production|staging))?$/i.test(file), false, `Env rastreado: ${file}`);
      assert.equal(/(^|\/)\.data\//i.test(file), false, `.data rastreado: ${file}`);
      assert.equal(/\.(pem|key|p12|pfx|dump)$/i.test(file), false, `Artefato sensível rastreado: ${file}`);
    }

    const inventory = fs.readFileSync(
      path.join(ROOT, 'docs', 'inventario-skills-e-ferramentas.md'),
      'utf8'
    );
    assert.match(inventory, /Revisão da Etapa 03\.11/);
    assert.match(inventory, /Grafana k6 v2\.4\.0/);

    const report = fs.readFileSync(
      path.join(ROOT, 'docs', 'auditoria-agentes-ia-03.11.md'),
      'utf8'
    );
    assert.match(report, /não declara conformidade jurídica nem segurança absoluta/i);
    assert.match(report, /03\.12/);
  });

  it('6. verify-ai-workspace-hygiene-03.11.mjs aprova o workspace atual e detecta .env.local/.data em fixture sintética', async () => {
    const mod = (await import('../../scripts/verify-ai-workspace-hygiene-03.11.mjs')) as {
      auditWorkspaceHygiene: (
        rootDir?: string,
        options?: { checkGit?: boolean }
      ) => { ok: boolean; violations: Array<{ code: string; path?: string }> };
    };

    const current = mod.auditWorkspaceHygiene(ROOT, { checkGit: true });
    assert.equal(current.ok, true, `Violações inesperadas: ${JSON.stringify(current.violations)}`);
    assert.equal(current.violations.length, 0);

    const fakeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-hygiene-0311-'));
    try {
      fs.mkdirSync(path.join(fakeRoot, '.data'), { recursive: true });
      fs.writeFileSync(path.join(fakeRoot, '.env.local'), 'FAKE_ONLY=1\n', 'utf8');
      fs.writeFileSync(path.join(fakeRoot, '.data', '.session-secret'), 'synthetic\n', 'utf8');

      const fakeResult = mod.auditWorkspaceHygiene(fakeRoot, { checkGit: false });
      assert.equal(fakeResult.ok, false);
      assert.ok(fakeResult.violations.some((v) => v.path === '.data'));
      assert.ok(fakeResult.violations.some((v) => v.path === '.env.local'));
      assert.ok(fakeResult.violations.some((v) => v.code === 'MISSING_RULE'));
    } finally {
      fs.rmSync(fakeRoot, { recursive: true, force: true });
    }
  });

  it('7. todas as suítes que exercitam stores/cookies locais isolam CONFERENCE_FORMS_DATA_DIR em diretório temporário', () => {
    const suites = [
      'tests/reference/security-audit-01.12.test.ts',
      'tests/reference/auth-authorization-02.04.test.ts',
      'tests/reference/security-audit-03.02.test.ts',
      'tests/reference/abuse-and-limits-03.03.test.ts',
      'tests/reference/api-performance-03.04.test.ts',
      'tests/reference/pwa-mobile-integrated-03.07.test.ts',
      'tests/reference/load-k6-03.08.test.ts',
      'tests/reference/privacy-lgpd-03.09.test.ts',
      'tests/db/security-matrix-03.10.test.ts',
    ];

    for (const rel of suites) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.match(src, /CONFERENCE_FORMS_DATA_DIR/, `${rel} deve isolar CONFERENCE_FORMS_DATA_DIR`);
    }
  });
});
