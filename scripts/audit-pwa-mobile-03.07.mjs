import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const APP_PORT = 3199;
const CDP_PORT = 9339;
const BASE_URL = `http://127.0.0.1:${APP_PORT}`;
const EDGE_PATHS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

const VIEWPORTS = [
  {
    name: '320x568-ios-se',
    width: 320,
    height: 568,
    deviceScaleFactor: 2,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  },
  {
    name: '360x800-android-compact',
    width: 360,
    height: 800,
    deviceScaleFactor: 2,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 7a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  },
  {
    name: '390x844-ios-modern',
    width: 390,
    height: 844,
    deviceScaleFactor: 3,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  },
  {
    name: '430x932-android-large',
    width: 430,
    height: 932,
    deviceScaleFactor: 3,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  },
];

const ROUTES = [
  { path: '/login', role: null, isStandaloneHtml: false },
  { path: '/esqueci-senha', role: null, isStandaloneHtml: false },
  { path: '/offline.html', role: null, isStandaloneHtml: true },
  { path: '/unidade/dashboard', role: 'unidade', isStandaloneHtml: false },
  { path: '/unidade/notificacoes', role: 'unidade', isStandaloneHtml: false },
  { path: '/estaca/inicio', role: 'estaca', isStandaloneHtml: false },
  { path: '/estaca/notificacoes', role: 'estaca', isStandaloneHtml: false },
];

const TRACKER_PATTERNS = [
  'google-analytics.com',
  'googletagmanager.com',
  'connect.facebook.net',
  'hotjar.com',
  'clarity.ms',
  'plausible.io',
  'vercel-insights.com',
  '/_vercel/insights',
  '/_vercel/speed-insights',
];

function findBrowserPath() {
  for (const p of EDGE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Nenhum navegador Chromium/Edge encontrado para executar a auditoria.');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttpReady(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status >= 200 && res.status < 400) return;
    } catch {
      // Servidor iniciando
    }
    await sleep(300);
  }
  throw new Error(`Timeout aguardando servidor HTTP em ${url}`);
}

async function waitForCdpWebSocket(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json`);
      const pages = await res.json();
      const target = pages.find((p) => p.type === 'page') || pages[0];
      if (target?.webSocketDebuggerUrl) return target.webSocketDebuggerUrl;
    } catch {
      // Navegador iniciando
    }
    await sleep(300);
  }
  throw new Error(`Timeout conectando ao CDP na porta ${port}`);
}

function killProcessTree(proc) {
  if (!proc || proc.killed || !proc.pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // Processo já finalizado
  }
}

function buildSyntheticStorage(role) {
  const nowIso = new Date().toISOString();
  const stake = {
    id: 'stake_audit_0307',
    name: 'Estaca Sintética Audit',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unit = {
    id: 'unit_audit_0307',
    name: 'Ala Sintética Audit',
    active: true,
    stakeId: stake.id,
  };
  const unitUser = {
    id: 'usr_audit_unit',
    username: 'unidade_audit',
    role: 'unidade',
    unitId: unit.id,
    stakeId: stake.id,
  };
  const stakeUser = {
    id: 'usr_audit_stake',
    username: 'estaca_audit',
    role: 'estaca',
    stakeId: stake.id,
  };
  const db = {
    users: [unitUser, stakeUser],
    stakes: [stake],
    units: [unit],
    groups: [],
    members: [
      {
        id: 'mem_audit_01',
        unitId: unit.id,
        fullName: 'Pessoa Sintética Audit',
        gender: 'F',
        ageRange: '31-45',
        attendanceGroup: 'Sociedade de Socorro',
        participatesInAttendance: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    sessions: [],
    records: [],
    _version: 2,
  };
  return {
    db,
    user: role === 'estaca' ? stakeUser : unitUser,
  };
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  let externalRequests = [];
  let consoleErrors = [];
  let runtimeExceptions = [];

  ws.onmessage = (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Network.requestWillBeSent') {
      const url = msg.params?.request?.url || '';
      if (url && !url.startsWith(BASE_URL) && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(url);
      }
    } else if (msg.method === 'Runtime.exceptionThrown') {
      runtimeExceptions.push(msg.params?.exceptionDetails?.text || 'exception');
    } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
      const url = msg.params.entry.url || '';
      if (!url || url.startsWith(BASE_URL)) {
        consoleErrors.push(`${msg.params.entry.text} (${url})`);
      }
    }
  };

  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  return {
    ready,
    send,
    resetMetrics() {
      externalRequests = [];
      consoleErrors = [];
      runtimeExceptions = [];
    },
    getMetrics() {
      const trackerHits = externalRequests.filter((u) =>
        TRACKER_PATTERNS.some((p) => u.toLowerCase().includes(p))
      );
      return {
        trackerHits,
        consoleErrors: [...consoleErrors],
        runtimeExceptions: [...runtimeExceptions],
      };
    },
    close() {
      try {
        ws.close();
      } catch {
        // ignore
      }
    },
  };
}

async function checkHttpEndpoints() {
  const manifestRes = await fetch(`${BASE_URL}/manifest.json`);
  const manifest = await manifestRes.json();

  const robotsRes = await fetch(`${BASE_URL}/robots.txt`);
  const robotsText = await robotsRes.text();

  const swRes = await fetch(`${BASE_URL}/sw.js`);
  const swCacheControl = swRes.headers.get('cache-control') || '';
  const swAllowed = swRes.headers.get('service-worker-allowed') || '';

  const offlineRes = await fetch(`${BASE_URL}/offline.html`);

  return {
    manifestOk:
      manifestRes.status === 200 &&
      manifest.lang === 'pt-BR' &&
      manifest.display === 'standalone' &&
      manifest.theme_color === '#0F766E' &&
      Array.isArray(manifest.icons) &&
      manifest.icons.length >= 4,
    robotsOk: robotsRes.status === 200 && /Disallow:\s*\//i.test(robotsText),
    swOk:
      swRes.status === 200 &&
      /no-store/i.test(swCacheControl) &&
      swAllowed === '/',
    swCacheControl,
    swAllowed,
    offlineOk: offlineRes.status === 200,
  };
}

async function run() {
  const browserPath = findBrowserPath();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-audit-0307-'));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-audit-0307-data-'));

  const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  const server = spawn(
    process.execPath,
    [nextBin, 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)],
    {
      stdio: 'ignore',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        CONFERENCE_FORMS_DATA_DIR: dataDir,
        PUSH_SUBSCRIPTIONS_DATA_DIR: dataDir,
      },
    }
  );

  let browser;
  let cdp;

  try {
    await waitForHttpReady(`${BASE_URL}/login`, 30000);
    const httpChecks = await checkHttpEndpoints();

    browser = spawn(
      browserPath,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        '--disable-extensions',
        '--disable-component-extensions-with-background-pages',
        '--disable-features=msEdgeSidebarV2,EdgeShoppingAssistant,msEdgeAdBlocker',
        'about:blank',
      ],
      { stdio: 'ignore' }
    );

    const wsUrl = await waitForCdpWebSocket(CDP_PORT, 15000);
    cdp = createCdpClient(wsUrl);
    await cdp.ready;

    await cdp.send('Page.enable');
    await cdp.send('Network.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    // Aquecer origem e gravar SW
    await cdp.send('Page.navigate', { url: `${BASE_URL}/login` });
    await sleep(1800);

    const swRegister = await cdp.send('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `
        (async () => {
          if (!('serviceWorker' in navigator)) return { supported: false };
          const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
          await navigator.serviceWorker.ready;
          const active = reg.active || reg.waiting || reg.installing;
          const cacheNames = await caches.keys();
          const staticCache = cacheNames.find((c) => c === 'contagem-plus-static-v4') || null;
          let staticCount = 0;
          if (staticCache) {
            const c = await caches.open(staticCache);
            staticCount = (await c.keys()).length;
          }
          const clearReply = await new Promise((resolve) => {
            if (!active) return resolve({ ok: false, reason: 'no-active-sw' });
            const ch = new MessageChannel();
            const timer = setTimeout(() => resolve({ ok: false, reason: 'timeout' }), 4000);
            ch.port1.onmessage = (e) => {
              clearTimeout(timer);
              resolve(e.data || { ok: false });
            };
            active.postMessage({ type: 'CLEAR_SHELL_CACHE' }, [ch.port2]);
          });
          return {
            supported: true,
            scope: reg.scope,
            updateViaCache: reg.updateViaCache,
            activeState: active ? active.state : null,
            cacheNames,
            staticCount,
            clearShellCacheOk: Boolean(clearReply && clearReply.ok),
          };
        })();
      `,
    });

    // Recarregar para garantir que navigator.serviceWorker.controller esteja ativo nesta aba
    await cdp.send('Page.reload', { ignoreCache: false });
    await sleep(1200);
    const swControllerEval = await cdp.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `Boolean(navigator.serviceWorker && navigator.serviceWorker.controller)`,
    });
    const swAuditValue = {
      ...swRegister.result.value,
      hasControllerAfterReload: Boolean(swControllerEval.result.value),
    };

    // Auditar todos os 4 viewports x 7 rotas
    const matrix = [];
    const criticalFailures = [];
    const touchTargetWarnings = [];

    for (const vp of VIEWPORTS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.deviceScaleFactor,
        mobile: true,
      });
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await cdp.send('Network.setUserAgentOverride', { userAgent: vp.userAgent });

      for (const route of ROUTES) {
        await cdp.send('Page.navigate', { url: `${BASE_URL}/login` });
        await sleep(300);

        if (route.role) {
          const seed = buildSyntheticStorage(route.role);
          await cdp.send('Runtime.evaluate', {
            expression: `
              localStorage.setItem('contagem_plus_db', ${JSON.stringify(JSON.stringify(seed.db))});
              localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(seed.user))});
            `,
          });
        } else {
          await cdp.send('Runtime.evaluate', {
            expression: `
              localStorage.removeItem('auth_user');
              sessionStorage.removeItem('auth_user');
            `,
          });
        }

        cdp.resetMetrics();
        await cdp.send('Page.navigate', { url: `${BASE_URL}${route.path}` });
        await sleep(1600);

        const domEval = await cdp.send('Runtime.evaluate', {
          returnByValue: true,
          expression: `
            (() => {
              const doc = document.documentElement;
              const overflowX = Math.max(0, Math.round(doc.scrollWidth - window.innerWidth));
              const lang = doc.getAttribute('lang') || '';
              const title = document.title || '';
              const main = document.querySelector('main');
              const viewportMeta = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
              const themeColor = document.querySelector('meta[name="theme-color"]')?.getAttribute('content') || '';
              const robots = document.querySelector('meta[name="robots"]')?.getAttribute('content') || '';
              const manifestHref = document.querySelector('link[rel="manifest"]')?.getAttribute('href') || '';
              const zoomDisabled = /user-scalable\\s*=\\s*no|maximum-scale\\s*=\\s*1(\\.0)?\\b/i.test(viewportMeta);

              const smallTargets = [];
              const interactive = document.querySelectorAll('button, a[href], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), [role="switch"]');
              for (const el of interactive) {
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
                const rect = el.getBoundingClientRect();
                if (rect.width === 0 || rect.height === 0) continue;
                if (style.display === 'inline' && el.tagName === 'A') continue;
                // Ignora controles visualmente ocultos (sr-only / inputs nativos dentro de label interativo)
                if (el.classList.contains('sr-only') || (rect.width <= 2 && rect.height <= 2)) continue;
                if (rect.height < 40 || rect.width < 40) {
                  smallTargets.push({
                    tag: el.tagName.toLowerCase(),
                    id: el.id || null,
                    text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40),
                    w: Math.round(rect.width),
                    h: Math.round(rect.height),
                  });
                }
              }

              return {
                finalPath: location.pathname,
                overflowX,
                lang,
                title,
                hasMain: Boolean(main),
                zoomDisabled,
                themeColor,
                robots,
                manifestHref,
                smallTargetsCount: smallTargets.length,
                smallTargets: smallTargets.slice(0, 8),
              };
            })();
          `,
        });

        const v = domEval.result.value;
        const m = cdp.getMetrics();
        const entry = {
          viewport: vp.name,
          route: route.path,
          ...v,
          trackerHits: m.trackerHits.length,
          consoleErrors: m.consoleErrors.length,
          runtimeErrors: m.runtimeExceptions.length,
        };
        matrix.push(entry);

        if (v.overflowX > 1) {
          criticalFailures.push(`OVERFLOW ${vp.name} ${route.path}: +${v.overflowX}px`);
        }
        if (v.lang !== 'pt-BR') {
          criticalFailures.push(`LANG ${vp.name} ${route.path}: "${v.lang}"`);
        }
        if (!v.title) {
          criticalFailures.push(`TITLE vazio ${vp.name} ${route.path}`);
        }
        if (!v.hasMain) {
          criticalFailures.push(`SEM <main> ${vp.name} ${route.path}`);
        }
        if (v.zoomDisabled) {
          criticalFailures.push(`ZOOM BLOQUEADO ${vp.name} ${route.path}`);
        }
        if (v.themeColor !== '#0F766E') {
          criticalFailures.push(`THEME-COLOR ${vp.name} ${route.path}: "${v.themeColor}"`);
        }
        if (!route.isStandaloneHtml) {
          if (!/noindex/i.test(v.robots)) {
            criticalFailures.push(`ROBOTS ${vp.name} ${route.path}: "${v.robots}"`);
          }
          if (v.manifestHref !== '/manifest.json') {
            criticalFailures.push(`MANIFEST ${vp.name} ${route.path}: "${v.manifestHref}"`);
          }
        }
        if (m.trackerHits.length > 0) {
          criticalFailures.push(`TRACKER ${vp.name} ${route.path}: ${m.trackerHits.join(', ')}`);
        }
        if (m.runtimeExceptions.length > 0 || m.consoleErrors.length > 0) {
          criticalFailures.push(
            `ERRORS ${vp.name} ${route.path}: runtime=${m.runtimeExceptions.length} console=${m.consoleErrors.length} (${[...m.runtimeExceptions, ...m.consoleErrors].slice(0, 2).join(' | ')})`
          );
        }
        if (v.smallTargetsCount > 0) {
          touchTargetWarnings.push({
            viewport: vp.name,
            route: route.path,
            items: v.smallTargets,
          });
        }
      }
    }

    // Encerrar o servidor HTTP para simular falha real de rede dentro do Service Worker
    killProcessTree(server);
    await sleep(800);
    await cdp.send('Page.navigate', { url: `${BASE_URL}/unidade/rota-inexistente-offline-0307` });
    await sleep(2000);
    const offlineFallbackEval = await cdp.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `
        ({
          title: document.title,
          text: (document.body?.innerText || '').slice(0, 200),
          hasOfflineHeading: /Sem conex[ãa]o com a internet/i.test(document.body?.innerText || ''),
        })
      `,
    });

    if (!httpChecks.manifestOk) criticalFailures.push('HTTP manifest.json inválido');
    if (!httpChecks.robotsOk) criticalFailures.push('HTTP robots.txt inválido');
    if (!httpChecks.swOk) criticalFailures.push('HTTP sw.js headers inválidos');
    if (!httpChecks.offlineOk) criticalFailures.push('HTTP offline.html inválido');
    if (
      !swAuditValue.supported ||
      !swAuditValue.clearShellCacheOk ||
      !swAuditValue.hasControllerAfterReload
    ) {
      criticalFailures.push('SW registro, controller ou CLEAR_SHELL_CACHE falhou');
    }
    if (!offlineFallbackEval.result.value?.hasOfflineHeading) {
      criticalFailures.push('Fallback offline.html não foi servido offline');
    }

    const report = {
      httpChecks,
      swAudit: swAuditValue,
      offlineFallback: offlineFallbackEval.result.value,
      matrixCount: matrix.length,
      overflowRoutes: matrix.filter((x) => x.overflowX > 1).length,
      totalConsoleErrors: matrix.reduce((a, x) => a + x.consoleErrors, 0),
      totalRuntimeErrors: matrix.reduce((a, x) => a + x.runtimeErrors, 0),
      totalTrackerHits: matrix.reduce((a, x) => a + x.trackerHits, 0),
      touchTargetWarnings,
      criticalFailures,
    };

    console.log(JSON.stringify(report, null, 2));
    if (criticalFailures.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (cdp) cdp.close();
    killProcessTree(browser);
    killProcessTree(server);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
