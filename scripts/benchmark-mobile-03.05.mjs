import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const APP_PORT = 3198;
const CDP_PORT = 9338;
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
  throw new Error('Nenhum navegador Chromium/Edge encontrado para executar o benchmark.');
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

function measureChunksSummary() {
  const dir = path.join(process.cwd(), '.next', 'static', 'chunks');
  if (!fs.existsSync(dir)) return { count: 0, totalKb: 0, topChunks: [] };
  const files = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        const size = fs.statSync(full).size;
        files.push({ name: entry.name, kb: Number((size / 1024).toFixed(1)), bytes: size });
      }
    }
  };
  walk(dir);
  files.sort((a, b) => b.bytes - a.bytes);
  const totalBytes = files.reduce((acc, f) => acc + f.bytes, 0);
  return {
    count: files.length,
    totalKb: Number((totalBytes / 1024).toFixed(1)),
    topChunks: files.slice(0, 6).map(({ name, kb }) => ({ name, kb })),
  };
}

function buildSyntheticStorage(role) {
  const nowIso = new Date().toISOString();
  const stake = {
    id: 'stake_bench_0305',
    name: 'Estaca Sintética Bench',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unit = {
    id: 'unit_bench_0305',
    name: 'Ala Sintética Bench',
    active: true,
    stakeId: stake.id,
  };
  const members = Array.from({ length: 40 }, (_, i) => ({
    id: `mem_bench_${String(i + 1).padStart(2, '0')}`,
    unitId: unit.id,
    fullName: `Pessoa Sintética ${String(i + 1).padStart(2, '0')}`,
    gender: i % 2 === 0 ? 'M' : 'F',
    ageRange: '31-45',
    attendanceGroup: i % 2 === 0 ? 'Quórum de élderes' : 'Sociedade de Socorro',
    participatesInAttendance: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
  const unitUser = {
    id: 'usr_bench_unit',
    username: 'unidade_bench',
    role: 'unidade',
    unitId: unit.id,
    stakeId: stake.id,
  };
  const stakeUser = {
    id: 'usr_bench_stake',
    username: 'estaca_bench',
    role: 'estaca',
    stakeId: stake.id,
  };
  const db = {
    users: [unitUser, stakeUser],
    stakes: [stake],
    units: [unit],
    groups: [],
    members,
    sessions: [
      {
        id: 'sess_bench_01',
        unitId: unit.id,
        sessionDate: '2026-12-20',
        visitorsCount: 2,
        status: 'completed',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    records: members.slice(0, 20).map((m, idx) => ({
      id: `rec_bench_${idx}`,
      sessionId: 'sess_bench_01',
      memberId: m.id,
      present: idx % 3 !== 0,
      memberNameSnapshot: m.fullName,
      memberGenderSnapshot: m.gender,
    })),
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
  let requests = [];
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
    if (msg.method === 'Network.responseReceived') {
      const r = msg.params.response;
      requests.push({
        requestId: msg.params.requestId,
        url: r.url,
        status: r.status,
        type: msg.params.type,
        mimeType: r.mimeType,
        encodedBytes: 0,
      });
    } else if (msg.method === 'Network.loadingFinished') {
      const found = requests.find((x) => x.requestId === msg.params.requestId);
      if (found) found.encodedBytes = msg.params.encodedDataLength || 0;
    } else if (msg.method === 'Runtime.exceptionThrown') {
      runtimeExceptions.push(msg.params?.exceptionDetails?.text || 'exception');
    } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
      const url = msg.params.entry.url || '';
      if (url.startsWith(BASE_URL)) {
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
      requests = [];
      consoleErrors = [];
      runtimeExceptions = [];
    },
    getNetworkSummary() {
      const localReqs = requests.filter((r) => r.url.startsWith(BASE_URL));
      const totalBytes = localReqs.reduce((acc, r) => acc + r.encodedBytes, 0);
      const jsBytes = localReqs
        .filter((r) => r.type === 'Script' || (r.mimeType || '').includes('javascript'))
        .reduce((acc, r) => acc + r.encodedBytes, 0);
      const failedCount = localReqs.filter((r) => r.status >= 400).length;
      const authMeCalls = localReqs.filter((r) => r.url.includes('/api/auth/me')).length;
      return {
        reqCount: localReqs.length,
        totalKb: Number((totalBytes / 1024).toFixed(1)),
        jsKb: Number((jsBytes / 1024).toFixed(1)),
        failedCount,
        authMeCalls,
      };
    },
    getErrors() {
      return {
        runtimeExceptions: [...runtimeExceptions],
        consoleErrors: [...consoleErrors],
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

async function run() {
  const modeLabel = process.argv[2] || 'baseline';
  const browserPath = findBrowserPath();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-bench-0305-'));

  const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  const server = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)], {
    stdio: 'ignore',
    env: { ...process.env, NODE_ENV: 'production' },
  });

  let browser;
  let cdp;

  try {
    await waitForHttpReady(`${BASE_URL}/login`, 30000);

    browser = spawn(
      browserPath,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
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
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    // Rede móvel simulada: Fast 3G / Slow 4G (1.6 Mbps down, 750 Kbps up, 150 ms RTT)
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 2 });

    const injectObservers = `
      (() => {
        window.__bench = { fcp: null, lcp: null, cls: 0 };
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.name === 'first-contentful-paint') {
                window.__bench.fcp = entry.startTime;
              }
            }
          }).observe({ type: 'paint', buffered: true });
          new PerformanceObserver((list) => {
            const entries = list.getEntries();
            if (entries.length) {
              window.__bench.lcp = entries[entries.length - 1].startTime;
            }
          }).observe({ type: 'largest-contentful-paint', buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (!entry.hadRecentInput) {
                window.__bench.cls += entry.value;
              }
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {}
      })();
    `;
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: injectObservers });

    const routes = [
      { path: '/login', role: null },
      { path: '/unidade/dashboard', role: 'unidade' },
      { path: '/unidade/membros', role: 'unidade' },
      { path: '/estaca/dashboard', role: 'estaca' },
    ];

    const results = [];

    // Aquecer origem sem throttling para poder gravar localStorage
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await cdp.send('Page.navigate', { url: `${BASE_URL}/login` });
    await sleep(1200);
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });

    for (const route of routes) {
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
      await sleep(5500);

      const perfEval = await cdp.send('Runtime.evaluate', {
        returnByValue: true,
        expression: `
          (() => {
            const nav = performance.getEntriesByType('navigation')[0];
            const res = performance.getEntriesByType('resource').filter((e) => e.name.startsWith(location.origin));
            const jsRes = res.filter((e) => e.initiatorType === 'script' || e.name.endsWith('.js'));
            const encodedResKb = res.reduce((a, e) => a + (e.encodedBodySize || 0), 0) / 1024;
            const decodedJsKb = jsRes.reduce((a, e) => a + (e.decodedBodySize || 0), 0) / 1024;
            const b = window.__bench || { fcp: null, lcp: null, cls: 0 };
            return {
              finalPath: location.pathname,
              fcpMs: b.fcp !== null ? Math.round(b.fcp) : null,
              lcpMs: b.lcp !== null ? Math.round(b.lcp) : null,
              cls: Number((b.cls || 0).toFixed(4)),
              dclMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
              loadMs: nav ? Math.round(nav.loadEventEnd) : null,
              encodedResKb: Number(encodedResKb.toFixed(1)),
              decodedJsKb: Number(decodedJsKb.toFixed(1)),
              scriptReqs: jsRes.length,
            };
          })();
        `,
      });

      const net = cdp.getNetworkSummary();
      const errs = cdp.getErrors();
      results.push({
        route: route.path,
        ...perfEval.result.value,
        ...net,
        runtimeErrors: errs.runtimeExceptions.length,
        consoleErrors: errs.consoleErrors.length,
      });
    }

    const chunks = measureChunksSummary();
    console.log(JSON.stringify({ mode: modeLabel, chunks, results }, null, 2));
  } finally {
    if (cdp) cdp.close();
    killProcessTree(browser);
    killProcessTree(server);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
