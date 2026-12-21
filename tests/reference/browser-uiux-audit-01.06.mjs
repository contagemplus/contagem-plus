import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = 3197;
const CDP_PORT = 9335;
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

const OUT_DIR = path.resolve('docs', 'auditoria', 'uiux-01.06', 'screenshots', PHASE);
fs.mkdirSync(OUT_DIR, { recursive: true });

function findBrowserPath() {
  for (const p of EDGE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium/Edge browser found for UI/UX audit.');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttpReady(url, timeoutMs = 35000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status >= 200 && res.status < 400) return;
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

  ws.onmessage = (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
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
      await sleep(150);
    }
    throw new Error(`Timeout waiting for DOM condition: ${predicateExpr}`);
  }

  async function screenshot(fileName) {
    const res = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, fileName), Buffer.from(res.data, 'base64'));
  }

  return {
    ready,
    send,
    evalInPage,
    waitFor,
    screenshot,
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

function buildRichSyntheticPayload() {
  const nowIso = new Date().toISOString();
  const sundays = getPastSundays(8);
  const stake = {
    id: 'stake_0106',
    name: 'Estaca Sintética Audit',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unit1 = { id: 'unit_0106_1', name: 'Ala Horizonte Sintética', active: true, stakeId: stake.id };
  const unit2 = { id: 'unit_0106_2', name: 'Ala Aurora Sintética', active: true, stakeId: stake.id };
  const group1 = {
    id: 'grp_0106_1',
    name: 'Grupo Serra Sintético',
    responsibleUnitId: unit1.id,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const firstNames = [
    'Ana', 'Bruno', 'Carla', 'Daniel', 'Elena', 'Felipe',
    'Gabriela', 'Henrique', 'Isadora', 'Joao', 'Larissa', 'Marcos',
    'Natalia', 'Otavio', 'Paula', 'Rafael', 'Sofia', 'Tiago',
  ];
  const lastNames = ['Almeida', 'Barros', 'Cardoso', 'Duarte', 'Esteves', 'Farias'];

  const members = firstNames.map((fn, idx) => {
    const isFemale = idx % 2 === 0;
    return {
      id: `mem_0106_${String(idx + 1).padStart(2, '0')}`,
      unitId: idx < 16 ? unit1.id : unit2.id,
      fullName: `${fn} ${lastNames[idx % lastNames.length]} Sintético`,
      gender: isFemale ? 'F' : 'M',
      birthYear: 1980 + (idx % 30),
      birthMonth: (idx % 12) + 1,
      ageRange: idx % 5 === 0 ? '18-30' : '31-45',
      attendanceGroup: isFemale ? 'Sociedade de Socorro' : 'Quórum de élderes',
      participatesInAttendance: true,
      assignedGroupId: idx === 1 || idx === 2 ? group1.id : undefined,
      isFriendOfChurch: idx === 15,
      memberStatus: idx === 15 ? 'amigo_da_igreja' : idx === 14 ? 'novo_membro' : 'membro',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });

  const unit1Members = members.filter((m) => m.unitId === unit1.id && !m.isFriendOfChurch);

  // Sessão principal mais recente (sess_0106_01) + sessões antigas para retorno observado e rolagem
  const sessions = [];
  const records = [];

  sundays.forEach((sundayIso, sIdx) => {
    if (sIdx === 1) {
      sessions.push({
        id: `sess_0106_nm_${sIdx}`,
        unitId: unit1.id,
        sessionDate: sundayIso,
        visitorsCount: 0,
        numericCount: 0,
        onlineCount: 0,
        status: 'no_meeting',
        noSacrament: true,
        justificationReason: 'Conferência da Estaca Sintética',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      return;
    }
    const id = sIdx === 0 ? 'sess_0106_01' : `sess_0106_hist_${sIdx}`;
    sessions.push({
      id,
      unitId: unit1.id,
      sessionDate: sundayIso,
      visitorsCount: sIdx === 0 ? 2 : 1,
      numericCount: sIdx === 0 ? 12 : 0,
      onlineCount: sIdx === 0 ? 3 : 0,
      status: 'completed',
      rosterSnapshot: unit1Members.map((m) => m.id),
      identifiedVisitorIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    unit1Members.forEach((m, mIdx) => {
      // Membro 0 retorna após 4+ ausências consecutivas na sessão 0
      const present =
        mIdx === 0
          ? sIdx === 0 || sIdx === 6
          : mIdx % 3 !== (sIdx % 3);
      records.push({
        id: `rec_${id}_${m.id}`,
        sessionId: id,
        memberId: m.id,
        present,
        memberNameSnapshot: m.fullName,
        memberGenderSnapshot: m.gender,
        attendanceGroupSnapshot: m.attendanceGroup,
      });
    });
  });

  // Adiciona sessões extras no mês atual para permitir rolagem em /unidade/frequencia
  const latestMonth = sundays[0].slice(0, 7);
  for (let i = 0; i < 6; i++) {
    const grpSessId = `sess_0106_grp_${i}`;
    sessions.push({
      id: grpSessId,
      unitId: unit1.id,
      groupId: group1.id,
      sessionDate: `${latestMonth}-${String(Math.max(1, 28 - i * 4)).padStart(2, '0')}`,
      visitorsCount: 1,
      onlineCount: 0,
      status: 'completed',
      rosterSnapshot: unit1Members.slice(0, 4).map((m) => m.id),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const unitUser = {
    id: 'usr_0106_unit',
    username: 'horizonte_0106',
    role: 'unidade',
    unitId: unit1.id,
    stakeId: stake.id,
  };
  const stakeUser = {
    id: 'usr_0106_stake',
    username: 'estaca_0106',
    role: 'estaca',
    stakeId: stake.id,
  };
  const userAccounts = [
    {
      id: 'acc_0106_unit',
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
      id: 'acc_0106_stake',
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
    id: 'ata_0106_01',
    unitId: unit1.id,
    unitName: unit1.name,
    date: sundays[0],
    meetingType: 'regular',
    status: 'finalized',
    isFastAndTestimony: true,
    presiding: 'Líder Sintético Presidindo',
    conducting: 'Líder Sintético Dirigindo',
    announcements: 'Anúncio sintético para auditoria UI/UX.',
    openingHymn: '2 - Tal Como um Facho',
    openingPrayer: members[0].fullName,
    sacramentHymn: '104 - Em Memória de Ti',
    closingHymn: '193 - Sou Um Filho de Deus',
    closingPrayer: members[1].fullName,
    speakers: [{ name: 'Orador Sintético Um', topic: 'Fé' }],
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

async function run() {
  if (!fs.existsSync(path.resolve('.next'))) {
    throw new Error('.next directory not found. Run npm run build first.');
  }

  const serverProc = spawn(
    process.execPath,
    [path.resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)],
    { stdio: 'pipe' }
  );
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `contagem-uiux-0106-${PHASE}-`));
  let browserProc;
  let cdp;

  const report = {
    phase: PHASE,
    timestamp: new Date().toISOString(),
    routes: [],
    interactiveChecks: {},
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

    const payload = buildRichSyntheticPayload();
    await cdp.send('Page.navigate', { url: `${BASE_URL}/login` });
    await cdp.waitFor(`document.readyState === 'complete'`, 20000);
    await sleep(400);

    const viewports = [
      { name: '320x720', width: 320, height: 720, mobile: true },
      { name: '360x800', width: 360, height: 800, mobile: true },
      { name: '1280x800', width: 1280, height: 800, mobile: false },
    ];

    const routeMatrix = [
      { name: 'unidade-frequencia', auth: 'unit', path: '/unidade/frequencia', capture: true, auditTargets: true },
      { name: 'unidade-frequencia-form', auth: 'unit', path: '/unidade/frequencia/sess_0106_01', capture: true, auditTargets: true },
      { name: 'unidade-frequencia-detalhes', auth: 'unit', path: '/unidade/frequencia/sess_0106_01/detalhes', capture: true, auditTargets: true },
      { name: 'login', auth: null, path: '/login', capture: true, auditTargets: false },
      { name: 'unidade-dashboard', auth: 'unit', path: '/unidade/dashboard', capture: true, auditTargets: false },
      { name: 'unidade-membros', auth: 'unit', path: '/unidade/membros', capture: false, auditTargets: false },
      { name: 'unidade-atas', auth: 'unit', path: '/unidade/atas', capture: false, auditTargets: false },
      { name: 'estaca-inicio', auth: 'stake', path: '/estaca/inicio', capture: false, auditTargets: false },
      { name: 'estaca-dashboard', auth: 'stake', path: '/estaca/dashboard', capture: true, auditTargets: false },
      { name: 'estaca-dados', auth: 'stake', path: '/estaca/dados', capture: false, auditTargets: false },
      { name: 'estaca-gestao-unidades', auth: 'stake', path: '/estaca/gestao/unidades', capture: false, auditTargets: false },
      { name: 'estaca-sumo-escalas', auth: 'stake', path: '/estaca/sumo/escalas', capture: false, auditTargets: false },
    ];

    for (const r of routeMatrix) {
      await cdp.evalInPage(`(() => {
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem('contagem_plus_data_v3', ${JSON.stringify(JSON.stringify(payload.dbData))});
        localStorage.setItem('contagem_atas_sacramentais', ${JSON.stringify(JSON.stringify(payload.atas))});
        ${r.auth === 'unit' ? `localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(payload.unitUser))});` : ''}
        ${r.auth === 'stake' ? `localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(payload.stakeUser))});` : ''}
      })()`);

      for (const vp of viewports) {
        cdp.clearErrors();
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.mobile ? 2 : 1,
          mobile: vp.mobile,
        });
        await cdp.send('Page.navigate', { url: `${BASE_URL}${r.path}` });
        await cdp.waitFor(`document.readyState === 'complete'`, 25000);
        await sleep(750);

        const metrics = await cdp.evalInPage(`(() => {
          const innerW = window.innerWidth;
          const scrollW = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
          const smallInputs = [];
          if (${vp.mobile}) {
            document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), select, textarea').forEach((el) => {
              const rect = el.getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) return;
              const fs = parseFloat(getComputedStyle(el).fontSize);
              if (fs < 16) {
                smallInputs.push({ tag: el.tagName, id: el.id || '', type: el.type || '', fontSize: fs });
              }
            });
          }
          const smallTargets = [];
          if (${r.auditTargets && vp.mobile}) {
            document.querySelectorAll('main button, main a, main [role="button"], main [role="checkbox"]').forEach((el) => {
              const rect = el.getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) return;
              const cs = getComputedStyle(el);
              if (cs.visibility === 'hidden' || cs.display === 'none') return;
              if (rect.height < 43.5 || rect.width < 43.5) {
                smallTargets.push({
                  tag: el.tagName,
                  id: el.id || '',
                  label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
                  w: Math.round(rect.width),
                  h: Math.round(rect.height),
                });
              }
            });
          }
          return {
            overflow: scrollW - innerW,
            textLen: (document.body.innerText || '').trim().length,
            smallInputs,
            smallTargets,
          };
        })()`);

        const errs = cdp.getErrors();
        const entry = {
          route: r.path,
          viewport: vp.name,
          overflow: metrics.overflow,
          textLen: metrics.textLen,
          smallInputsCount: metrics.smallInputs.length,
          smallInputs: metrics.smallInputs,
          smallTargetsCount: metrics.smallTargets.length,
          smallTargets: metrics.smallTargets.slice(0, 15),
          errors: errs,
        };
        report.routes.push(entry);

        if (r.capture && (vp.name === '360x800' || vp.name === '1280x800')) {
          await cdp.screenshot(`${r.name}-${vp.name}.png`);
        }

        // Capture sheets on /unidade/frequencia/sess_0106_01/detalhes at 360x800
        if (r.name === 'unidade-frequencia-detalhes' && vp.name === '360x800') {
          await cdp.evalInPage(`(() => {
            const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('Lista Nominal'));
            if (btn) btn.click();
          })()`);
          await sleep(450);
          await cdp.screenshot('unidade-frequencia-sheet-lista-360x800.png');
          await cdp.evalInPage(`document.querySelector('[data-sheet-close]')?.click()`);
          await sleep(350);

          await cdp.evalInPage(`(() => {
            const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('Exportar frequência'));
            if (btn) btn.click();
          })()`);
          await sleep(450);
          await cdp.screenshot('unidade-frequencia-sheet-export-360x800.png');
          await cdp.evalInPage(`document.querySelector('[data-sheet-close]')?.click()`);
          await sleep(250);
        }
      }
    }

    // Interactive Check 1: Keyboard Space/Enter on SelectableListItem in /unidade/frequencia/sess_0106_01
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.evalInPage(`(() => {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem('contagem_plus_data_v3', ${JSON.stringify(JSON.stringify(payload.dbData))});
      localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(payload.unitUser))});
    })()`);
    await cdp.send('Page.navigate', { url: `${BASE_URL}/unidade/frequencia/sess_0106_01` });
    await cdp.waitFor(`Boolean(document.querySelector('#row-member-mem_0106_01'))`, 15000);
    await sleep(400);

    const kbResult = await cdp.evalInPage(`(async () => {
      const el = document.querySelector('#row-member-mem_0106_01');
      if (!el) return { found: false };
      const initial = el.getAttribute('aria-checked');
      el.focus();
      el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 120));
      const afterSpace = document.querySelector('#row-member-mem_0106_01')?.getAttribute('aria-checked');
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 120));
      const afterEnter = document.querySelector('#row-member-mem_0106_01')?.getAttribute('aria-checked');
      return { found: true, initial, afterSpace, afterEnter, toggledBySpace: initial !== afterSpace, toggledByEnter: afterSpace !== afterEnter };
    })()`);
    report.interactiveChecks.selectableListKeyboard = kbResult;

    // Interactive Check 2: Scroll & Filter Restoration on /unidade/frequencia
    await cdp.send('Page.navigate', { url: `${BASE_URL}/unidade/frequencia` });
    await cdp.waitFor(`Boolean(document.querySelector('#btn-history-group-grp_0106_1'))`, 15000);
    await sleep(400);

    const scrollRestoreResult = await cdp.evalInPage(`(async () => {
      const groupBtn = document.querySelector('#btn-history-group-grp_0106_1');
      groupBtn.click();
      await new Promise((r) => setTimeout(r, 300));
      const scroller = document.querySelector('[data-app-scroll-container="true"]') || document.scrollingElement;
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const targetScroll = Math.min(240, maxScroll);
      scroller.scrollTop = targetScroll;
      await new Promise((r) => setTimeout(r, 150));
      const link = document.querySelector('a[href*="/detalhes"]');
      if (link) link.click();
      return { hadScrollerAttr: Boolean(document.querySelector('[data-app-scroll-container="true"]')), maxScroll, targetScroll, clickedLink: Boolean(link) };
    })()`);

    await sleep(600);
    await cdp.send('Page.navigate', { url: `${BASE_URL}/unidade/frequencia` });
    await cdp.waitFor(`Boolean(document.querySelector('#btn-history-group-grp_0106_1'))`, 15000);
    await sleep(500);

    const afterReturn = await cdp.evalInPage(`(() => {
      const groupBtn = document.querySelector('#btn-history-group-grp_0106_1');
      const scroller = document.querySelector('[data-app-scroll-container="true"]') || document.scrollingElement;
      const groupPressed = groupBtn?.getAttribute('aria-pressed') === 'true' || groupBtn?.className?.includes('bg-primary ');
      return { restoredScrollTop: scroller.scrollTop, groupPressed };
    })()`);
    report.interactiveChecks.scrollAndFilterRestoration = { ...scrollRestoreResult, ...afterReturn };

    const reportPath = path.resolve('docs', 'auditoria', 'uiux-01.06', `metrics-${PHASE}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    console.log(`UIUX_AUDIT_${PHASE.toUpperCase()}_DONE: ${report.routes.length} checks -> ${reportPath}`);
    const overflowIssues = report.routes.filter((x) => x.overflow > 1);
    const errorIssues = report.routes.filter(
      (x) => x.errors.runtimeExceptions.length || x.errors.consoleErrors.length || x.errors.serverErrors.length
    );
    const inputIssues = report.routes.filter((x) => x.smallInputsCount > 0);
    const targetIssues = report.routes.filter((x) => x.smallTargetsCount > 0);
    console.log(`  overflow > 1px: ${overflowIssues.length}`);
    console.log(`  errors (runtime/console/5xx): ${errorIssues.length}`);
    console.log(`  routes w/ mobile inputs < 16px: ${inputIssues.length}`);
    inputIssues.forEach((x) => console.log(`    - ${x.route} (${x.viewport}): ${JSON.stringify(x.smallInputs)}`));
    console.log(`  routes w/ freq touch targets < 44px: ${targetIssues.length}`);
    targetIssues.forEach((x) => console.log(`    - ${x.route} (${x.viewport}): ${x.smallTargetsCount} items -> ${JSON.stringify(x.smallTargets.slice(0, 8))}`));
    console.log(`  keyboard SelectableListItem: ${JSON.stringify(kbResult)}`);
    console.log(`  scroll/filter restoration: ${JSON.stringify(report.interactiveChecks.scrollAndFilterRestoration)}`);

    if (PHASE === 'after') {
      assert.equal(overflowIssues.length, 0, `Overflow > 1px found: ${JSON.stringify(overflowIssues)}`);
      assert.equal(errorIssues.length, 0, `Errors found: ${JSON.stringify(errorIssues)}`);
      assert.equal(kbResult.toggledBySpace, true, 'SelectableListItem must toggle on Space');
      assert.equal(kbResult.toggledByEnter, true, 'SelectableListItem must toggle on Enter');
      assert.equal(afterReturn.groupPressed, true, 'Group filter must persist on return to /unidade/frequencia');
    }
  } finally {
    if (cdp) cdp.close();
    killProcessTree(browserProc);
    killProcessTree(serverProc);
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup
    }
  }
}

run().catch((err) => {
  console.error('UIUX_AUDIT_FAIL:', err);
  process.exitCode = 1;
});
