import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  ATTENDANCE_DRAFT_PREFIX,
  ATTENDANCE_DRAFT_TTL_MS,
  buildAttendanceDraftKey,
  clearAttendanceDraft,
  loadAttendanceDraft,
  purgeExpiredAttendanceDrafts,
  saveAttendanceDraft,
} from '@/lib/storage/attendance-draft';
import { createIsolatedBrowserEnv } from './helpers/isolated-storage';

const ROOT = process.cwd();

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  const signature = buf.subarray(0, 8).toString('hex');
  assert.equal(signature, '89504e470d0a1a0a', `${filePath} deve ser um PNG válido`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('01.11 — PWA local e experiência offline', () => {
  it('1. manifest.json possui metadados MD3 light, pt-BR, orientation=any e ícones com dimensões exatas', () => {
    const manifestPath = path.join(ROOT, 'public', 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    assert.equal(manifest.lang, 'pt-BR');
    assert.equal(manifest.dir, 'ltr');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.orientation, 'any');
    assert.equal(manifest.theme_color, '#FFFFFF');
    assert.equal(manifest.background_color, '#FFFFFF');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 4);

    for (const icon of manifest.icons) {
      const iconPath = path.join(ROOT, 'public', String(icon.src).replace(/^\//, ''));
      assert.ok(fs.existsSync(iconPath), `Ícone ausente em disco: ${icon.src}`);
      if (icon.type === 'image/png' && typeof icon.sizes === 'string') {
        const [expectedW, expectedH] = icon.sizes.split('x').map(Number);
        const { width, height } = readPngDimensions(iconPath);
        assert.equal(width, expectedW, `Largura divergente em ${icon.src}`);
        assert.equal(height, expectedH, `Altura divergente em ${icon.src}`);
      }
    }

    const appleTouchIcon = path.join(ROOT, 'public', 'apple-touch-icon.png');
    assert.ok(fs.existsSync(appleTouchIcon), 'apple-touch-icon.png deve existir em public/');
    const appleDims = readPngDimensions(appleTouchIcon);
    assert.equal(appleDims.width, 180);
    assert.equal(appleDims.height, 180);
  });

  it('2. public/offline.html é autocontido, pt-BR, sem dependências externas e com ações de retorno', () => {
    const offlinePath = path.join(ROOT, 'public', 'offline.html');
    assert.ok(fs.existsSync(offlinePath), 'public/offline.html deve existir');
    const html = fs.readFileSync(offlinePath, 'utf8');

    assert.match(html, /<html\s+lang="pt-BR">/i);
    assert.match(html, /Sem conexão com a internet/i);
    assert.match(html, /Tentar novamente/i);
    assert.match(html, /href="\/"/);
    assert.match(html, /min-height:\s*44px/);
    assert.equal(/https?:\/\//i.test(html), false, 'offline.html não deve depender de recursos externos');
  });

  it('3. public/sw.js isola caches v4, bloqueia rotas sensíveis e controla atualização sem skipWaiting forçado', () => {
    const swPath = path.join(ROOT, 'public', 'sw.js');
    const sw = fs.readFileSync(swPath, 'utf8');

    assert.match(sw, /const CACHE_VERSION = 'v4';/);
    assert.match(sw, /'\/offline\.html'/);
    assert.match(sw, /'\/sw-bootstrap\.js'/);
    assert.match(sw, /'\/icon-512\.png'/);
    assert.match(sw, /'\/icon-maskable-512\.png'/);
    assert.match(sw, /'\/apple-touch-icon\.png'/);
    assert.match(sw, /'\/favicon\.svg'/);

    for (const forbidden of ['/api/', '/confirmar-presenca/', '/convite/', '/redefinir-senha/']) {
      assert.ok(sw.includes(`'${forbidden}'`), `sw.js deve bloquear ${forbidden}`);
    }

    assert.match(sw, /isImmutableStaticAsset/);
    assert.match(sw, /\/_next\/static\//);
    assert.match(sw, /isSafeAppShellPath/);
    assert.match(sw, /hasSensitiveQueryParam/);
    assert.match(sw, /no-store/);
    assert.match(sw, /private/);

    const installBlockMatch = sw.match(/addEventListener\('install'[\s\S]*?\}\);/);
    assert.ok(installBlockMatch, 'Listener install deve existir');
    assert.equal(
      /skipWaiting\s*\(/.test(installBlockMatch[0]),
      false,
      'install não deve chamar skipWaiting() incondicionalmente'
    );

    for (const msgType of ['SKIP_WAITING', 'CLEAR_CACHES', 'CLEAR_SHELL_CACHE']) {
      assert.ok(sw.includes(msgType), `sw.js deve suportar mensagem ${msgType}`);
    }

    // Preservação dos handlers existentes sem remoção
    for (const evt of ["'push'", "'notificationclick'", "'pushsubscriptionchange'"]) {
      assert.ok(sw.includes(evt), `sw.js deve preservar listener ${evt}`);
    }
  });

  it('4. next.config.ts, app/layout.tsx e public/sw-bootstrap.js aplicam headers, theme-color e updateViaCache=none sem dangerouslySetInnerHTML', () => {
    const nextConfig = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
    assert.match(nextConfig, /source:\s*'\/sw\.js'/);
    assert.match(nextConfig, /source:\s*'\/sw-bootstrap\.js'/);
    assert.match(nextConfig, /no-cache,\s*no-store,\s*must-revalidate/);
    assert.match(nextConfig, /X-Content-Type-Options/);
    assert.match(nextConfig, /nosniff/);
    assert.match(nextConfig, /Service-Worker-Allowed/);

    const rootLayout = fs.readFileSync(path.join(ROOT, 'app', 'layout.tsx'), 'utf8');
    assert.match(rootLayout, /<meta name="theme-color" content="#FFFFFF" \/>/);
    assert.match(rootLayout, /<DynamicThemeColor \/>/);
    assert.match(rootLayout, /<script[\s\S]*src="\/sw-bootstrap\.js"/);
    assert.equal(
      rootLayout.includes('dangerouslySetInnerHTML'),
      false,
      'app/layout.tsx não deve usar dangerouslySetInnerHTML'
    );

    const bootstrap = fs.readFileSync(path.join(ROOT, 'public', 'sw-bootstrap.js'), 'utf8');
    assert.match(bootstrap, /updateViaCache:\s*'none'/);
    assert.match(bootstrap, /contagem:sw-update-available/);
  });

  it('4b. DynamicThemeColor alterna cor da barra superior entre #07191A (auth) e #FFFFFF (app)', async () => {
    const { resolveThemeColorForPath } = await import('@/components/layout/DynamicThemeColor');
    assert.equal(resolveThemeColorForPath('/login'), '#07191A');
    assert.equal(resolveThemeColorForPath('/esqueci-senha'), '#07191A');
    assert.equal(resolveThemeColorForPath('/convite/abc'), '#07191A');
    assert.equal(resolveThemeColorForPath('/redefinir-senha/abc'), '#07191A');
    assert.equal(resolveThemeColorForPath('/estaca/inicio'), '#FFFFFF');
    assert.equal(resolveThemeColorForPath('/unidade/dashboard'), '#FFFFFF');
    assert.equal(resolveThemeColorForPath('/confirmar-presenca/token'), '#FFFFFF');
    assert.equal(resolveThemeColorForPath('/'), '#FFFFFF');
    assert.equal(resolveThemeColorForPath(null), '#FFFFFF');
  });

  it('5. lib/storage/attendance-draft.ts persiste, restaura, expira e limpa rascunhos corrompidos com segurança', () => {
    const env = createIsolatedBrowserEnv();
    try {
      const now = 1_700_000_000_000;
      const key = buildAttendanceDraftKey('unit_synth_01', null, undefined);
      assert.ok(key.startsWith(ATTENDANCE_DRAFT_PREFIX));

      const editKey = buildAttendanceDraftKey('unit_synth_01', 'sess_01');
      assert.ok(editKey.includes(':edit:sess_01'));

      const saved = saveAttendanceDraft(
        key,
        {
          date: '2026-12-20',
          visitors: 2,
          numericCount: 10,
          onlineCount: 3,
          attendanceMap: { mem_01: true, mem_02: false },
          justifyingAbsence: false,
          textoJustificativa: '',
          addingObservation: true,
          textoObservacao: 'Observação sintética de teste',
        },
        now
      );
      assert.equal(saved, true);

      const loaded = loadAttendanceDraft(key, now + 60_000);
      assert.ok(loaded);
      assert.equal(loaded.visitors, 2);
      assert.equal(loaded.onlineCount, 3);
      assert.equal(loaded.attendanceMap.mem_01, true);
      assert.equal(loaded.textoObservacao, 'Observação sintética de teste');

      // Expiração após TTL de 24h
      assert.equal(loadAttendanceDraft(key, now + ATTENDANCE_DRAFT_TTL_MS + 1000), null);
      assert.equal(env.store.has(key), false, 'Rascunho expirado deve ser removido');

      // JSON corrompido é descartado sem lançar exceção
      env.store.set(key, '{corrompido');
      assert.equal(loadAttendanceDraft(key, now), null);
      assert.equal(env.store.has(key), false);

      // Schema inválido é descartado
      env.store.set(key, JSON.stringify({ version: 1, savedAt: now, visitors: -5 }));
      assert.equal(loadAttendanceDraft(key, now), null);

      // Limpeza explícita e purge de expirados
      const freshKey = buildAttendanceDraftKey('unit_synth_01', null, 'grp_01');
      const oldKey = buildAttendanceDraftKey('unit_synth_01', null, 'grp_old');
      saveAttendanceDraft(
        freshKey,
        {
          date: '2026-12-20',
          visitors: 0,
          numericCount: 0,
          onlineCount: 0,
          attendanceMap: {},
          justifyingAbsence: false,
          textoJustificativa: '',
          addingObservation: false,
          textoObservacao: '',
        },
        now
      );
      saveAttendanceDraft(
        oldKey,
        {
          date: '2026-12-20',
          visitors: 0,
          numericCount: 0,
          onlineCount: 0,
          attendanceMap: {},
          justifyingAbsence: false,
          textoJustificativa: '',
          addingObservation: false,
          textoObservacao: '',
        },
        now - ATTENDANCE_DRAFT_TTL_MS - 5000
      );

      const purged = purgeExpiredAttendanceDrafts(now);
      assert.equal(purged, 1);
      assert.equal(env.store.has(oldKey), false);
      assert.equal(env.store.has(freshKey), true);

      clearAttendanceDraft(freshKey);
      assert.equal(env.store.has(freshKey), false);
    } finally {
      env.restore();
    }
  });
});
