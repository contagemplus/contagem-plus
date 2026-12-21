import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = 3196;
const CDP_PORT = 9336;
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

const REPORT_DIR = path.resolve('docs', 'auditoria', 'estados-01.07');
fs.mkdirSync(REPORT_DIR, { recursive: true });

function findBrowserPath() {
  for (const p of EDGE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium/Edge browser found for states/CLS audit.');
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

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  let runtimeExceptions = [];
  let consoleErrors = [];
  let serverErrors = [];
  let domContentResolvers = [];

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
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params?.exceptionDetails;
      runtimeExceptions.push(d?.exception?.description || d?.text || 'Runtime exception');
    } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
      consoleErrors.push(msg.params?.entry?.text || 'Console error');
    } else if (msg.method === 'Network.responseReceived' && msg.params?.response?.status >= 500) {
      serverErrors.push(`${msg.params.response.status} ${msg.params.response.url}`);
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

  async function navigateAndSettle(url, { slowWaitMs = 1800, fontWaitMs = 4000 } = {}) {
    const domContentPromise = waitForDomContentLoaded(30000);
    await send('Page.navigate', { url });
    await domContentPromise;
    try {
      await waitFor(`document.querySelector('main, form, h1, h2') !== null`, 12000);
    } catch {
      // Fallback cleanly for 404/empty views without standard landmark tags
    }
    try {
      await evalInPage(
        `Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, ${fontWaitMs}))])`
      );
    } catch {
      // Font API unavailable or interrupted by redirect
    }
    await sleep(slowWaitMs);
  }

  return {
    ready,
    send,
    evalInPage,
    waitFor,
    waitForDomContentLoaded,
    navigateAndSettle,
    clearErrors() {
      runtimeExceptions = [];
      consoleErrors = [];
      serverErrors = [];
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

function buildSyntheticPayload() {
  const nowIso = new Date().toISOString();
  const sundays = getPastSundays(6);
  const stake = {
    id: 'stake_0107',
    name: 'Estaca Sintética 0107',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unit1 = { id: 'unit_0107_1', name: 'Ala Horizonte Sintética', active: true, stakeId: stake.id };
  const unit2 = { id: 'unit_0107_2', name: 'Ala Aurora Sintética', active: true, stakeId: stake.id };
  const group1 = {
    id: 'grp_0107_1',
    name: 'Grupo Serra Sintético',
    responsibleUnitId: unit1.id,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const firstNames = [
    'Ana', 'Bruno', 'Carla', 'Daniel', 'Elena', 'Felipe',
    'Gabriela', 'Henrique', 'Isadora', 'Joao', 'Larissa', 'Marcos',
  ];
  const lastNames = ['Almeida', 'Barros', 'Cardoso', 'Duarte', 'Esteves', 'Farias'];

  const members = firstNames.map((fn, idx) => {
    const isFemale = idx % 2 === 0;
    return {
      id: `mem_0107_${String(idx + 1).padStart(2, '0')}`,
      unitId: idx < 10 ? unit1.id : unit2.id,
      fullName: `${fn} ${lastNames[idx % lastNames.length]} Sintético`,
      gender: isFemale ? 'F' : 'M',
      birthYear: 1982 + (idx % 28),
      birthMonth: (idx % 12) + 1,
      ageRange: idx % 4 === 0 ? '18-30' : '31-45',
      attendanceGroup: isFemale ? 'Sociedade de Socorro' : 'Quórum de élderes',
      participatesInAttendance: true,
      assignedGroupId: idx === 1 ? group1.id : undefined,
      memberStatus: 'membro',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });

  const unit1Members = members.filter((m) => m.unitId === unit1.id);
  const sessions = [];
  const records = [];

  sundays.forEach((sundayIso, sIdx) => {
    const id = sIdx === 0 ? 'sess_0107_01' : `sess_0107_hist_${sIdx}`;
    sessions.push({
      id,
      unitId: unit1.id,
      sessionDate: sundayIso,
      visitorsCount: sIdx === 0 ? 2 : 1,
      numericCount: sIdx === 0 ? 10 : 0,
      onlineCount: sIdx === 0 ? 2 : 0,
      status: 'completed',
      rosterSnapshot: unit1Members.map((m) => m.id),
      identifiedVisitorIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    unit1Members.forEach((m, mIdx) => {
      records.push({
        id: `rec_${id}_${m.id}`,
        sessionId: id,
        memberId: m.id,
        present: mIdx % 3 !== sIdx % 3,
        memberNameSnapshot: m.fullName,
        memberGenderSnapshot: m.gender,
        attendanceGroupSnapshot: m.attendanceGroup,
      });
    });
  });

  const unitUser = {
    id: 'usr_0107_unit',
    username: 'horizonte_0107',
    role: 'unidade',
    unitId: unit1.id,
    stakeId: stake.id,
  };
  const stakeUser = {
    id: 'usr_0107_stake',
    username: 'estaca_0107',
    role: 'estaca',
    stakeId: stake.id,
  };
  const userAccounts = [
    {
      id: 'acc_0107_unit',
      memberId: members[0].id,
      memberName: members[0].fullName,
      memberUnitId: unit1.id,
      memberUnitName: unit1.name,
      username: unitUser.username,
      accessArea: 'unidade',
      callingTitle: 'Bispo Sintético',
      stakeId: stake.id,
      unitId: unit1.id,
      status: 'active',
      createdAt: nowIso,
      activatedAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'acc_0107_stake',
      memberId: members[1].id,
      memberName: members[1].fullName,
      memberUnitId: unit1.id,
      memberUnitName: unit1.name,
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
  ];

  const ata = {
    id: 'ata_0107_01',
    unitId: unit1.id,
    unitName: unit1.name,
    date: sundays[0],
    meetingType: 'regular',
    status: 'finalized',
    isFastAndTestimony: false,
    presiding: 'Líder Sintético Presidindo',
    conducting: 'Líder Sintético Dirigindo',
    announcements: 'Anúncio sintético para auditoria CLS.',
    openingHymn: '2 - Tal Como um Facho',
    openingPrayer: members[0].fullName,
    sacramentHymn: '104 - Em Memória de Ti',
    closingHymn: '193 - Sou Um Filho de Deus',
    closingPrayer: members[1].fullName,
    speakers: [{ name: 'Orador Sintético', topic: 'Fé' }],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    dbData: {
      _version: 1,
      stakes: [stake],
      units: [unit1, unit2],
      groups: [group1],
      members,
      families: [],
      users: [unitUser, stakeUser],
      userAccounts,
      sessions,
      records,
      unitProfiles: [{ unitId: unit1.id, unitName: unit1.name, stakeId: stake.id }],
      unitCallings: [],
      retroactivePermissions: [],
      unitReorganizations: [],
      stakeLeadershipCallings: [],
      stakeSpeakingPrograms: [],
      stakeSpeakingAssignments: [],
      stakeCouncilMeetings: [],
      stakeCouncilSchedules: [],
    },
    atas: [ata],
    unitUser,
    stakeUser,
  };
}

async function seedStorage(cdp, payload, auth) {
  await cdp.evalInPage(`(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('contagem_plus_data_v3', ${JSON.stringify(JSON.stringify(payload.dbData))});
    localStorage.setItem('contagem_atas_sacramentais', ${JSON.stringify(JSON.stringify(payload.atas))});
    ${auth === 'unit' ? `localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(payload.unitUser))});` : ''}
    ${auth === 'stake' ? `localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(payload.stakeUser))});` : ''}
  })()`);
}

async function run() {
  if (!fs.existsSync(path.resolve('.next'))) {
    throw new Error('.next directory not found. Run npm run build first.');
  }

  const serverProc = spawn(
    process.execPath,
    [path.resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)],
    { stdio: 'pipe' }
  );
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `contagem-cls-0107-${PHASE}-`));
  let browserProc;
  let cdp;

  const report = {
    phase: PHASE,
    timestamp: new Date().toISOString(),
    networkProfile: 'Slow 4G (latency=150ms, down=204800B/s, up=93750B/s, cacheDisabled=true)',
    clsRoutes: [],
    missingStateChecks: [],
    reducedMotionCheck: {},
    doubleClickCheck: {},
  };

  try {
    await waitForHttpReady(`${BASE_URL}/login`);
    const browserPath = findBrowserPath();
    browserProc = spawn(
      browserPath,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${tmpDir}`,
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

    // Install layout-shift observer before every navigation
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        window.__cls0107 = { total: 0, shifts: [] };
        try {
          const po = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.hadRecentInput) continue;
              window.__cls0107.total += entry.value;
              const sources = (entry.sources || []).slice(0, 3).map((s) => {
                const n = s.node;
                if (!n) return '(detached)';
                const tag = (n.tagName || '').toLowerCase();
                const cls = typeof n.className === 'string' ? n.className.split(/\\s+/).slice(0, 3).join('.') : '';
                return tag + (n.id ? '#' + n.id : '') + (cls ? '.' + cls : '');
              });
              window.__cls0107.shifts.push({
                value: Number(entry.value.toFixed(5)),
                startTime: Math.round(entry.startTime),
                sources,
              });
            }
          });
          po.observe({ type: 'layout-shift', buffered: true });
        } catch (e) {
          window.__cls0107.error = String(e);
        }
      })();`,
    });

    const payload = buildSyntheticPayload();

    // Seed once on /login before enabling slow network
    await cdp.navigateAndSettle(`${BASE_URL}/login`, { slowWaitMs: 300, fontWaitMs: 1500 });

    // Enable cache disabled + Chrome DevTools Slow 4G emulation (~1.6 Mbps down, 750 kbps up, 150ms RTT)
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 204800,
      uploadThroughput: 93750,
    });

    const viewports = [
      { name: '390x844', width: 390, height: 844, mobile: true },
      { name: '1280x800', width: 1280, height: 800, mobile: false },
    ];

    const routeMatrix = [
      { name: 'login', auth: null, path: '/login' },
      { name: 'unidade-dashboard', auth: 'unit', path: '/unidade/dashboard' },
      { name: 'unidade-frequencia', auth: 'unit', path: '/unidade/frequencia' },
      { name: 'unidade-frequencia-form', auth: 'unit', path: '/unidade/frequencia/sess_0107_01' },
      { name: 'unidade-frequencia-detalhes', auth: 'unit', path: '/unidade/frequencia/sess_0107_01/detalhes' },
      { name: 'unidade-membros', auth: 'unit', path: '/unidade/membros' },
      { name: 'unidade-atas', auth: 'unit', path: '/unidade/atas' },
      { name: 'estaca-inicio', auth: 'stake', path: '/estaca/inicio' },
      { name: 'estaca-dados', auth: 'stake', path: '/estaca/dados' },
    ];

    for (const r of routeMatrix) {
      for (const vp of viewports) {
        await seedStorage(cdp, payload, r.auth);
        cdp.clearErrors();
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.mobile ? 2 : 1,
          mobile: vp.mobile,
        });
        const t0 = Date.now();
        await cdp.navigateAndSettle(`${BASE_URL}${r.path}`, { slowWaitMs: 1800, fontWaitMs: 4000 });
        console.log(`[${PHASE}] ${r.path} (${vp.name}) settled in ${Date.now() - t0}ms`);

        const data = await cdp.evalInPage(`(() => {
          const tracker = window.__cls0107 || { total: 0, shifts: [] };
          const spinners = document.querySelectorAll('.animate-spin').length;
          const rawPulse = Array.from(document.querySelectorAll('.animate-pulse')).filter(
            (el) => !el.classList.contains('t-skel-pulse')
          ).length;
          return {
            url: location.pathname,
            readyState: document.readyState,
            fontsStatus: document.fonts ? document.fonts.status : 'unknown',
            cls: Number(tracker.total.toFixed(5)),
            shiftCount: tracker.shifts.length,
            topShifts: tracker.shifts.slice().sort((a, b) => b.value - a.value).slice(0, 3),
            spinners,
            rawPulse,
          };
        })()`);

        report.clsRoutes.push({
          route: r.name,
          path: r.path,
          viewport: vp.name,
          ...data,
          errors: cdp.getErrors(),
        });
      }
    }

    // Disable network throttling for deterministic state checks
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });

    // Missing / non-existent resource checks
    const missingChecks = [
      {
        name: 'frequencia-detalhes-inexistente',
        auth: 'unit',
        path: '/unidade/frequencia/inexistente_0107/detalhes',
        isNotFoundPage: false,
      },
      {
        name: 'unidade-estaca-inexistente',
        auth: 'stake',
        path: '/estaca/gestao/unidades/inexistente_0107',
        isNotFoundPage: false,
      },
      {
        name: 'conferencia-confirmacoes-inexistente',
        auth: 'stake',
        path: '/estaca/sumo/conferencias/inexistente_0107/confirmacoes',
        isNotFoundPage: false,
      },
      {
        name: 'reuniao-sumo-inexistente',
        auth: 'stake',
        path: '/estaca/sumo/reunioes/inexistente_0107',
        isNotFoundPage: false,
      },
      {
        name: 'rota-404-inexistente',
        auth: null,
        path: '/rota-inexistente-0107',
        isNotFoundPage: true,
      },
    ];

    for (const mc of missingChecks) {
      await seedStorage(cdp, payload, mc.auth);
      cdp.clearErrors();
      await cdp.navigateAndSettle(`${BASE_URL}${mc.path}`, { slowWaitMs: 1600, fontWaitMs: 2000 });

      const state = await cdp.evalInPage(`(() => {
        const text = (document.body.innerText || '').trim();
        const stuckLoading = /\\bCarregando\\b/i.test(text);
        const spinners = document.querySelectorAll('.animate-spin').length;
        const buttonsOrLinks = Array.from(document.querySelectorAll('a, button')).map((el) => {
          const r = el.getBoundingClientRect();
          return {
            text: (el.innerText || '').trim().slice(0, 60),
            href: el.getAttribute('href') || '',
            h: Math.round(r.height),
          };
        }).filter((b) => b.h > 0);
        const backAction = buttonsOrLinks.find((b) => /voltar|início|inicio|retornar/i.test(b.text));
        return {
          finalPath: location.pathname,
          excerpt: text.replace(/\\s+/g, ' ').slice(0, 180),
          stuckLoading,
          spinners,
          hasBackAction: Boolean(backAction),
          backActionHeight: backAction ? backAction.h : null,
          backActionText: backAction ? backAction.text : null,
        };
      })()`);

      report.missingStateChecks.push({
        name: mc.name,
        path: mc.path,
        ...state,
        errors: cdp.getErrors(),
      });
    }

    // Reduced motion check on injected synthetic loader nodes (tests CSS rules loaded by app)
    await cdp.navigateAndSettle(`${BASE_URL}/login`, { slowWaitMs: 300, fontWaitMs: 1000 });
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await sleep(200);
    report.reducedMotionCheck = await cdp.evalInPage(`(() => {
      const skel = document.createElement('div');
      skel.className = 't-skel-pulse';
      const matrix = document.createElement('div');
      matrix.className = 't-matrix';
      const dot = document.createElement('i');
      matrix.appendChild(dot);
      document.body.appendChild(skel);
      document.body.appendChild(matrix);
      const skelAnim = getComputedStyle(skel).animationName;
      const dotAnim = getComputedStyle(dot).animationName;
      skel.remove();
      matrix.remove();
      return {
        prefersReducedMotionMatched: matchMedia('(prefers-reduced-motion: reduce)').matches,
        skelPulseAnimationName: skelAnim,
        matrixDotAnimationName: dotAnim,
      };
    })()`);
    await cdp.send('Emulation.setEmulatedMedia', { features: [] });

    // Double-click protection check on /unidade/frequencia/sess_0107_01
    await seedStorage(cdp, payload, 'unit');
    await cdp.navigateAndSettle(`${BASE_URL}/unidade/frequencia/sess_0107_01`, { slowWaitMs: 1200, fontWaitMs: 1500 });
    report.doubleClickCheck = await cdp.evalInPage(`(async () => {
      const beforeRaw = JSON.parse(localStorage.getItem('contagem_plus_data_v3') || '{}');
      const beforeRecords = (beforeRaw.records || []).length;
      const beforeSessions = (beforeRaw.sessions || []).length;
      const saveBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        /Finalizar|Salvar Chamada|Atualizar Chamada/i.test((b.innerText || '').trim()) &&
        !/membro|visitante|cancelar|confirmar/i.test((b.innerText || '').trim())
      );
      if (!saveBtn) {
        return { foundSaveButton: false };
      }
      saveBtn.click();
      await new Promise((r) => setTimeout(r, 80));
      const confirmBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        /Confirmar e salvar/i.test((b.innerText || '').trim())
      );
      if (!confirmBtn) {
        return { foundSaveButton: true, foundConfirmButton: false, saveBtnText: (saveBtn.innerText || '').trim() };
      }
      confirmBtn.click();
      confirmBtn.click();
      confirmBtn.click();
      await new Promise((r) => setTimeout(r, 400));
      const afterRaw = JSON.parse(localStorage.getItem('contagem_plus_data_v3') || '{}');
      const afterRecords = (afterRaw.records || []).length;
      const afterSessions = (afterRaw.sessions || []).length;
      return {
        foundSaveButton: true,
        foundConfirmButton: true,
        beforeSessions,
        afterSessions,
        beforeRecords,
        afterRecords,
        noDuplicateSessions: afterSessions === beforeSessions,
        noDuplicateRecords: afterRecords === beforeRecords,
      };
    })()`);

    const outPath = path.join(REPORT_DIR, `metrics-${PHASE}.json`);
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

    // Print concise summary
    const highCls = report.clsRoutes.filter((x) => x.cls > 0.1);
    const maxCls = Math.max(...report.clsRoutes.map((x) => x.cls), 0);
    const totalSpinners = report.clsRoutes.reduce((acc, x) => acc + x.spinners, 0);
    const totalRawPulse = report.clsRoutes.reduce((acc, x) => acc + x.rawPulse, 0);
    const stuckMissing = report.missingStateChecks.filter((x) => x.stuckLoading || x.spinners > 0);
    console.log(JSON.stringify({
      phase: PHASE,
      outPath,
      routesMeasured: report.clsRoutes.length,
      maxCls,
      highClsRoutes: highCls.map((x) => ({ route: x.route, vp: x.viewport, cls: x.cls, topShifts: x.topShifts })),
      totalSpinners,
      totalRawPulse,
      stuckMissing: stuckMissing.map((x) => ({ name: x.name, stuckLoading: x.stuckLoading, spinners: x.spinners, excerpt: x.excerpt })),
      missingSummary: report.missingStateChecks.map((x) => ({
        name: x.name,
        finalPath: x.finalPath,
        stuckLoading: x.stuckLoading,
        spinners: x.spinners,
        hasBackAction: x.hasBackAction,
        backActionHeight: x.backActionHeight,
      })),
      reducedMotionCheck: report.reducedMotionCheck,
      doubleClickCheck: report.doubleClickCheck,
    }, null, 2));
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
