import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { MIN_PASSWORD_LENGTH } from '@/lib/security/password-policy';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Hardening estrutural de configuração (GitHub, Supabase e Vercel)', () => {
  it('1. proxy.ts permite GET /api/health sem autenticação e mantém demais /api/* protegidas', () => {
    const proxy = readProjectFile('proxy.ts');
    assert.match(proxy, /pathname === '\/api\/health' && request\.method === 'GET'/);
    assert.match(proxy, /!user && pathname\.startsWith\('\/api\/'\) && !isPublicApiRoute\(request, pathname\)/);
  });

  it('2. supabase/config.toml alinha minimum_password_length com password-policy e define rotação explícita de sessão', () => {
    const configToml = readProjectFile('supabase/config.toml');
    const minMatch = configToml.match(/^minimum_password_length\s*=\s*(\d+)/m);
    assert.ok(minMatch, 'minimum_password_length deve estar declarado em supabase/config.toml');
    assert.equal(Number(minMatch[1]), MIN_PASSWORD_LENGTH);
    assert.match(configToml, /^jwt_expiry\s*=\s*\d+/m);
    assert.match(configToml, /^enable_refresh_token_rotation\s*=\s*true/m);
    assert.match(configToml, /^refresh_token_reuse_interval\s*=\s*\d+/m);
  });

  it('3. .env.example remove boilerplate legado de IA e documenta SUPABASE_SERVICE_ROLE_KEY sem NEXT_PUBLIC_', () => {
    const envExample = readProjectFile('.env.example');
    assert.equal(envExample.includes('GEMINI_API_KEY'), false);
    assert.equal(envExample.includes('APP_URL="MY_APP_URL"'), false);
    assert.match(envExample, /^NEXT_PUBLIC_DATA_BACKEND=/m);
    assert.match(envExample, /^NEXT_PUBLIC_SUPABASE_URL=/m);
    assert.match(envExample, /^NEXT_PUBLIC_SUPABASE_ANON_KEY=/m);
    assert.match(envExample, /^SUPABASE_SERVICE_ROLE_KEY=/m);
    assert.equal(envExample.includes('NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY'), false);
  });

  it('4. next.config.ts não mantém IPs LAN privados 192.168.* hardcoded em allowedDevOrigins', () => {
    const nextConfig = readProjectFile('next.config.ts');
    assert.equal(/192\.168\.\d+\.\d+/.test(nextConfig), false);
    assert.match(nextConfig, /NEXT_DEV_ALLOWED_ORIGINS/);
  });

  it('5. .github/dependabot.yml e SECURITY.md existem com cobertura gratuita de npm/Actions e reporte privado', () => {
    const dependabotPath = path.join(ROOT, '.github/dependabot.yml');
    const securityPath = path.join(ROOT, 'SECURITY.md');
    assert.equal(fs.existsSync(dependabotPath), true);
    assert.equal(fs.existsSync(securityPath), true);

    const dependabot = fs.readFileSync(dependabotPath, 'utf8');
    assert.match(dependabot, /package-ecosystem:\s*"npm"/);
    assert.match(dependabot, /package-ecosystem:\s*"github-actions"/);
    assert.match(dependabot, /interval:\s*"weekly"/);

    const securityMd = fs.readFileSync(securityPath, 'utf8');
    assert.match(securityMd, /GitHub Security Advisories/);
    assert.match(securityMd, /LGPD/);
    assert.match(securityMd, /\$0 Free-Tier/);
  });

  it('6. .github/workflows/ci.yml possui schedule semanal, workflow_dispatch e guardião de higiene de IA', () => {
    const ci = readProjectFile('.github/workflows/ci.yml');
    assert.match(ci, /^\s*workflow_dispatch:/m);
    assert.match(ci, /^\s*schedule:/m);
    assert.match(ci, /cron:\s*"0 9 \* \* 1"/);
    assert.match(ci, /node scripts\/verify-ai-workspace-hygiene-03\.11\.mjs/);
  });
});
