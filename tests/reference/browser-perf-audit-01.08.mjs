import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = 3195;
const CDP_PORT = 9341;
const BASE_URL = `http://127.0.0.1:${APP_PORT}`;
const EDGE_PATHS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

const phaseArg = process.argv.find((a) => a.startsWith('--phase='));
const PHASE = phaseArg ? phaseArg.split('=')[1] : 'before';
if (PHASE !== 'before' && PHASE !== 'after') {
  throw new Error(`Invalid --phase=${PHASE}. Expected before or after.`);
}

const REPORT_DIR = path.resolve('docs', 'auditoria', 'perf-01.08');
fs.mkdirSync(REPORT_DIR, { recursive: true });

function findBrowserPath() {
  for (const p of EDGE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium/Edge browser found for performance audit.');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttpReady(url, timeoutMs = 35000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status >= 200 && res.status < 500) return;
    } catch {
      // Server starting
    }
    await sleep(300);
  }
  throw new Error(`Timeout waiting for HTTP server at ${url}`);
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
      // Browser starting
    }
    await sleep(250);
  }
  throw new Error(`Timeout connecting to CDP on port ${port}`);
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
    // Already terminated
  }
}

function collectBundleInventory() {
  const chunksDir = path.resolve('.next', 'static', 'chunks');
  const files = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push({ name: entry.name, size: fs.statSync(full).size });
    }
  }
  walk(chunksDir);
  const jsFiles = files.filter((f) => f.name.endsWith('.js'));
  const cssFiles = files.filter((f) => f.name.endsWith('.css'));
  const jsBytes = jsFiles.reduce((a, b) => a + b.size, 0);
  const cssBytes = cssFiles.reduce((a, b) => a + b.size, 0);
  const totalBytes = files.reduce((a, b) => a + b.size, 0);
  return {
    totalKB: Number((totalBytes / 1024).toFixed(1)),
    jsKB: Number((jsBytes / 1024).toFixed(1)),
    cssKB: Number((cssBytes / 1024).toFixed(1)),
    chunkCount: files.length,
    top5Chunks: files
      .slice()
      .sort((a, b) => b.size - a.size)
      .slice(0, 5)
      .map((f) => ({ name: f.name, kb: Number((f.size / 1024).toFixed(1)) })),
  };
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  let runtimeExceptions = [];
  let consoleErrors = [];
  let serverErrors = [];
  let domContentResolvers = [];

  // Per-navigation transfer tracker
  let reqMeta = new Map();
  let totalBytes = 0;
  let jsBytes = 0;
  let fontBytes = 0;
  let requestCount = 0;

  ws.onmessage = (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Page.domContentEventFired') {
      const resolvers = domContentResolvers;
      domContentResolvers = [];
      resolvers.forEach((fn) => fn());
    } else if (msg.method === 'Network.responseReceived') {
      const r = msg.params?.response;
      const type = msg.params?.type || '';
      const mime = (r?.mimeType || '').toLowerCase();
      const url = r?.url || '';
      reqMeta.set(msg.params.requestId, { type, mime, url });
      requestCount += 1;
      if (r?.status >= 500) {
        serverErrors.push(`${r.status} ${url}`);
      }
    } else if (msg.method === 'Network.loadingFinished') {
      const len = msg.params?.encodedDataLength || 0;
      const meta = reqMeta.get(msg.params.requestId);
      totalBytes += len;
      if (meta) {
        if (meta.type === 'Script' || meta.mime.includes('javascript') || meta.url.endsWith('.js')) {
          jsBytes += len;
        } else if (meta.type === 'Font' || meta.mime.includes('font') || /\.woff2?(\?|$)/i.test(meta.url)) {
          fontBytes += len;
        }
      }
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params?.exceptionDetails;
      runtimeExceptions.push(d?.exception?.description || d?.text || 'Runtime exception');
    } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
      consoleErrors.push(msg.params?.entry?.text || 'Console error');
    }
  };

  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  function send(method, params = {}) {
    const id = nextId++;
    const promise = new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
    });
    ws.send(JSON.stringify({ id, method, params }));
    return promise;
  }

  async function evalInPage(expression) {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          'Runtime.evaluate failure'
      );
    }
    return res.result?.value;
  }

  async function waitFor(predicateExpr, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await evalInPage(`Boolean(${predicateExpr})`)) return;
      await sleep(150);
    }
    throw new Error(`Timeout waiting for DOM condition: ${predicateExpr}`);
  }

  function waitForDomContentLoaded(timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        domContentResolvers = domContentResolvers.filter((fn) => fn !== onFired);
        reject(new Error(`Timeout waiting for Page.domContentEventFired after ${timeoutMs}ms`));
      }, timeoutMs);
      const onFired = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      domContentResolvers.push(onFired);
    });
  }

  return {
    ready,
    send,
    evalInPage,
    waitFor,
    waitForDomContentLoaded,
    resetMetrics() {
      runtimeExceptions = [];
      consoleErrors = [];
      serverErrors = [];
      reqMeta = new Map();
      totalBytes = 0;
      jsBytes = 0;
      fontBytes = 0;
      requestCount = 0;
    },
    getTransfer() {
      return {
        totalTransferKB: Number((totalBytes / 1024).toFixed(1)),
        jsTransferKB: Number((jsBytes / 1024).toFixed(1)),
        fontTransferKB: Number((fontBytes / 1024).toFixed(1)),
        requestCount,
      };
    },
    getErrors() {
      return {
        runtimeExceptions: [...runtimeExceptions],
        consoleErrors: [...consoleErrors],
        serverErrors: [...serverErrors],
      };
    },
    close() {
      try {
        ws.close();
      } catch {
        // Ignore close error
      }
    },
  };
}

function getPastSundays(count) {
  const result = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const todayIso = d.toISOString().slice(0, 10);
  while (d.getDay() !== 0) {
    d.setDate(d.getDate() - 1);
  }
  if (d.toISOString().slice(0, 10) === todayIso) {
    d.setDate(d.getDate() - 7);
  }
  for (let i = 0; i < count; i++) {
    const cur = new Date(d);
    cur.setDate(d.getDate() - i * 7);
    result.push(cur.toISOString().slice(0, 10));
  }
  return result;
}

function buildHighVolumeSyntheticPayload() {
  const nowIso = new Date().toISOString();
  const sundays = getPastSundays(26);
  const stake = {
    id: 'stake_perf',
    name: 'Estaca Sintética Perf',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const units = [1, 2, 3, 4].map((i) => ({
    id: `unit_perf_${i}`,
    name: `Ala Sintética ${i}`,
    active: true,
    stakeId: stake.id,
  }));
  const groups = [
    {
      id: 'grp_perf_1',
      name: 'Grupo Norte Sintético',
      responsibleUnitId: 'unit_perf_1',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'grp_perf_2',
      name: 'Grupo Sul Sintético',
      responsibleUnitId: 'unit_perf_1',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const firstNames = [
    'Ana', 'Bruno', 'Carla', 'Daniel', 'Elena', 'Felipe', 'Gabriela', 'Henrique',
    'Isadora', 'Joao', 'Larissa', 'Marcos', 'Natalia', 'Otavio', 'Paula', 'Rafael',
    'Sofia', 'Tiago', 'Vitoria', 'Lucas',
  ];
  const lastNames = [
    'Almeida', 'Barros', 'Cardoso', 'Duarte', 'Esteves', 'Farias', 'Gomes', 'Lopes',
    'Mendes', 'Nogueira', 'Oliveira', 'Pereira', 'Ribeiro', 'Santos', 'Teixeira',
  ];

  const members = [];
  // 600 members in unit_perf_1
  for (let i = 0; i < 600; i++) {
    const isFemale = i % 2 === 0;
    const fn = firstNames[i % firstNames.length];
    const ln = lastNames[Math.floor(i / firstNames.length) % lastNames.length];
    members.push({
      id: `mem_p1_${String(i + 1).padStart(4, '0')}`,
      unitId: 'unit_perf_1',
      fullName: `${fn} ${ln} ${String(i + 1).padStart(3, '0')}`,
      gender: isFemale ? 'F' : 'M',
      birthYear: 1965 + (i % 45),
      birthMonth: (i % 12) + 1,
      ageRange: i % 4 === 0 ? '18-30' : i % 4 === 1 ? '31-45' : i % 4 === 2 ? '46-60' : '60+',
      attendanceGroup: isFemale ? 'Sociedade de Socorro' : 'Quórum de élderes',
      participatesInAttendance: i % 20 !== 0,
      assignedGroupId: i % 15 === 0 ? 'grp_perf_1' : i % 25 === 0 ? 'grp_perf_2' : undefined,
      isFriendOfChurch: i % 30 === 0,
      memberStatus: i % 30 === 0 ? 'amigo_da_igreja' : i % 18 === 0 ? 'novo_membro' : 'membro',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
  // 100 members across unit_perf_2..4
  for (let i = 0; i < 100; i++) {
    const unitIdx = (i % 3) + 2;
    const isFemale = i % 2 === 0;
    members.push({
      id: `mem_px_${String(i + 1).padStart(3, '0')}`,
      unitId: `unit_perf_${unitIdx}`,
      fullName: `${firstNames[i % firstNames.length]} ${lastNames[i % lastNames.length]} U${unitIdx}`,
      gender: isFemale ? 'F' : 'M',
      birthYear: 1975 + (i % 35),
      birthMonth: (i % 12) + 1,
      ageRange: '31-45',
      attendanceGroup: isFemale ? 'Sociedade de Socorro' : 'Quórum de élderes',
      participatesInAttendance: true,
      memberStatus: 'membro',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const unit1Eligible = members.filter((m) => m.unitId === 'unit_perf_1' && m.participatesInAttendance && !m.isFriendOfChurch);
  const sessions = [];
  const records = [];

  // 52 Sundays for unit_perf_1 (~30,000+ records)
  sundays.forEach((sundayIso, sIdx) => {
    const id = `sess_perf_${String(sIdx).padStart(2, '0')}`;
    sessions.push({
      id,
      unitId: 'unit_perf_1',
      sessionDate: sundayIso,
      visitorsCount: sIdx % 4,
      numericCount: Math.round(unit1Eligible.length * 0.55),
      onlineCount: 5 + (sIdx % 6),
      status: 'completed',
      rosterSnapshot: unit1Eligible.map((m) => m.id),
      identifiedVisitorIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    for (let mIdx = 0; mIdx < unit1Eligible.length; mIdx++) {
      const m = unit1Eligible[mIdx];
      records.push({
        id: `r_${id}_${m.id}`,
        sessionId: id,
        memberId: m.id,
        present: (mIdx + sIdx) % 3 !== 0,
      });
    }
  });

  // 12 sessions across other units (4 per unit)
  for (let uIdx = 2; uIdx <= 4; uIdx++) {
    const uMembers = members.filter((m) => m.unitId === `unit_perf_${uIdx}`);
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const id = `sess_pu${uIdx}_${sIdx}`;
      sessions.push({
        id,
        unitId: `unit_perf_${uIdx}`,
        sessionDate: sundays[sIdx],
        visitorsCount: 1,
        numericCount: Math.round(uMembers.length * 0.6),
        onlineCount: 2,
        status: 'completed',
        rosterSnapshot: uMembers.map((m) => m.id),
        identifiedVisitorIds: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      uMembers.forEach((m, mIdx) => {
        records.push({
          id: `r_${id}_${m.id}`,
          sessionId: id,
          memberId: m.id,
          present: (mIdx + sIdx) % 2 === 0,
          memberNameSnapshot: m.fullName,
          memberGenderSnapshot: m.gender,
          attendanceGroupSnapshot: m.attendanceGroup,
        });
      });
    }
  }

  // 52 sacramental minutes for unit_perf_1
  const atas = sundays.map((sundayIso, sIdx) => ({
    id: `ata_perf_${String(sIdx).padStart(2, '0')}`,
    unitId: 'unit_perf_1',
    unitName: 'Ala Sintética 1',
    date: sundayIso,
    meetingType: 'regular',
    status: 'finalized',
    isFastAndTestimony: sIdx % 4 === 0,
    presiding: 'Líder Sintético Presidindo',
    conducting: 'Líder Sintético Dirigindo',
    announcements: `Anúncio sintético semana ${sIdx + 1}.`,
    openingHymn: '2 - Tal Como um Facho',
    openingPrayer: members[sIdx % 20].fullName,
    sacramentHymn: '104 - Em Memória de Ti',
    closingHymn: '193 - Sou Um Filho de Deus',
    closingPrayer: members[(sIdx + 5) % 20].fullName,
    speakers: [{ name: members[(sIdx + 2) % 20].fullName, topic: 'Fé' }],
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const unitUser = {
    id: 'usr_perf_unit',
    username: 'ala1_perf',
    role: 'unidade',
    unitId: 'unit_perf_1',
    stakeId: stake.id,
  };
  const stakeUser = {
    id: 'usr_perf_stake',
    username: 'estaca_perf',
    role: 'estaca',
    stakeId: stake.id,
  };

  return {
    summary: {
      units: units.length,
      members: members.length,
      unit1Members: 600,
      sessions: sessions.length,
      records: records.length,
      atas: atas.length,
    },
    dbData: {
      _version: 1,
      stakes: [stake],
      units,
      groups,
      members,
      families: [],
      users: [unitUser, stakeUser],
      userAccounts: [
        {
          id: 'acc_perf_unit',
          memberId: members[0].id,
          memberName: members[0].fullName,
          memberUnitId: 'unit_perf_1',
          memberUnitName: 'Ala Sintética 1',
          username: unitUser.username,
          accessArea: 'unidade',
          callingTitle: 'Bispo Sintético',
          stakeId: stake.id,
          unitId: 'unit_perf_1',
          status: 'active',
          createdAt: nowIso,
          activatedAt: nowIso,
          updatedAt: nowIso,
        },
        {
          id: 'acc_perf_stake',
          memberId: members[1].id,
          memberName: members[1].fullName,
          memberUnitId: 'unit_perf_1',
          memberUnitName: 'Ala Sintética 1',
          username: stakeUser.username,
          accessArea: 'estaca',
          callingTitle: 'Presidente da Estaca',
          stakeId: stake.id,
          status: 'active',
          permissions: { accessMode: 'geral', modules: {}, unitFullAccess: true },
          createdAt: nowIso,
          activatedAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      sessions,
      records,
      unitProfiles: units.map((u) => ({ unitId: u.id, unitName: u.name, stakeId: stake.id })),
      unitCallings: [],
      retroactivePermissions: [],
      unitReorganizations: [],
      stakeLeadershipCallings: [],
      stakeSpeakingPrograms: [],
      stakeSpeakingAssignments: [],
      stakeCouncilMeetings: [],
      stakeCouncilSchedules: [],
    },
    atas,
    unitUser,
    stakeUser,
  };
}

async function seedStorageFromFile(cdp, payloadPaths, auth) {
  const dbJson = fs.readFileSync(payloadPaths.db, 'utf8');
  const atasJson = fs.readFileSync(payloadPaths.atas, 'utf8');
  const authJson =
    auth === 'unit' ? fs.readFileSync(payloadPaths.unitUser, 'utf8')
      : auth === 'stake' ? fs.readFileSync(payloadPaths.stakeUser, 'utf8')
      : '';
  await cdp.evalInPage(`(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('contagem_plus_data_v3', ${JSON.stringify(dbJson)});
    localStorage.setItem('contagem_atas_sacramentais', ${JSON.stringify(atasJson)});
    ${authJson ? `localStorage.setItem('auth_user', ${JSON.stringify(authJson)});` : ''}
  })()`);
}

async function run() {
  if (!fs.existsSync(path.resolve('.next'))) {
    throw new Error('.next directory not found. Run npm run build first.');
  }

  const bundle = collectBundleInventory();
  const payload = buildHighVolumeSyntheticPayload();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `contagem-perf-0108-${PHASE}-`));
  const payloadPaths = {
    db: path.join(tmpDir, 'db.json'),
    atas: path.join(tmpDir, 'atas.json'),
    unitUser: path.join(tmpDir, 'unitUser.json'),
    stakeUser: path.join(tmpDir, 'stakeUser.json'),
  };
  const dbJsonStr = JSON.stringify(payload.dbData);
  const atasJsonStr = JSON.stringify(payload.atas);
  payload.summary.dbPayloadKB = Number((Buffer.byteLength(dbJsonStr, 'utf8') / 1024).toFixed(1));
  payload.summary.atasPayloadKB = Number((Buffer.byteLength(atasJsonStr, 'utf8') / 1024).toFixed(1));
  fs.writeFileSync(payloadPaths.db, dbJsonStr);
  fs.writeFileSync(payloadPaths.atas, atasJsonStr);
  fs.writeFileSync(payloadPaths.unitUser, JSON.stringify(payload.unitUser));
  fs.writeFileSync(payloadPaths.stakeUser, JSON.stringify(payload.stakeUser));
  console.log(`[${PHASE}] synthetic dataset:`, payload.summary);

  const serverProc = spawn(
    process.execPath,
    [path.resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)],
    { stdio: 'pipe' }
  );
  let browserProc;
  let cdp;

  const report = {
    phase: PHASE,
    timestamp: new Date().toISOString(),
    profile: 'Mobile 390x844 (dpr=2), CPU throttle 4x, cacheDisabled=true, SW bypassed',
    syntheticDataset: payload.summary,
    bundle,
    routes: [],
    interactions: {},
  };

  try {
    await waitForHttpReady(`${BASE_URL}/login`);
    const browserPath = findBrowserPath();
    const browserProfileDir = path.join(tmpDir, 'browser-profile');
    fs.mkdirSync(browserProfileDir, { recursive: true });
    browserProc = spawn(
      browserPath,
      [
        '--headless=new',
        '--remote-debugging-address=127.0.0.1',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${browserProfileDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        'about:blank',
      ],
      { stdio: 'ignore' }
    );

    const wsUrl = await waitForCdpWebSocket(CDP_PORT);
    cdp = createCdpClient(wsUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setBypassServiceWorker', { bypass: true });
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });

    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        window.__perf0108 = { fcpMs: null, lcpMs: null, cls: 0, longTaskCount: 0, totalBlockingMs: 0 };
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.name === 'first-contentful-paint') {
                window.__perf0108.fcpMs = Math.round(entry.startTime);
              }
            }
          }).observe({ type: 'paint', buffered: true });
        } catch {}
        try {
          new PerformanceObserver((list) => {
            const entries = list.getEntries();
            if (entries.length > 0) {
              window.__perf0108.lcpMs = Math.round(entries[entries.length - 1].startTime);
            }
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        } catch {}
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.hadRecentInput) continue;
              window.__perf0108.cls += entry.value;
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {}
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              window.__perf0108.longTaskCount += 1;
              window.__perf0108.totalBlockingMs += Math.max(0, entry.duration - 50);
            }
          }).observe({ type: 'longtask', buffered: true });
        } catch {}
      })();`,
    });

    // Initial navigation to establish origin for localStorage seeding (before CPU throttle)
    const initDcl = cdp.waitForDomContentLoaded(20000);
    await cdp.send('Page.navigate', { url: `${BASE_URL}/login` });
    await initDcl;
    await sleep(300);

    // Enable 4x CPU throttling (low-end mobile)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    const routeMatrix = [
      { name: 'login', auth: null, path: '/login' },
      { name: 'unidade-dashboard', auth: 'unit', path: '/unidade/dashboard' },
      { name: 'unidade-frequencia', auth: 'unit', path: '/unidade/frequencia' },
      { name: 'unidade-frequencia-form', auth: 'unit', path: '/unidade/frequencia/sess_perf_00' },
      { name: 'unidade-membros', auth: 'unit', path: '/unidade/membros' },
      { name: 'unidade-dados', auth: 'unit', path: '/unidade/dados' },
      { name: 'estaca-inicio', auth: 'stake', path: '/estaca/inicio' },
      { name: 'estaca-dados', auth: 'stake', path: '/estaca/dados' },
    ];

    for (const r of routeMatrix) {
      await seedStorageFromFile(cdp, payloadPaths, r.auth);
      cdp.resetMetrics();

      const t0 = Date.now();
      const dclPromise = cdp.waitForDomContentLoaded(30000);
      await cdp.send('Page.navigate', { url: `${BASE_URL}${r.path}` });
      await dclPromise;
      const domContentLoadedMs = Date.now() - t0;

      try {
        await cdp.waitFor(`document.querySelector('main, form, h1, h2') !== null`, 15000);
      } catch {
        // Fallback cleanly
      }
      await sleep(1600);
      const settledMs = Date.now() - t0;

      const vitals = await cdp.evalInPage(`(() => {
        const p = window.__perf0108 || {};
        return {
          url: location.pathname,
          fcpMs: p.fcpMs ?? null,
          lcpMs: p.lcpMs ?? null,
          cls: Number((p.cls || 0).toFixed(5)),
          longTaskCount: p.longTaskCount || 0,
          totalBlockingMs: Math.round(p.totalBlockingMs || 0),
          fontsStatus: document.fonts ? document.fonts.status : 'unknown',
        };
      })()`);

      const entry = {
        route: r.name,
        path: r.path,
        domContentLoadedMs,
        settledMs,
        ...vitals,
        ...cdp.getTransfer(),
        errors: cdp.getErrors(),
      };
      report.routes.push(entry);
      console.log(
        `[${PHASE}] ${r.path} settled=${settledMs}ms lcp=${entry.lcpMs}ms tbt=${entry.totalBlockingMs}ms js=${entry.jsTransferKB}KB font=${entry.fontTransferKB}KB`
      );
    }

    // Interactive check 1: /unidade/frequencia/sess_perf_00 (10 rapid taps + 6-char search)
    await seedStorageFromFile(cdp, payloadPaths, 'unit');
    const freqDcl = cdp.waitForDomContentLoaded(30000);
    await cdp.send('Page.navigate', { url: `${BASE_URL}/unidade/frequencia/sess_perf_00` });
    await freqDcl;
    await cdp.waitFor(`document.querySelectorAll('[role="checkbox"]').length >= 10`, 20000);
    await sleep(600);

    report.interactions.frequenciaForm = await cdp.evalInPage(`(async () => {
      const waitPaint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const checkboxes = Array.from(document.querySelectorAll('[role="checkbox"]')).slice(0, 10);
      const tapTimes = [];
      for (const cb of checkboxes) {
        const t0 = performance.now();
        cb.click();
        await waitPaint();
        tapTimes.push(performance.now() - t0);
      }
      const input = document.querySelector('#input-search-member-attendance');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      const chars = ['a', 'an', 'ana', 'ana ', 'ana a', 'ana al'];
      const searchTimes = [];
      if (input && setter) {
        for (const val of chars) {
          const t0 = performance.now();
          setter.call(input, val);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          await waitPaint();
          searchTimes.push(performance.now() - t0);
        }
      }
      const avg = (arr) => arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0;
      const max = (arr) => arr.length ? Number(Math.max(...arr).toFixed(1)) : 0;
      return {
        taps: tapTimes.length,
        avgTapMs: avg(tapTimes),
        maxTapMs: max(tapTimes),
        searchSteps: searchTimes.length,
        searchAvgMs: avg(searchTimes),
        searchMaxMs: max(searchTimes),
      };
    })()`);

    // Interactive check 2: /unidade/membros (6-char search across 600 members)
    await seedStorageFromFile(cdp, payloadPaths, 'unit');
    const memDcl = cdp.waitForDomContentLoaded(30000);
    await cdp.send('Page.navigate', { url: `${BASE_URL}/unidade/membros` });
    await memDcl;
    await cdp.waitFor(`document.querySelector('input[placeholder*="Buscar"]') !== null`, 20000);
    await sleep(600);

    report.interactions.membrosList = await cdp.evalInPage(`(async () => {
      const waitPaint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const input = document.querySelector('input[placeholder*="Buscar"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      const chars = ['m', 'ma', 'mar', 'marc', 'marco', 'marcos'];
      const searchTimes = [];
      if (input && setter) {
        for (const val of chars) {
          const t0 = performance.now();
          setter.call(input, val);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          await waitPaint();
          searchTimes.push(performance.now() - t0);
        }
      }
      const avg = (arr) => arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0;
      const max = (arr) => arr.length ? Number(Math.max(...arr).toFixed(1)) : 0;
      return {
        searchSteps: searchTimes.length,
        searchAvgMs: avg(searchTimes),
        searchMaxMs: max(searchTimes),
      };
    })()`);

    const outPath = path.join(REPORT_DIR, `metrics-${PHASE}.json`);
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ phase: PHASE, outPath, bundle: report.bundle, interactions: report.interactions }, null, 2));
  } finally {
    if (cdp) cdp.close();
    killProcessTree(browserProc);
    killProcessTree(serverProc);
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup race
    }
  }
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
