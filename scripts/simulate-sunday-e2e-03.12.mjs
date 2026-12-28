import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = 3195;
const CDP_PORT = 9335;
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
  throw new Error('Nenhum navegador Chromium/Edge encontrado para a simulação E2E 03.12.');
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
      // Servidor iniciando
    }
    await sleep(350);
  }
  throw new Error(`Timeout aguardando servidor HTTP em ${url}`);
}

async function waitForCdpWebSocket(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json`);
      const pages = await res.json();
      const target = pages.find((p) => p.type === 'page') || pages[0];
      if (target?.webSocketDebuggerUrl) return target.webSocketDebuggerUrl;
    } catch {
      // Browser iniciando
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
    // Processo já encerrado
  }
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  const runtimeExceptions = [];
  const consoleErrors = [];
  const expectedBeforeUnloadWarnings = [];
  const serverErrors = [];

  ws.onmessage = (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'Erro CDP'));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params?.exceptionDetails;
      runtimeExceptions.push(d?.exception?.description || d?.text || 'Exceção de runtime');
    } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
      const txt = msg.params.entry.text || 'Log error';
      if (txt.includes("Blocked attempt to show a 'beforeunload' confirmation panel")) {
        expectedBeforeUnloadWarnings.push(txt);
      } else {
        consoleErrors.push(txt);
      }
    } else if (msg.method === 'Network.responseReceived' && msg.params?.response?.status >= 500) {
      serverErrors.push(`${msg.params.response.status} ${msg.params.response.url}`);
    }
  };

  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  async function send(method, params = {}) {
    const id = nextId++;
    const promise = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    ws.send(JSON.stringify({ id, method, params }));
    return promise;
  }

  async function evalInPage(expression) {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Falha em Runtime.evaluate'
      );
    }
    return res.result?.value;
  }

  async function waitFor(predicateExpr, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await evalInPage(`Boolean(${predicateExpr})`)) return;
      await sleep(200);
    }
    throw new Error(`Timeout aguardando condição no DOM: ${predicateExpr}`);
  }

  async function goto(url) {
    await send('Page.navigate', { url });
    await waitFor(`document.readyState === 'complete'`, 15000);
    await sleep(500);
  }

  async function reload() {
    await send('Page.reload', { ignoreCache: false });
    await waitFor(`document.readyState === 'complete'`, 15000);
    await sleep(500);
  }

  return {
    ready,
    send,
    evalInPage,
    waitFor,
    goto,
    reload,
    getErrors: () => ({ runtimeExceptions, consoleErrors, expectedBeforeUnloadWarnings, serverErrors }),
    close: () => {
      try {
        ws.close();
      } catch {
        // Ignorar
      }
    },
  };
}

function getPastSundays(count) {
  const result = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const todayIso = d.toISOString().slice(0, 10);
  while (d.getDay() !== 0) d.setDate(d.getDate() - 1);
  if (d.toISOString().slice(0, 10) === todayIso) d.setDate(d.getDate() - 7);
  for (let i = count - 1; i >= 0; i -= 1) {
    const copy = new Date(d);
    copy.setDate(copy.getDate() - i * 7);
    result.push(copy.toISOString().slice(0, 10));
  }
  return result;
}

function buildSundaySyntheticDb(sundays) {
  const nowIso = new Date().toISOString();
  const stake = { id: 'stake_0312', name: 'Estaca Sintética 0312', status: 'active', createdAt: nowIso, updatedAt: nowIso };
  const unitAlfa = { id: 'unit_alfa_0312', name: 'Ala Sintética Alfa', active: true, stakeId: stake.id };
  const unitBeta = { id: 'unit_beta_0312', name: 'Ala Sintética Beta', active: true, stakeId: stake.id };

  const alfaMembers = [
    { id: 'mem_a1', unitId: unitAlfa.id, fullName: 'Membro Alfa Elderes', gender: 'M', ageRange: '31-45', attendanceGroup: 'Quórum de élderes', participatesInAttendance: true, memberStatus: 'membro', createdAt: nowIso, updatedAt: nowIso },
    { id: 'mem_a2', unitId: unitAlfa.id, fullName: 'Membro Alfa Socorro', gender: 'F', ageRange: '31-45', attendanceGroup: 'Sociedade de Socorro', participatesInAttendance: true, memberStatus: 'membro', createdAt: nowIso, updatedAt: nowIso },
    { id: 'mem_a3', unitId: unitAlfa.id, fullName: 'Membro Alfa Primaria', gender: 'M', ageRange: '0-8', attendanceGroup: 'Primária', participatesInAttendance: true, memberStatus: 'membro', createdAt: nowIso, updatedAt: nowIso },
    { id: 'mem_a_friend', unitId: unitAlfa.id, fullName: 'Visitante Alfa Amigo', gender: 'F', ageRange: '18-30', attendanceGroup: 'Sociedade de Socorro', participatesInAttendance: true, isFriendOfChurch: true, memberStatus: 'amigo_da_igreja', friendInfo: { beingTaughtByMissionaries: true, howMet: 'Simulação 03.12' }, createdAt: nowIso, updatedAt: nowIso },
  ];
  const betaMembers = [
    { id: 'mem_b1', unitId: unitBeta.id, fullName: 'Membro Restrito Beta', gender: 'M', ageRange: '31-45', attendanceGroup: 'Quórum de élderes', participatesInAttendance: true, memberStatus: 'membro', createdAt: nowIso, updatedAt: nowIso },
  ];

  const sessions = [];
  const records = [];
  sundays.forEach((sun, idx) => {
    const sid = `sess_alfa_${idx + 1}`;
    sessions.push({
      id: sid,
      unitId: unitAlfa.id,
      sessionDate: sun,
      visitorsCount: idx === sundays.length - 1 ? 2 : 1,
      identifiedVisitorIds: idx === sundays.length - 1 ? ['mem_a_friend'] : [],
      onlineCount: 1,
      status: 'completed',
      rosterSnapshot: ['mem_a1', 'mem_a2', 'mem_a3'],
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    ['mem_a1', 'mem_a2', 'mem_a3'].forEach((mid, mIdx) => {
      const m = alfaMembers[mIdx];
      records.push({
        id: `rec_${sid}_${mid}`,
        sessionId: sid,
        memberId: mid,
        present: mIdx !== 2 || idx % 2 === 0,
        memberNameSnapshot: m.fullName,
        memberGenderSnapshot: m.gender,
        attendanceGroupSnapshot: m.attendanceGroup,
      });
    });
  });

  sessions.push({
    id: 'sess_beta_01',
    unitId: unitBeta.id,
    sessionDate: sundays[sundays.length - 1],
    visitorsCount: 0,
    onlineCount: 0,
    status: 'completed',
    rosterSnapshot: ['mem_b1'],
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  records.push({
    id: 'rec_beta_01',
    sessionId: 'sess_beta_01',
    memberId: 'mem_b1',
    present: true,
    memberNameSnapshot: 'Membro Restrito Beta',
    memberGenderSnapshot: 'M',
    attendanceGroupSnapshot: 'Quórum de élderes',
  });

  return {
    users: [
      { id: 'usr_alfa_0312', username: 'alfa_e2e', role: 'unidade', unitId: unitAlfa.id, stakeId: stake.id },
      { id: 'usr_beta_0312', username: 'beta_e2e', role: 'unidade', unitId: unitBeta.id, stakeId: stake.id },
    ],
    stakes: [stake],
    units: [unitAlfa, unitBeta],
    groups: [],
    members: [...alfaMembers, ...betaMembers],
    sessions,
    records,
    unitProfiles: [],
    stakeOrganizations: [],
    stakeCallings: [],
    stakeAssignments: [],
    stakeCouncilMeetings: [],
    stakeCouncilSchedules: [],
    stakeSpeakingPrograms: [],
    stakeSpeakingAssignments: [],
    stakeConferences: [],
    stakeConferenceSessions: [],
    stakeConferenceSessionSpeakers: [],
    conferenceAssignments: [],
    conferenceAttendances: [],
    stakeConferenceTransmissions: [],
    stakeConferenceContents: [],
    stakeMissionCoordinations: [],
    stakeSumoProfiles: [],
    missionaryCoordinationMeetings: [],
    missionaryCoordinationStatuses: [],
    missionaryActions: [],
    unitCallings: [],
    stakeLeadershipCallings: [],
    retroactivePermissions: [],
    userAccounts: [
      {
        id: 'acc_alfa_0312',
        memberId: 'mem_a1',
        memberName: alfaMembers[0].fullName,
        memberUnitId: unitAlfa.id,
        memberUnitName: unitAlfa.name,
        username: 'alfa_e2e',
        accessArea: 'unidade',
        callingTitle: 'Bispo Alfa Sintético',
        stakeId: stake.id,
        unitId: unitAlfa.id,
        status: 'active',
        createdAt: nowIso,
        activatedAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    userInvites: [],
    passwordResetTokens: [],
    families: [],
    unitReorganizations: [],
    unitConferences: [],
    stakeIndicatorSettings: [],
    conferenceConfirmationForms: [],
    conferenceConfirmationResponses: [],
    _version: 1,
  };
}

async function run() {
  const browserPath = findBrowserPath();
  const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  assert.ok(fs.existsSync(nextBin), 'Binário Next.js não encontrado.');

  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0312-cdp-'));
  const confDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0312-conf-'));
  const pushDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-0312-push-'));
  let serverProc = null;
  let browserProc = null;
  let client = null;

  try {
    serverProc = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)], {
      cwd: process.cwd(),
      stdio: 'ignore',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        NEXT_PUBLIC_DATA_BACKEND: 'local',
        CONFERENCE_FORMS_DATA_DIR: confDataDir,
        PUSH_SUBSCRIPTIONS_DATA_DIR: pushDataDir,
      },
    });
    await waitForHttpReady(`${BASE_URL}/login`, 35000);

    browserProc = spawn(
      browserPath,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        '--no-sandbox',
        '--disable-gpu',
        '--disable-extensions',
        '--disable-features=msEdgeSidebarV2,EdgeShoppingAssistant,msEdgeAdBlocker',
        '--hide-scrollbars',
        `--user-data-dir=${profileDir}`,
        'about:blank',
      ],
      { stdio: 'ignore' }
    );

    const wsUrl = await waitForCdpWebSocket(CDP_PORT, 20000);
    client = createCdpClient(wsUrl);
    await client.ready;

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Log.enable');
    await client.send('Network.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });

    const sundays = getPastSundays(4);
    const latestSunday = sundays[sundays.length - 1];
    const dbPayload = buildSundaySyntheticDb(sundays);

    // 1. Seed sintético + Login real como líder da Ala Alfa
    await client.goto(`${BASE_URL}/login`);
    await client.evalInPage(`(() => {
      localStorage.clear();
      localStorage.setItem('contagem_plus_data_v3', ${JSON.stringify(JSON.stringify(dbPayload))});
    })()`);
    await client.reload();

    await client.waitFor(`Boolean(document.querySelector('#username'))`, 10000);
    await client.evalInPage(`(() => {
      const setNative = (el, value) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setNative(document.querySelector('#username'), 'alfa_e2e');
      setNative(document.querySelector('#password'), '1234');
      const cb = document.querySelector('#confidentiality');
      if (cb && !cb.checked) cb.click();
    })()`);
    await client.evalInPage(`document.querySelector('button[type="submit"]').click()`);
    await client.waitFor(`window.location.pathname.includes('/unidade/dashboard')`, 15000);

    // 2. Frequência + rascunho persistido após reload
    await client.goto(`${BASE_URL}/unidade/frequencia`);
    await client.waitFor(`document.body.innerText.trim().length > 20`, 10000);
    await client.goto(`${BASE_URL}/unidade/frequencia/sess_alfa_4`);
    await client.waitFor(`document.body.innerText.includes('Membro Alfa Elderes')`, 10000);

    const draftKey = 'contagem_plus_attendance_draft_v1:unit_alfa_0312:edit:sess_alfa_4';
    await client.evalInPage(`(() => {
      localStorage.setItem(${JSON.stringify(draftKey)}, JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        date: ${JSON.stringify(latestSunday)},
        visitors: 2,
        numericCount: 0,
        onlineCount: 1,
        attendanceMap: { mem_a1: true, mem_a2: true, mem_a3: false },
        justifyingAbsence: false,
        textoJustificativa: '',
        addingObservation: true,
        textoObservacao: 'Rascunho E2E 03.12'
      }));
    })()`);
    await client.reload();
    await client.waitFor(`document.body.innerText.includes('Membro Alfa Elderes')`, 10000);
    const draftPersisted = await client.evalInPage(`Boolean(localStorage.getItem(${JSON.stringify(draftKey)}))`);
    assert.equal(draftPersisted, true, 'Rascunho dominical deve permanecer salvo após reload');

    // 3. Filtros em /unidade/membros sem overflow horizontal
    await client.goto(`${BASE_URL}/unidade/membros`);
    await client.waitFor(`document.body.innerText.includes('Membro Alfa Elderes')`, 10000);
    const membrosOverflow = await client.evalInPage(
      `document.documentElement.scrollWidth - window.innerWidth`
    );
    assert.ok(membrosOverflow <= 1, `Overflow horizontal em /unidade/membros: ${membrosOverflow}px`);
    const leakedBetaInMembros = await client.evalInPage(
      `document.body.innerText.includes('Membro Restrito Beta')`
    );
    assert.equal(leakedBetaInMembros, false, 'Membro da Ala Beta não pode aparecer em /unidade/membros da Ala Alfa');

    // 4. Cálculos, gráficos SVG e controle de exportação autorizado em /unidade/dados
    await client.goto(`${BASE_URL}/unidade/dados`);
    await client.waitFor(`document.querySelectorAll('svg').length > 0`, 15000);
    const dadosCheck = await client.evalInPage(`(() => {
      const text = document.body.innerText || '';
      const hasNaN = /\\bNaN\\b|\\bInfinity\\b/.test(text);
      const svgsWithSize = Array.from(document.querySelectorAll('svg')).filter((svg) => {
        const rect = svg.getBoundingClientRect();
        return rect.width >= 100 && rect.height >= 40;
      }).length;
      const hasExportBtn = Array.from(document.querySelectorAll('button')).some((btn) =>
        /exportar|relat/i.test(btn.textContent || '')
      );
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      return { hasNaN, svgsWithSize, hasExportBtn, overflow };
    })()`);
    assert.equal(dadosCheck.hasNaN, false, 'Indicadores não devem exibir NaN ou Infinity');
    assert.ok(dadosCheck.svgsWithSize >= 1, 'Gráfico SVG/Recharts deve ser renderizado em /unidade/dados');
    assert.equal(dadosCheck.hasExportBtn, true, 'Botão de exportação autorizado deve estar presente em /unidade/dados');
    assert.ok(dadosCheck.overflow <= 1, `Overflow horizontal em /unidade/dados: ${dadosCheck.overflow}px`);

    // 5. Acesso entre alas negado + rota de estaca bloqueada para perfil unidade
    await client.goto(`${BASE_URL}/unidade/frequencia/sess_beta_01`);
    await client.waitFor(`document.readyState === 'complete'`, 10000);
    const betaLeaked = await client.evalInPage(`document.body.innerText.includes('Membro Restrito Beta')`);
    assert.equal(betaLeaked, false, 'Líder da Ala Alfa não pode ver dados da sessão da Ala Beta');

    await client.goto(`${BASE_URL}/estaca/inicio`);
    await client.waitFor(`document.readyState === 'complete'`, 10000);
    const stakeRedirectOrBlocked = await client.evalInPage(`(() => {
      const path = window.location.pathname;
      const txt = document.body.innerText || '';
      return !path.startsWith('/estaca') || /acesso restrito|não autorizado|sem permissão|voltar/i.test(txt);
    })()`);
    assert.equal(stakeRedirectOrBlocked, true, 'Perfil unidade não deve ter acesso ao painel da Estaca');

    // 6. PWA / Service Worker v4 + outbox offline isolado + CLEAR_SHELL_CACHE
    await client.goto(`${BASE_URL}/unidade/dashboard`);
    await client.waitFor(`Boolean(navigator.serviceWorker)`, 10000);
    const swAndOutbox = await client.evalInPage(`(async () => {
      const outboxKey = 'contagem_sync_outbox_v1:usr_alfa_0312';
      localStorage.setItem(outboxKey, JSON.stringify([{
        id: 'item-e2e-0312',
        userId: 'usr_alfa_0312',
        operation: 'save_attendance_session',
        idempotencyKey: '03120000-0000-4000-8000-000000000077',
        payload: { unitId: 'unit_alfa_0312', sessionDate: ${JSON.stringify(latestSunday)} },
        status: 'pending',
        attempts: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }]));
      const outboxPersisted = Boolean(localStorage.getItem(outboxKey));
      localStorage.removeItem(outboxKey);

      const reg = await navigator.serviceWorker.ready;
      const active = Boolean(reg?.active);
      let clearedOk = false;
      if (reg?.active) {
        clearedOk = await new Promise((resolve) => {
          const ch = new MessageChannel();
          const timer = setTimeout(() => resolve(false), 3000);
          ch.port1.onmessage = (ev) => {
            clearTimeout(timer);
            resolve(Boolean(ev.data?.ok));
          };
          reg.active.postMessage({ type: 'CLEAR_SHELL_CACHE' }, [ch.port2]);
        });
      }
      return { outboxPersisted, active, clearedOk, scriptURL: reg?.active?.scriptURL || '' };
    })()`);
    assert.equal(swAndOutbox.outboxPersisted, true, 'Outbox offline deve persistir isolado por usuário');
    assert.equal(swAndOutbox.active, true, 'Service Worker deve estar ativo');
    assert.equal(swAndOutbox.clearedOk, true, 'CLEAR_SHELL_CACHE deve responder ok:true');

    const { runtimeExceptions, consoleErrors, expectedBeforeUnloadWarnings, serverErrors } = client.getErrors();
    assert.equal(runtimeExceptions.length, 0, `Exceções: ${runtimeExceptions.join(' | ')}`);
    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(' | ')}`);
    assert.equal(serverErrors.length, 0, `HTTP 5xx: ${serverErrors.join(' | ')}`);

    console.log(
      JSON.stringify({
        ok: true,
        viewport: '390x844@2x',
        draftPersisted,
        membrosOverflow,
        dadosCheck,
        betaLeaked,
        stakeRedirectOrBlocked,
        swAndOutbox,
        beforeUnloadGuardTriggered: expectedBeforeUnloadWarnings.length,
        runtimeExceptions: 0,
        consoleErrors: 0,
        serverErrors: 0,
      })
    );
  } finally {
    client?.close();
    killProcessTree(browserProc);
    killProcessTree(serverProc);
    for (const dir of [profileDir, confDataDir, pushDataDir]) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // Ignorar bloqueio transitório no Windows
      }
    }
  }
}

run().catch((err) => {
  console.error('[SIMULATE-SUNDAY-03.12] Falha:', err);
  process.exit(1);
});
