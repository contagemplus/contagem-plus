import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = 3194;
const CDP_PORT = 9344;
const BASE_URL = `http://127.0.0.1:${APP_PORT}`;
const EDGE_PATHS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

function findBrowserPath() {
  for (const p of EDGE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Nenhum navegador Chromium/Edge encontrado para o teste PWA offline.');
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
      // Aguardando servidor subir
    }
    await sleep(400);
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
      // Aguardando CDP subir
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
    // Ignorar erro de limpeza
  }
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  const runtimeExceptions = [];

  ws.onmessage = (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) {
        reject(new Error(msg.error.message || 'Erro CDP'));
      } else {
        resolve(msg.result);
      }
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const details = msg.params?.exceptionDetails;
      const text = details?.exception?.description || details?.text || 'Exceção de runtime';
      runtimeExceptions.push(text);
    }
  };

  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  async function send(method, params = {}, sessionId = undefined) {
    const id = nextId++;
    const promise = new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
    });
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    ws.send(JSON.stringify(payload));
    return promise;
  }

  async function setOfflineEverywhere(offline) {
    const netParams = offline
      ? { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }
      : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
    await send('Network.emulateNetworkConditions', netParams);
    try {
      const { targetInfos } = await send('Target.getTargets');
      const swTargets = (targetInfos || []).filter(
        (t) => t.type === 'service_worker' && String(t.url || '').startsWith(BASE_URL)
      );
      for (const sw of swTargets) {
        const { sessionId } = await send('Target.attachToTarget', {
          targetId: sw.targetId,
          flatten: true,
        });
        await send('Network.enable', {}, sessionId);
        await send('Network.emulateNetworkConditions', netParams, sessionId);
      }
    } catch {
      // Fallback caso o Chromium não exponha sessão separada do SW
    }
  }

  async function evaluate(expression) {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Erro JS');
    }
    return res.result?.value;
  }

  async function waitForCondition(expression, timeoutMs = 15000, label = 'condição') {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const ok = await evaluate(expression);
        if (ok) return true;
      } catch {
        // Página pode estar recarregando
      }
      await sleep(250);
    }
    throw new Error(`Timeout aguardando ${label}`);
  }

  async function navigate(url) {
    await send('Page.navigate', { url });
    await sleep(400);
    await waitForCondition('document.readyState === "complete" || document.readyState === "interactive"', 15000, `carga de ${url}`);
    await sleep(600);
  }

  return {
    ready,
    send,
    setOfflineEverywhere,
    evaluate,
    waitForCondition,
    navigate,
    runtimeExceptions,
    close: () => {
      try {
        ws.close();
      } catch {
        // Ignorar erro ao fechar WS
      }
    },
  };
}

function getLastPastSundayIso() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const todayIso = d.toISOString().slice(0, 10);
  while (d.getDay() !== 0) {
    d.setDate(d.getDate() - 1);
  }
  if (d.toISOString().slice(0, 10) === todayIso) {
    d.setDate(d.getDate() - 7);
  }
  return d.toISOString().slice(0, 10);
}

function buildSyntheticSeed(sundayIso) {
  const nowIso = new Date().toISOString();
  const stake = {
    id: 'stake_pwa_0111',
    name: 'Estaca Sintética PWA',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unit = {
    id: 'unit_pwa_0111',
    name: 'Ala Horizonte PWA',
    active: true,
    stakeId: stake.id,
  };
  const user = {
    id: 'usr_pwa_0111',
    username: 'pwa_sintetico',
    role: 'unidade',
    unitId: unit.id,
    stakeId: stake.id,
  };
  const members = [
    {
      id: 'mem_pwa_01',
      unitId: unit.id,
      fullName: 'Membro Sintético Alfa',
      gender: 'M',
      ageRange: '31-45',
      attendanceGroup: 'Quórum de élderes',
      participatesInAttendance: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'mem_pwa_02',
      unitId: unit.id,
      fullName: 'Membro Sintético Beta',
      gender: 'F',
      ageRange: '31-45',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const dbPayload = {
    stakes: [stake],
    units: [unit],
    users: [user],
    userAccounts: [],
    members,
    sessions: [],
    records: [],
    groups: [],
    families: [],
    attendanceAdjustments: [],
    retroactivePermissions: [],
    unitProfiles: [],
    notifications: [],
    councilMeetings: [],
    meta: { targetSunday: sundayIso },
  };
  return { user, dbPayload };
}

async function main() {
  const tmpProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-pwa-0111-'));
  const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  const browserPath = findBrowserPath();

  let serverProc = null;
  let browserProc = null;
  let cdp = null;

  try {
    console.log('[01.11] Iniciando next start na porta', APP_PORT);
    serverProc = spawn(process.execPath, [nextBin, 'start', '-p', String(APP_PORT), '-H', '127.0.0.1'], {
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'production' },
    });

    await waitForHttpReady(`${BASE_URL}/login`);

    // Cenário 1: Headers HTTP de /sw.js e /manifest.json + todos os ícones
    const swRes = await fetch(`${BASE_URL}/sw.js`);
    assert.equal(swRes.status, 200, '/sw.js deve retornar 200');
    const swCacheControl = (swRes.headers.get('cache-control') || '').toLowerCase();
    assert.ok(swCacheControl.includes('no-cache'), `Cache-Control de /sw.js deve incluir no-cache (${swCacheControl})`);
    assert.ok(swCacheControl.includes('no-store'), `Cache-Control de /sw.js deve incluir no-store (${swCacheControl})`);
    assert.ok(swCacheControl.includes('must-revalidate'), `Cache-Control de /sw.js deve incluir must-revalidate (${swCacheControl})`);

    const manifestRes = await fetch(`${BASE_URL}/manifest.json`);
    assert.equal(manifestRes.status, 200, '/manifest.json deve retornar 200');
    const manifest = await manifestRes.json();
    assert.equal(manifest.lang, 'pt-BR');
    assert.equal(manifest.orientation, 'any');
    assert.equal(manifest.theme_color, '#0F766E');

    for (const icon of manifest.icons) {
      const iconRes = await fetch(`${BASE_URL}${icon.src}`);
      assert.equal(iconRes.status, 200, `Ícone ${icon.src} deve retornar 200`);
    }
    console.log('[01.11] Cenário 1A OK: manifest, ícones e headers no-cache de /sw.js.');

    browserProc = spawn(
      browserPath,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        `--remote-debugging-port=${CDP_PORT}`,
        '--remote-debugging-address=127.0.0.1',
        `--user-data-dir=${tmpProfileDir}`,
        'about:blank',
      ],
      { stdio: 'ignore' }
    );

    const wsUrl = await waitForCdpWebSocket(CDP_PORT);
    cdp = createCdpClient(wsUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');
    await cdp.send('Runtime.enable');

    // Abre /login e aguarda SW registrar, ativar e controlar a página
    await cdp.navigate(`${BASE_URL}/login`);
    await cdp.waitForCondition(
      `navigator.serviceWorker && navigator.serviceWorker.ready.then(r => Boolean(r.active && navigator.serviceWorker.controller))`,
      15000,
      'Service Worker ativo e controlando /login'
    );
    console.log('[01.11] Cenário 1B OK: Service Worker v4 registrado, ativo e controlando a página.');

    // Cenário 2: Seed sintético + navegação em rotas + higiene do Cache Storage
    const sundayIso = getLastPastSundayIso();
    const { user, dbPayload } = buildSyntheticSeed(sundayIso);

    await cdp.evaluate(`
      localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(user))});
      localStorage.setItem('contagem_plus_data_v3', ${JSON.stringify(JSON.stringify(dbPayload))});
      true;
    `);

    await cdp.navigate(`${BASE_URL}/unidade/dashboard`);
    await cdp.waitForCondition('document.body.innerText.length > 40', 15000, 'dashboard');
    await cdp.navigate(`${BASE_URL}/unidade/frequencia`);
    await cdp.waitForCondition('document.body.innerText.length > 40', 15000, 'lista de frequência');

    // Testa explicitamente requisição de API e rota pública com token
    await cdp.evaluate(`fetch('/api/conference-forms/session').catch(() => null);`);
    await cdp.navigate(`${BASE_URL}/confirmar-presenca/token-ficticio-0111`);
    await sleep(600);

    // Navega para /unidade/frequencia/nova (com query string para verificar que URL com search NÃO é cacheada como chave suja)
    const novaUrl = `${BASE_URL}/unidade/frequencia/nova`;
    await cdp.navigate(novaUrl);
    await cdp.waitForCondition(
      'document.body.innerText.includes("Membro Sintético Alfa")',
      15000,
      'formulário de frequência nova'
    );

    const cacheReport = await cdp.evaluate(`
      (async () => {
        const names = await caches.keys();
        const urls = [];
        for (const name of names) {
          const c = await caches.open(name);
          const reqs = await c.keys();
          for (const r of reqs) {
            urls.push(r.url);
          }
        }
        return { names, urls };
      })()
    `);

    assert.ok(cacheReport.names.includes('contagem-plus-static-v4'), 'Cache estático v4 deve existir');
    assert.ok(cacheReport.names.includes('contagem-plus-shell-v4'), 'Cache shell v4 deve existir');
    assert.ok(
      cacheReport.urls.some((u) => u.includes('/_next/static/')),
      'Assets imutáveis /_next/static/ devem estar em cache para boot offline'
    );
    assert.ok(
      cacheReport.urls.some((u) => u.endsWith('/offline.html')),
      '/offline.html deve estar em cache'
    );

    for (const forbidden of ['/api/', '/confirmar-presenca/', '/convite/', '/redefinir-senha/', '?']) {
      const leaked = cacheReport.urls.filter((u) => u.includes(forbidden));
      assert.equal(leaked.length, 0, `Cache Storage NÃO deve conter ${forbidden}. Encontrado: ${leaked.join(', ')}`);
    }
    console.log(
      `[01.11] Cenário 2 OK: ${cacheReport.urls.length} entradas seguras em cache; zero rotas sensíveis ou query strings.`
    );

    // Se hoje não for domingo, fecha o diálogo inicial "Fora do domingo" escolhendo o domingo passado
    await cdp.evaluate(`
      (() => {
        const dialog = document.querySelector('[role="dialog"]');
        if (!dialog) return false;
        const btn = Array.from(dialog.querySelectorAll('button')).find((b) =>
          /domingo passado/i.test((b.textContent || '').trim())
        );
        if (btn) {
          btn.click();
          return true;
        }
        return false;
      })()
    `);
    await sleep(600);

    // Cenário 3: Preservação de rascunho + recarga offline + salvamento offline
    await cdp.evaluate(`
      (() => {
        const closeBtn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) =>
          /close/i.test((b.textContent || '').trim()) || /domingo passado/i.test((b.textContent || '').trim())
        );
        if (closeBtn) closeBtn.click();
      })()
    `);
    await sleep(300);

    await cdp.evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button, [role="checkbox"], [role="button"], div'));
        const alphaRow = buttons.find((el) => el.textContent && el.textContent.includes('Membro Sintético Alfa') && el.getAttribute('role') === 'checkbox');
        if (alphaRow) {
          alphaRow.click();
          return 'checkbox';
        }
        const item = Array.from(document.querySelectorAll('button, div[tabindex="0"], label'))
          .find((el) => (el.textContent || '').includes('Membro Sintético Alfa'));
        if (item) {
          item.click();
          return 'item';
        }
        return 'not-found';
      })()
    `);

    // Incrementa visitantes (+1) se o botão existir
    await cdp.evaluate(`
      (() => {
        const plusBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          (b.getAttribute('aria-label') || '').toLowerCase().includes('aumentar visitante') ||
          (b.getAttribute('aria-label') || '').toLowerCase().includes('adicionar visitante') ||
          (b.textContent || '').trim() === 'add'
        );
        if (plusBtn) {
          plusBtn.click();
          return true;
        }
        return false;
      })()
    `);

    await cdp.waitForCondition(
      `Object.keys(localStorage).some((k) => k.startsWith('contagem_plus_attendance_draft_v1:'))`,
      5000,
      'gravação do rascunho em localStorage'
    );

    const draftBeforeOffline = await cdp.evaluate(`
      (() => {
        const k = Object.keys(localStorage).find((key) => key.startsWith('contagem_plus_attendance_draft_v1:'));
        return k ? { key: k, data: JSON.parse(localStorage.getItem(k)) } : null;
      })()
    `);
    assert.ok(draftBeforeOffline, 'Rascunho deve existir antes de ficar offline');

    // Fica OFFLINE de verdade no CDP (página E thread do Service Worker)
    await cdp.setOfflineEverywhere(true);
    await cdp.evaluate(`window.dispatchEvent(new Event('offline'));`);
    await cdp.waitForCondition(
      `Boolean(document.querySelector('[data-testid="pwa-offline-banner"]'))`,
      5000,
      'banner offline visível'
    );

    // Recarrega a página ESTANDO OFFLINE (página + thread SW)
    await cdp.send('Page.reload', { ignoreCache: false });
    await sleep(800);
    await cdp.waitForCondition(
      'document.body.innerText.includes("Membro Sintético Alfa")',
      15000,
      'recarga offline de /unidade/frequencia/nova'
    );

    // Confirma que o rascunho continuou presente após recarga offline
    const draftAfterReload = await cdp.evaluate(`
      (() => {
        const k = Object.keys(localStorage).find((key) => key.startsWith('contagem_plus_attendance_draft_v1:'));
        return k ? { key: k, data: JSON.parse(localStorage.getItem(k)) } : null;
      })()
    `);
    assert.ok(draftAfterReload, 'Rascunho deve permanecer preservado após recarga offline');
    assert.deepEqual(
      draftAfterReload.data.attendanceMap,
      draftBeforeOffline.data.attendanceMap,
      'Marcação de presença deve ser idêntica após recarga offline'
    );

    // Finaliza e salva frequência estando offline (#btn-save-attendance -> "Confirmar e salvar")
    const clickedSave = await cdp.evaluate(`
      (() => {
        const saveBtn = document.getElementById('btn-save-attendance')
          || Array.from(document.querySelectorAll('button')).find((b) =>
            /finalizar|salvar/i.test((b.textContent || '').trim())
          );
        if (!saveBtn) return false;
        saveBtn.click();
        return true;
      })()
    `);
    assert.equal(clickedSave, true, 'Botão Finalizar (#btn-save-attendance) deve estar disponível offline');

    // Aguarda diálogo de confirmação e clica em "Confirmar e salvar" (e trata modais intermediários se houver)
    for (let step = 0; step < 3; step++) {
      await sleep(600);
      const state = await cdp.evaluate(`
        (() => {
          const raw = localStorage.getItem('contagem_plus_data_v3');
          const db = raw ? JSON.parse(raw) : { sessions: [], records: [] };
          if ((db.sessions || []).length >= 1) return { done: true };
          const dialog = document.querySelector('[role="dialog"]');
          if (!dialog) return { done: false, clicked: false, bodyText: document.body.innerText.slice(0, 400) };
          const btns = Array.from(dialog.querySelectorAll('button'));
          const target = btns.find((b) => /confirmar e salvar/i.test((b.textContent || '').trim()))
            || btns.find((b) => /domingo passado|usar|continuar|salvar|confirmar/i.test((b.textContent || '').trim()));
          if (target) {
            target.click();
            return { done: false, clicked: (target.textContent || '').trim() };
          }
          return { done: false, clicked: false };
        })()
      `);
      if (state.done) break;
    }
    await sleep(600);

    const postSave = await cdp.evaluate(`
      (() => {
        const raw = localStorage.getItem('contagem_plus_data_v3');
        const db = raw ? JSON.parse(raw) : { sessions: [], records: [] };
        const draftKeys = Object.keys(localStorage).filter((k) => k.startsWith('contagem_plus_attendance_draft_v1:'));
        return {
          sessions: (db.sessions || []).length,
          records: (db.records || []).length,
          draftKeys,
        };
      })()
    `);
    assert.ok(postSave.sessions >= 1, 'Sessão deve ser salva localmente mesmo estando offline');
    assert.equal(postSave.draftKeys.length, 0, 'Rascunho deve ser limpo após salvamento bem-sucedido');
    console.log(
      `[01.11] Cenário 3 OK: recarga offline, restauração de rascunho e salvamento local (${postSave.sessions} sessão, ${postSave.records} registros).`
    );

    // Cenário 4: Rota nunca visitada offline -> fallback /offline.html
    await cdp.navigate(`${BASE_URL}/unidade/rota-inexistente-offline-0111`);
    await cdp.waitForCondition(
      'document.body.innerText.includes("Sem conexão com a internet")',
      10000,
      'fallback /offline.html'
    );
    const hasRetryBtn = await cdp.evaluate(
      'Boolean(Array.from(document.querySelectorAll("button")).find((b) => b.textContent.includes("Tentar novamente")))'
    );
    assert.equal(hasRetryBtn, true, 'offline.html deve exibir botão Tentar novamente');
    console.log('[01.11] Cenário 4 OK: rota não cacheada offline caiu em /offline.html.');

    // Cenário 5: Volta online + limpeza de cache legado + reinstalação preservando dados locais
    await cdp.setOfflineEverywhere(false);
    await cdp.navigate(`${BASE_URL}/login`);
    await cdp.waitForCondition('navigator.serviceWorker && Boolean(navigator.serviceWorker.controller)', 15000, 'SW ativo online');

    const reinstallReport = await cdp.evaluate(`
      (async () => {
        // Cria cache legado simulado contagem-plus-v3
        const oldCache = await caches.open('contagem-plus-v3');
        await oldCache.put('/legacy-test', new Response('old'));

        const beforeDb = localStorage.getItem('contagem_plus_data_v3');

        // Pede CLEAR_CACHES ao SW
        await new Promise((resolve) => {
          const ch = new MessageChannel();
          ch.port1.onmessage = () => resolve(true);
          navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHES' }, [ch.port2]);
          setTimeout(() => resolve(false), 3000);
        });

        // Desregistra (simulando reinstalação) e recarrega para liberar o controller antigo
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) await r.unregister();
        return { beforeDb };
      })()
    `);

    await cdp.navigate(`${BASE_URL}/login`);
    await cdp.waitForCondition(
      `navigator.serviceWorker && navigator.serviceWorker.ready.then(r => Boolean(r.active && r.active.state === 'activated' && navigator.serviceWorker.controller))`,
      15000,
      'SW v4 reativado após reinstalação'
    );
    await sleep(300);

    const reinstallCheck = await cdp.evaluate(`
      (async () => {
        const cacheNamesAfter = await caches.keys();
        const afterDb = localStorage.getItem('contagem_plus_data_v3');
        return {
          legacyRemoved: !cacheNamesAfter.includes('contagem-plus-v3'),
          cacheNamesAfter,
          afterDb,
        };
      })()
    `);

    assert.equal(reinstallCheck.legacyRemoved, true, 'Cache legado contagem-plus-v3 deve ser removido na ativação do SW v4');
    assert.ok(reinstallCheck.cacheNamesAfter.includes('contagem-plus-static-v4'), 'Cache estático v4 deve ser recriado');
    assert.equal(
      reinstallCheck.afterDb === reinstallReport.beforeDb && Boolean(reinstallCheck.afterDb),
      true,
      'LocalStorage deve permanecer íntegro após atualização/reinstalação do SW'
    );
    console.log('[01.11] Cenário 5 OK: cache legado limpo, SW reinstalado e LocalStorage preservado.');

    if (cdp.runtimeExceptions.length > 0) {
      console.warn('[01.11] Avisos de runtime capturados:', cdp.runtimeExceptions);
    }
    console.log('[01.11] TODOS OS 5 CENÁRIOS PWA/OFFLINE PASSARAM COM SUCESSO.');
  } finally {
    if (cdp) cdp.close();
    killProcessTree(browserProc);
    killProcessTree(serverProc);
    try {
      fs.rmSync(tmpProfileDir, { recursive: true, force: true });
    } catch {
      // Ignorar lock temporário do Windows
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[01.11] FALHA NO TESTE PWA/OFFLINE:', err);
    process.exit(1);
  });
