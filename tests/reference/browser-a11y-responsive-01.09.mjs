import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = 3194;
const CDP_PORT = 9343;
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

const REPORT_DIR = path.resolve('docs', 'auditoria', 'a11y-01.09');
fs.mkdirSync(REPORT_DIR, { recursive: true });

function findBrowserPath() {
  for (const p of EDGE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium/Edge browser found for a11y/responsive audit.');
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
      // Starting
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
      // Starting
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
    // Already exited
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
      const list = domContentResolvers;
      domContentResolvers = [];
      list.forEach((fn) => fn());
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

  async function waitFor(predicateExpr, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await evalInPage(`Boolean(${predicateExpr})`)) return;
      await sleep(120);
    }
    throw new Error(`Timeout waiting for DOM condition: ${predicateExpr}`);
  }

  function waitForDomContentLoaded(timeoutMs = 25000) {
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

  async function navigateAndSettle(url, waitMs = 650) {
    const dcl = waitForDomContentLoaded(25000);
    await send('Page.navigate', { url });
    await dcl;
    try {
      await waitFor(`document.querySelector('main, form, h1, h2') !== null`, 12000);
    } catch {
      // Fallback
    }
    await sleep(waitMs);
  }

  async function dispatchKey(key, code, windowsVirtualKeyCode, modifiers = 0) {
    await send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key,
      code,
      windowsVirtualKeyCode,
      nativeVirtualKeyCode: windowsVirtualKeyCode,
      modifiers,
    });
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode,
      nativeVirtualKeyCode: windowsVirtualKeyCode,
      modifiers,
    });
    await sleep(80);
  }

  return {
    ready,
    send,
    evalInPage,
    waitFor,
    navigateAndSettle,
    dispatchKey,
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
        // Ignore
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
    id: 'stake_0109',
    name: 'Estaca Sintética 0109',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unit1 = { id: 'unit_0109_1', name: 'Ala Horizonte Sintética', active: true, stakeId: stake.id };
  const unit2 = { id: 'unit_0109_2', name: 'Ala Aurora Sintética', active: true, stakeId: stake.id };
  const group1 = {
    id: 'grp_0109_1',
    name: 'Grupo Serra Sintético',
    responsibleUnitId: unit1.id,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const firstNames = [
    'Ana', 'Bruno', 'Carla', 'Daniel', 'Elena', 'Felipe', 'Gabriela', 'Henrique', 'Isadora',
    'Joao', 'Larissa', 'Marcos', 'Natalia', 'Otavio', 'Paula', 'Rafael', 'Sofia', 'Tiago',
  ];
  const lastNames = ['Almeida', 'Barros', 'Cardoso', 'Duarte', 'Esteves', 'Farias'];

  const members = firstNames.map((fn, idx) => {
    const isFemale = idx % 2 === 0;
    return {
      id: `mem_0109_${String(idx + 1).padStart(2, '0')}`,
      unitId: idx < 15 ? unit1.id : unit2.id,
      fullName: `${fn} ${lastNames[idx % lastNames.length]} Sintético`,
      gender: isFemale ? 'F' : 'M',
      birthYear: 1980 + (idx % 28),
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
    const id = sIdx === 0 ? 'sess_0109_01' : `sess_0109_hist_${sIdx}`;
    sessions.push({
      id,
      unitId: unit1.id,
      sessionDate: sundayIso,
      visitorsCount: sIdx === 0 ? 2 : 1,
      numericCount: sIdx === 0 ? 12 : 0,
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
    id: 'usr_0109_unit',
    username: 'horizonte_0109',
    role: 'unidade',
    unitId: unit1.id,
    stakeId: stake.id,
  };
  const stakeUser = {
    id: 'usr_0109_stake',
    username: 'estaca_0109',
    role: 'estaca',
    stakeId: stake.id,
  };
  const userAccounts = [
    {
      id: 'acc_0109_unit',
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
      id: 'acc_0109_stake',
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
    id: 'ata_0109_01',
    unitId: unit1.id,
    unitName: unit1.name,
    date: sundays[0],
    meetingType: 'regular',
    status: 'finalized',
    isFastAndTestimony: false,
    presiding: 'Líder Sintético Presidindo',
    conducting: 'Líder Sintético Dirigindo',
    announcements: 'Anúncio sintético para auditoria de acessibilidade.',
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

async function auditDomAndContrast(cdp, isAuthenticatedRoute) {
  return cdp.evalInPage(`(() => {
    function parseRgb(str) {
      const m = String(str || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    }
    function relLum(c) {
      const ch = [c.r, c.g, c.b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    }
    function contrast(fg, bg) {
      const l1 = relLum(fg);
      const l2 = relLum(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function effectiveBg(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseRgb(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0.85) return c;
        cur = cur.parentElement;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    }
    function isVisible(el) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }

    const htmlLang = document.documentElement.getAttribute('lang') || '';
    const mains = document.querySelectorAll('main');
    const mainWithId = document.querySelector('main#main-content');
    const skipLink = document.querySelector('a[href="#main-content"]');
    const unnamedNavs = [];
    document.querySelectorAll('nav').forEach((nav) => {
      if (!isVisible(nav)) return;
      const hasName = Boolean(nav.getAttribute('aria-label') || nav.getAttribute('aria-labelledby'));
      if (!hasName) {
        unnamedNavs.push((nav.className || '').toString().slice(0, 60));
      }
    });
    const imgsNoAlt = Array.from(document.querySelectorAll('img')).filter((img) => !img.hasAttribute('alt')).length;
    const positiveTabIndex = Array.from(document.querySelectorAll('[tabindex]')).filter((el) => {
      const v = Number(el.getAttribute('tabindex'));
      return Number.isFinite(v) && v > 0;
    }).length;
    const unnamedControls = [];
    document.querySelectorAll('button, a[href]').forEach((el) => {
      if (!isVisible(el)) return;
      const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
      const iconOnlyText = Array.from(el.querySelectorAll('.material-symbols-outlined')).map((i) => i.textContent).join('');
      const nonIconText = text.replace(iconOnlyText, '').trim();
      const hasLabel = Boolean(
        (el.getAttribute('aria-label') || '').trim() ||
        (el.getAttribute('aria-labelledby') || '').trim() ||
        (el.getAttribute('title') || '').trim() ||
        nonIconText.length > 0 ||
        Array.from(el.querySelectorAll('img[alt]')).some((img) => (img.getAttribute('alt') || '').trim().length > 0)
      );
      if (!hasLabel) {
        unnamedControls.push({ tag: el.tagName, id: el.id || '', cls: (el.className || '').toString().slice(0, 50) });
      }
    });

    const contrastFailures = [];
    const seen = new Set();
    document.querySelectorAll('h1, h2, p, button, a, [role="tab"]').forEach((el) => {
      if (!isVisible(el)) return;
      if (el.closest('[aria-hidden="true"]')) return;
      if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return;
      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 100) return;
      const cs = getComputedStyle(el);
      const fg = parseRgb(cs.color);
      const bg = effectiveBg(el);
      if (!fg || !bg || fg.a < 0.9) return;
      const fontSize = parseFloat(cs.fontSize);
      const weight = parseInt(cs.fontWeight, 10) || 400;
      const isLarge = fontSize >= 24 || (fontSize >= 18.67 && weight >= 700);
      const ratio = contrast(fg, bg);
      const min = isLarge ? 3.0 : 4.5;
      if (ratio < min) {
        const key = el.tagName + '|' + txt.slice(0, 25) + '|' + cs.color + '|' + bg.r + ',' + bg.g + ',' + bg.b;
        if (!seen.has(key) && contrastFailures.length < 15) {
          seen.add(key);
          contrastFailures.push({
            tag: el.tagName,
            text: txt.slice(0, 35),
            ratio: Number(ratio.toFixed(2)),
            min,
            fg: cs.color,
            bg: 'rgb(' + bg.r + ',' + bg.g + ',' + bg.b + ')',
            fontSize,
          });
        }
      }
    });

    return {
      htmlLang,
      mainCount: mains.length,
      hasMainContentId: Boolean(mainWithId),
      hasSkipLink: ${isAuthenticatedRoute} ? Boolean(skipLink) : true,
      unnamedNavs,
      imgsNoAlt,
      positiveTabIndex,
      unnamedControls: unnamedControls.slice(0, 10),
      unnamedControlCount: unnamedControls.length,
      contrastFailures,
    };
  })()`);
}

async function run() {
  if (!fs.existsSync(path.resolve('.next'))) {
    throw new Error('.next directory not found. Run npm run build first.');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `contagem-a11y-0109-${PHASE}-`));
  const browserProfileDir = path.join(tmpDir, 'browser-profile');
  fs.mkdirSync(browserProfileDir, { recursive: true });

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
    viewports: [],
    overflowFailures: [],
    errorFailures: [],
    wcagChecks: [],
    mediaPreferences: {},
    keyboardFlows: {},
  };

  try {
    await waitForHttpReady(`${BASE_URL}/login`);
    browserProc = spawn(
      findBrowserPath(),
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

    const payload = buildSyntheticPayload();
    await cdp.navigateAndSettle(`${BASE_URL}/login`, 300);

    const viewports = [
      { name: '320x568', width: 320, height: 568, mobile: true, dpr: 2 },
      { name: '390x844', width: 390, height: 844, mobile: true, dpr: 2 },
      { name: '430x932', width: 430, height: 932, mobile: true, dpr: 2 },
      { name: '844x390', width: 844, height: 390, mobile: true, dpr: 2 },
      { name: '390x500', width: 390, height: 500, mobile: true, dpr: 2 },
      { name: '768x1024', width: 768, height: 1024, mobile: true, dpr: 2 },
      { name: '1024x768', width: 1024, height: 768, mobile: false, dpr: 1 },
      { name: '1280x800', width: 1280, height: 800, mobile: false, dpr: 1 },
    ];
    report.viewports = viewports.map((v) => v.name);

    const routes = [
      { name: 'login', auth: null, path: '/login', isAuth: false },
      { name: 'unidade-dashboard', auth: 'unit', path: '/unidade/dashboard', isAuth: true },
      { name: 'unidade-frequencia', auth: 'unit', path: '/unidade/frequencia', isAuth: true },
      { name: 'unidade-frequencia-form', auth: 'unit', path: '/unidade/frequencia/sess_0109_01', isAuth: true },
      { name: 'unidade-membros', auth: 'unit', path: '/unidade/membros', isAuth: true },
      { name: 'unidade-atas', auth: 'unit', path: '/unidade/atas', isAuth: true },
      { name: 'unidade-dados', auth: 'unit', path: '/unidade/dados', isAuth: true },
      { name: 'estaca-inicio', auth: 'stake', path: '/estaca/inicio', isAuth: true },
      { name: 'estaca-dados', auth: 'stake', path: '/estaca/dados', isAuth: true },
    ];

    for (const r of routes) {
      await seedStorage(cdp, payload, r.auth);
      for (const vp of viewports) {
        cdp.clearErrors();
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.dpr,
          mobile: vp.mobile,
        });
        await cdp.navigateAndSettle(`${BASE_URL}${r.path}`, vp.name === '390x844' || vp.name === '1280x800' ? 650 : 350);

        const ov = await cdp.evalInPage(`(() => {
          const innerW = window.innerWidth;
          const scrollW = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
          return { innerW, scrollW, overflow: scrollW - innerW };
        })()`);
        if (ov.overflow > 1) {
          report.overflowFailures.push({ route: r.path, viewport: vp.name, ...ov });
        }
        const errs = cdp.getErrors();
        if (errs.runtimeExceptions.length || errs.consoleErrors.length || errs.serverErrors.length) {
          report.errorFailures.push({ route: r.path, viewport: vp.name, ...errs });
        }

        if (vp.name === '390x844' || vp.name === '1280x800') {
          const wcag = await auditDomAndContrast(cdp, r.isAuth);
          report.wcagChecks.push({ route: r.path, viewport: vp.name, ...wcag });
        }
      }
      console.log(`[${PHASE}] checked ${r.path} across ${viewports.length} viewports`);
    }

    // Media preferences: prefers-color-scheme: dark & prefers-reduced-motion: reduce
    await seedStorage(cdp, payload, 'unit');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-color-scheme', value: 'dark' },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ],
    });
    await cdp.navigateAndSettle(`${BASE_URL}/unidade/dashboard`, 600);
    report.mediaPreferences = await cdp.evalInPage(`(() => {
      const m = String(getComputedStyle(document.body).backgroundColor).match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
      const lum = m ? [Number(m[1]), Number(m[2]), Number(m[3])].map(v => { const s=v/255; return s<=0.03928?s/12.92:Math.pow((s+0.055)/1.055,2.4); }) : [1,1,1];
      const bgLum = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
      const skel = document.createElement('div'); skel.className = 't-skel-pulse';
      const matrix = document.createElement('div'); matrix.className = 't-matrix';
      const dot = document.createElement('i'); matrix.appendChild(dot);
      document.body.appendChild(skel); document.body.appendChild(matrix);
      const skelAnim = getComputedStyle(skel).animationName;
      const dotAnim = getComputedStyle(dot).animationName;
      skel.remove(); matrix.remove();
      return {
        darkEmulated: matchMedia('(prefers-color-scheme: dark)').matches,
        bgColor: getComputedStyle(document.body).backgroundColor,
        bgLuminance: Number(bgLum.toFixed(3)),
        staysLightFirst: bgLum > 0.7,
        reducedMotionMatched: matchMedia('(prefers-reduced-motion: reduce)').matches,
        skelAnim,
        dotAnim,
      };
    })()`);
    await cdp.send('Emulation.setEmulatedMedia', { features: [] });

    // Flow 1: Skip link on /unidade/dashboard (1280x800)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await seedStorage(cdp, payload, 'unit');
    await cdp.navigateAndSettle(`${BASE_URL}/unidade/dashboard`, 600);
    await cdp.evalInPage(`document.body.focus()`);
    await cdp.dispatchKey('Tab', 'Tab', 9);
    const skipFirstFocus = await cdp.evalInPage(`(() => {
      const a = document.activeElement;
      return { tag: a?.tagName || '', href: a?.getAttribute?.('href') || '', text: (a?.textContent || '').trim() };
    })()`);
    if (skipFirstFocus.href === '#main-content') {
      await cdp.dispatchKey('Enter', 'Enter', 13);
    }
    const skipAfterEnter = await cdp.evalInPage(`(() => {
      const a = document.activeElement;
      return { id: a?.id || '', hash: location.hash, insideMain: Boolean(a?.closest?.('#main-content')) || a?.id === 'main-content' };
    })()`);
    report.keyboardFlows.skipLink = { firstTab: skipFirstFocus, afterEnter: skipAfterEnter };

    // Flow 2: AppDialog focus trap & restoration on /unidade/frequencia/sess_0109_01 (390x844)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await seedStorage(cdp, payload, 'unit');
    await cdp.navigateAndSettle(`${BASE_URL}/unidade/frequencia/sess_0109_01`, 700);
    const openedDialog = await cdp.evalInPage(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => /Finalizar/i.test((b.innerText || '').trim()));
      if (!btn) return { found: false };
      btn.id = btn.id || '__diag_finalizar_btn';
      btn.focus();
      btn.click();
      return { found: true, triggerId: btn.id };
    })()`);
    await sleep(300);
    let dialogTrapResult = { opened: false };
    if (openedDialog.found) {
      const initialInside = await cdp.evalInPage(`Boolean(document.activeElement?.closest?.('[role="dialog"]'))`);
      let escaped = false;
      for (let i = 0; i < 8; i++) {
        await cdp.dispatchKey('Tab', 'Tab', 9);
        const stillIn = await cdp.evalInPage(`Boolean(document.activeElement?.closest?.('[role="dialog"]'))`);
        if (!stillIn) escaped = true;
      }
      await cdp.dispatchKey('Escape', 'Escape', 27);
      await sleep(300);
      const closed = await cdp.evalInPage(`!document.querySelector('[role="dialog"]')`);
      const restored = await cdp.evalInPage(`document.activeElement?.id === ${JSON.stringify(openedDialog.triggerId)}`);
      dialogTrapResult = { opened: true, initialInside, escapedTrap: escaped, closedByEsc: closed, focusRestored: restored };
    }
    report.keyboardFlows.appDialog = dialogTrapResult;

    // Flow 3: AppBottomSheet backdrop non-close + Escape close on /unidade/membros (390x844)
    await seedStorage(cdp, payload, 'unit');
    await cdp.navigateAndSettle(`${BASE_URL}/unidade/membros`, 700);
    const sheetOpened = await cdp.evalInPage(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => /Filtrar|Filtros/i.test((b.getAttribute('aria-label') || b.innerText || '').trim()));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    await sleep(350);
    let sheetResult = { opened: false };
    if (sheetOpened) {
      const hasDialog = await cdp.evalInPage(`Boolean(document.querySelector('[role="dialog"]'))`);
      // Click backdrop near top edge
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 10, y: 10, button: 'left', clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 10, y: 10, button: 'left', clickCount: 1 });
      await sleep(250);
      const staysOpenOnBackdrop = await cdp.evalInPage(`Boolean(document.querySelector('[role="dialog"]'))`);
      await cdp.dispatchKey('Escape', 'Escape', 27);
      await sleep(350);
      const closedByEsc = await cdp.evalInPage(`!document.querySelector('[role="dialog"]')`);
      sheetResult = { opened: hasDialog, staysOpenOnBackdrop, closedByEsc };
    }
    report.keyboardFlows.appBottomSheet = sheetResult;

    // Flow 4: SlidingTabs ArrowRight/ArrowLeft on /unidade/dados (1280x800)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await seedStorage(cdp, payload, 'unit');
    await cdp.navigateAndSettle(`${BASE_URL}/unidade/dados`, 800);
    const tabStart = await cdp.evalInPage(`(() => {
      const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
      if (tabs.length < 2) return { count: tabs.length };
      tabs[0].focus();
      return { count: tabs.length, firstLabel: (tabs[0].textContent || '').trim(), firstSelected: tabs[0].getAttribute('aria-selected') };
    })()`);
    let tabsResult = { ...tabStart };
    if (tabStart.count >= 2) {
      await cdp.dispatchKey('ArrowRight', 'ArrowRight', 39);
      const afterRight = await cdp.evalInPage(`(() => {
        const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
        return {
          secondSelected: tabs[1]?.getAttribute('aria-selected'),
          activeText: (document.activeElement?.textContent || '').trim(),
          secondText: (tabs[1]?.textContent || '').trim(),
        };
      })()`);
      await cdp.dispatchKey('ArrowLeft', 'ArrowLeft', 37);
      const afterLeft = await cdp.evalInPage(`(() => {
        const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
        return { firstSelected: tabs[0]?.getAttribute('aria-selected') };
      })()`);
      tabsResult = { ...tabStart, afterRight, afterLeft };
    }
    report.keyboardFlows.slidingTabs = tabsResult;

    // Flow 5: Login form validation & ARIA error wiring (390x844)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.evalInPage(`localStorage.clear(); sessionStorage.clear();`);
    await cdp.navigateAndSettle(`${BASE_URL}/login`, 600);
    report.keyboardFlows.loginValidation = await cdp.evalInPage(`(async () => {
      const pw = document.querySelector('#password');
      const form = document.querySelector('form');
      if (!pw || !form) return { found: false };
      form.requestSubmit();
      await new Promise(r => setTimeout(r, 150));
      const alertEl = document.querySelector('[role="alert"]');
      const describedBy = pw.getAttribute('aria-describedby') || '';
      return {
        found: true,
        hasAlert: Boolean(alertEl),
        alertId: alertEl?.id || '',
        passwordAriaInvalid: pw.getAttribute('aria-invalid'),
        passwordDescribedBy: describedBy,
        alertLinkedToInput: Boolean(describedBy && alertEl?.id && describedBy.includes(alertEl.id)),
      };
    })()`);

    const outPath = path.join(REPORT_DIR, `metrics-${PHASE}.json`);
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

    const summary = {
      phase: PHASE,
      outPath,
      overflowFailures: report.overflowFailures.length,
      errorFailures: report.errorFailures.length,
      unnamedNavRoutes: report.wcagChecks.filter((c) => c.unnamedNavs.length > 0).length,
      missingSkipLinkRoutes: report.wcagChecks.filter((c) => !c.hasSkipLink).length,
      missingMainIdRoutes: report.wcagChecks.filter((c) => c.mainCount > 0 && !c.hasMainContentId).length,
      unnamedControlRoutes: report.wcagChecks.filter((c) => c.unnamedControlCount > 0).map((c) => ({ route: c.route, vp: c.viewport, count: c.unnamedControlCount, sample: c.unnamedControls })),
      contrastFailureRoutes: report.wcagChecks.filter((c) => c.contrastFailures.length > 0).map((c) => ({ route: c.route, vp: c.viewport, items: c.contrastFailures })),
      imgsNoAltTotal: report.wcagChecks.reduce((a, c) => a + c.imgsNoAlt, 0),
      positiveTabIndexTotal: report.wcagChecks.reduce((a, c) => a + c.positiveTabIndex, 0),
      mediaPreferences: report.mediaPreferences,
      keyboardFlows: report.keyboardFlows,
    };
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    if (cdp) cdp.close();
    killProcessTree(browserProc);
    killProcessTree(serverProc);
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore
    }
  }
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
