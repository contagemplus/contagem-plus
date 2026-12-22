import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import { GET as getHealth } from '@/app/api/health/route';
import { formatSafeErrorLog, redactSensitiveText } from '@/lib/server/safe-logger';
import {
  buildBackupPlan,
  validateRestoreTargetSafety,
} from '@/scripts/backup-restore-postgres.mjs';

const ROOT = process.cwd();

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTsFiles(full));
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

describe('Etapa 03.06 — Infraestrutura, Logs Redigidos, Health Check e Backup CLI Seguro', () => {
  it('1. redactSensitiveText e formatSafeErrorLog mascaram JWT, Bearer, chaves, PII e truncam texto', () => {
    const fakeJwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'signature123456'].join('.');
    const fakeSbKey = ['sb_secret_', 'demo_test_token_12345'].join('');
    const fakePgUri = 'postgres://user:superSecretPass@db.example.test:5432/postgres';
    const raw = `Falha email=user@example.test auth=Bearer abc.def.ghi jwt=${fakeJwt} key=${fakeSbKey} password=myPassword123 uri=${fakePgUri} ${'x'.repeat(600)}`;

    const redacted = redactSensitiveText(raw);
    assert.doesNotMatch(redacted, /user@example\.test/);
    assert.doesNotMatch(redacted, /signature123456/);
    assert.doesNotMatch(redacted, /demo_test_token_12345/);
    assert.doesNotMatch(redacted, /superSecretPass/);
    assert.doesNotMatch(redacted, /myPassword123/);
    assert.match(redacted, /\*\*\*@\*\*\*\.\*\*\*/);
    assert.match(redacted, /\[REDACTED_JWT\]/);
    assert.ok(redacted.length <= 513);

    const entry = formatSafeErrorLog('api.test', new Error(raw), {
      password: 'plain-password',
      email: 'alice@example.test',
      unitId: 'unit-a1',
    });
    assert.equal(entry.level, 'error');
    assert.equal(entry.metadata?.password, '[REDACTED]');
    assert.equal(entry.metadata?.email, '[REDACTED]');
    assert.equal(entry.metadata?.unitId, 'unit-a1');
  });

  it('2. APIs de conference-forms nao usam console.error cru (usam logServerError)', () => {
    const files = listTsFiles(path.join(ROOT, 'app', 'api', 'conference-forms'));
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(
        src,
        /console\.error\(/,
        `Use logServerError em vez de console.error cru: ${path.relative(ROOT, file)}`
      );
    }
  });

  it('3. GET /api/health responde 200 no-store sem consultar banco nem expor segredos', async () => {
    const req = new NextRequest('http://localhost:3000/api/health');
    const res = await getHealth(req);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.ok, true);
    assert.equal(body.service, 'contagem-plus');
    assert.equal('env' in body, false);
    assert.equal('databaseUrl' in body, false);

    const routeSrc = fs.readFileSync(path.join(ROOT, 'app', 'api', 'health', 'route.ts'), 'utf8');
    assert.doesNotMatch(
      routeSrc,
      /createSupabase(Server|Admin|Browser)Client|\.from\(|\.rpc\(/,
      'Health check nao deve fazer ping no banco'
    );
  });

  it('4. CLI backup-restore-postgres.mjs bloqueia restore sem confirmacao ou em host de producao', () => {
    const noConfirm = validateRestoreTargetSafety({
      databaseUrl: 'postgres://u:p@localhost:5432/staging',
      confirmIsolatedTarget: false,
    });
    assert.equal(noConfirm.ok, false);

    const prodHost = validateRestoreTargetSafety({
      databaseUrl: 'postgres://u:p@db-production.example.test:5432/postgres',
      confirmIsolatedTarget: true,
    });
    assert.equal(prodHost.ok, false);

    const validDryRun = buildBackupPlan({
      command: 'restore',
      file: './tmp/staging.dump',
      apply: false,
      confirmIsolatedTarget: true,
      databaseUrl: '',
    }) as { ok: boolean; apply?: boolean; tool?: string };
    assert.equal(validDryRun.ok, true);
    assert.equal(validDryRun.apply, false);
    assert.equal(validDryRun.tool, 'pg_restore');
  });
});
