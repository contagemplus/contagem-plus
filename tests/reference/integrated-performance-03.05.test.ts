import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import nextConfig from '@/next.config';
import { isPublicAuthOrFormRoute } from '@/components/auth-provider';
import {
  checkDistributedRateLimit,
  resetRateLimitPruneClockForTests,
} from '@/lib/server/distributed-rate-limit';

const ROOT = process.cwd();

function collectFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Etapa 03.05 — Performance Integrada, Cache Privado, Bundle e Resiliencia Mobile', () => {
  it('1. next.config.ts mantem compressao ativa, AVIF/WebP e optimizePackageImports ampliado', () => {
    assert.equal(nextConfig.compress, true);
    assert.equal(nextConfig.poweredByHeader, false);
    assert.deepEqual(nextConfig.images?.formats, ['image/avif', 'image/webp']);
    const optimized = nextConfig.experimental?.optimizePackageImports || [];
    for (const pkg of ['motion', 'recharts', 'date-fns', 'd3-scale', 'd3-shape']) {
      assert.ok(optimized.includes(pkg), `Esperado ${pkg} em experimental.optimizePackageImports`);
    }
  });

  it('2. Limpeza oportunista gratuita de rate_limit_buckets respeita throttle de 10 min e nunca derruba requisicao', async () => {
    resetRateLimitPruneClockForTests();
    const pruneCalls: string[] = [];
    const baseMs = Date.parse('2026-12-22T12:00:00.000Z');

    const store = {
      async consumeBucket() {
        return { allowed: true, retryAfterSec: 0 };
      },
      async getBucket() {
        return null;
      },
      async upsertBucket() {},
      async pruneExpiredBuckets(cutoffIso: string) {
        pruneCalls.push(cutoffIso);
        throw new Error('PRUNE_TRANSIENT_FAILURE');
      },
    };

    const r1 = await checkDistributedRateLimit('rl:prune-1', 5, 60_000, { store, now: baseMs });
    const r2 = await checkDistributedRateLimit('rl:prune-2', 5, 60_000, { store, now: baseMs + 5_000 });
    const r3 = await checkDistributedRateLimit('rl:prune-3', 5, 60_000, {
      store,
      now: baseMs + 10 * 60 * 1000 + 1,
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, true);
    assert.equal(pruneCalls.length, 2, 'Deve rodar apenas na 1a chamada e apos >= 10 min');
    assert.equal(pruneCalls[0], new Date(baseMs - 60 * 60 * 1000).toISOString());
    resetRateLimitPruneClockForTests();
  });

  it('3. isPublicAuthOrFormRoute evita fetch /api/auth/me em rotas publicas e protege rotas internas', () => {
    for (const pub of [
      '/login',
      '/login?next=/unidade/dashboard',
      '/esqueci-senha',
      '/confirmar-presenca/token-abc',
      '/convite/tok-123',
      '/redefinir-senha/tok-456',
    ]) {
      assert.equal(isPublicAuthOrFormRoute(pub), true, `Esperado rota publica: ${pub}`);
    }

    for (const priv of [
      '/',
      '/unidade/dashboard',
      '/unidade/membros',
      '/estaca/dashboard',
      '/estaca/conselho',
      '/login-admin',
    ]) {
      assert.equal(isPublicAuthOrFormRoute(priv), false, `Esperado rota nao publica: ${priv}`);
    }
  });

  it('4. PwaLifecycleBar nao importa SDK Supabase estaticamente no shell inicial', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'components', 'layout', 'PwaLifecycleBar.tsx'),
      'utf8'
    );
    assert.doesNotMatch(src, /^import\s+.*from\s+['"]@\/lib\/supabase\/browser['"]/m);
    assert.doesNotMatch(src, /^import\s+.*from\s+['"]@\/lib\/repositories\/supabase-repository['"]/m);
    assert.match(src, /import\(['"]@\/lib\/supabase\/browser['"]\)/);
    assert.match(src, /import\(['"]@\/lib\/repositories\/supabase-repository['"]\)/);
    assert.match(src, /data-testid="pwa-sync-notice"/);
  });

  it('5. Rotas de API privadas nunca emitem Cache-Control public ou s-maxage', () => {
    const privateFiles = [
      ...collectFiles(path.join(ROOT, 'app', 'api', 'auth'), ['.ts', '.tsx']),
      ...collectFiles(path.join(ROOT, 'app', 'api', 'notifications'), ['.ts', '.tsx']),
      path.join(ROOT, 'app', 'api', 'conference-forms', 'route.ts'),
      path.join(ROOT, 'app', 'api', 'conference-forms', 'session', 'route.ts'),
      path.join(ROOT, 'app', 'api', 'conference-forms', 'upload', 'route.ts'),
    ];
    for (const file of privateFiles) {
      const src = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(
        src,
        /Cache-Control['"]?\s*[:=]\s*['"`][^'"`]*(public|s-maxage)/i,
        `Cache compartilhado proibido em rota privada: ${path.relative(ROOT, file)}`
      );
    }
  });

  it('6. CSS possui content-visibility auto para listas longas e formulario publico prioriza LCP / lazy loading', () => {
    const css = fs.readFileSync(path.join(ROOT, 'app', 'globals.css'), 'utf8');
    assert.match(css, /\.cv-auto-item\s*\{[\s\S]*content-visibility:\s*auto/);

    const formClient = fs.readFileSync(
      path.join(ROOT, 'app', 'confirmar-presenca', '[token]', 'PublicConferenceFormClient.tsx'),
      'utf8'
    );
    assert.match(formClient, /fetchPriority="high"/);
    assert.match(formClient, /loading="lazy"/);
    assert.match(formClient, /decoding="async"/);
  });
});
