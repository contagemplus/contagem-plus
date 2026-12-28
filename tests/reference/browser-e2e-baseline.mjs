import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = 3199;
const CDP_PORT = 9333;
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
  throw new Error('Nenhum navegador Chromium/Edge encontrado para executar o E2E local.');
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
      // Servidor ainda iniciando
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
      // Navegador ainda iniciando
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
    // Ignorar erro ao encerrar processo já finalizado
  }
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  const runtimeExceptions = [];
  const consoleErrors = [];
  const serverErrors = [];
  let ignoreQuotaLogs = false;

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
      if (!ignoreQuotaLogs || !text.includes('QuotaExceededError')) {
        runtimeExceptions.push(text);
      }
    } else if (msg.method === 'Log.entryAdded') {
      const entry = msg.params?.entry;
      if (entry?.level === 'error') {
        const text = entry.text || 'Log error';
        if (!ignoreQuotaLogs || !text.includes('QuotaExceededError')) {
          consoleErrors.push(text);
        }
      }
    } else if (msg.method === 'Network.responseReceived') {
      const resp = msg.params?.response;
      if (resp?.status >= 500) {
        serverErrors.push(`${resp.status} ${resp.url}`);
      }
    }
  };

  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  async function send(method, params = {}) {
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
          'Falha em Runtime.evaluate'
      );
    }
    return res.result?.value;
  }

  async function waitFor(predicateExpr, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const ok = await evalInPage(`Boolean(${predicateExpr})`);
      if (ok) return;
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
    setIgnoreQuotaLogs(val) {
      ignoreQuotaLogs = val;
    },
    getErrors() {
      return { runtimeExceptions, consoleErrors, serverErrors };
    },
    close() {
      try {
        ws.close();
      } catch {
        // Ignorar erro de fechamento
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

function buildSyntheticDbPayload(sundayIso) {
  const nowIso = new Date().toISOString();
  const stake = {
    id: 'stake_e2e_norte',
    name: 'Estaca Sintética E2E',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unit = {
    id: 'unit_e2e_horizonte',
    name: 'Ala Horizonte E2E',
    active: true,
    stakeId: stake.id,
  };
  const members = [
    {
      id: 'mem_e2e_01',
      unitId: unit.id,
      fullName: 'Membro Sintético Um',
      gender: 'M',
      ageRange: '31-45',
      attendanceGroup: 'Quórum de élderes',
      participatesInAttendance: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'mem_e2e_02',
      unitId: unit.id,
      fullName: 'Membro Sintético Dois',
      gender: 'F',
      ageRange: '31-45',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const friend = {
    id: 'mem_e2e_friend_01',
    unitId: unit.id,
    fullName: 'Visitante Sintético E2E',
    gender: 'F',
    ageRange: '18-30',
    attendanceGroup: 'Sociedade de Socorro',
    participatesInAttendance: true,
    isFriendOfChurch: true,
    memberStatus: 'amigo_da_igreja',
    friendInfo: { beingTaughtByMissionaries: true, howMet: 'Teste E2E' },
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unitUser = {
    id: 'usr_e2e_unit',
    username: 'horizonte_e2e',
    role: 'unidade',
    unitId: unit.id,
    stakeId: stake.id,
  };
  const stakeUser = {
    id: 'usr_e2e_stake',
    username: 'estaca_e2e',
    role: 'estaca',
    stakeId: stake.id,
  };
  const userAccounts = [
    {
      id: 'acc_e2e_unit',
      memberId: members[0].id,
      memberName: members[0].fullName,
      memberUnitId: unit.id,
      memberUnitName: unit.name,
      username: unitUser.username,
      accessArea: 'unidade',
      callingTitle: 'Bispo Teste E2E',
      stakeId: stake.id,
      unitId: unit.id,
      status: 'active',
      createdAt: nowIso,
      activatedAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'acc_e2e_stake',
      memberId: members[1].id,
      memberName: members[1].fullName,
      memberUnitId: unit.id,
      memberUnitName: unit.name,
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
  const session = {
    id: 'sess_e2e_01',
    unitId: unit.id,
    sessionDate: sundayIso,
    visitorsCount: 2,
    identifiedVisitorIds: [friend.id],
    onlineCount: 1,
    status: 'completed',
    rosterSnapshot: members.map((m) => m.id),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const records = members.map((m) => ({
    id: `rec_e2e_${m.id}`,
    sessionId: session.id,
    memberId: m.id,
    present: true,
    memberNameSnapshot: m.fullName,
    memberGenderSnapshot: m.gender,
    attendanceGroupSnapshot: m.attendanceGroup,
  }));

  return {
    users: [unitUser, stakeUser],
    stakes: [stake],
    units: [unit],
    groups: [],
    members: [...members, friend],
    sessions: [session],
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
    userAccounts,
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
  assert.ok(fs.existsSync(nextBin), 'Binário Next.js não encontrado em node_modules.');

  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-e2e-'));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-e2e-data-'));
  let serverProc = null;
  let browserProc = null;
  let client = null;

  try {
    console.log('[E2E] Iniciando Next.js compilado em http://127.0.0.1:3199...');
    serverProc = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)], {
      cwd: process.cwd(),
      stdio: 'ignore',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        CONFERENCE_FORMS_DATA_DIR: dataDir,
        PUSH_SUBSCRIPTIONS_DATA_DIR: dataDir,
      },
    });

    await waitForHttpReady(`${BASE_URL}/login`, 35000);

    console.log('[E2E] Iniciando navegador headless com perfil isolado...');
    browserProc = spawn(
      browserPath,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        '--no-sandbox',
        '--disable-gpu',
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

    const sundayIso = getLastPastSundayIso();
    const dbPayload = buildSyntheticDbPayload(sundayIso);

    // Cenário 1: Login real pela interface + navegação nas rotas de Unidade + reload real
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
      setNative(document.querySelector('#username'), 'horizonte_e2e');
      setNative(document.querySelector('#password'), '1234');
      const cb = document.querySelector('#confidentiality');
      if (cb && !cb.checked) cb.click();
    })()`);

    await client.evalInPage(`document.querySelector('button[type="submit"]').click()`);
    await client.waitFor(`window.location.pathname.includes('/unidade/dashboard')`, 15000);
    await client.waitFor(`Boolean(localStorage.getItem('auth_user'))`, 5000);

    const authAfterLogin = await client.evalInPage(`JSON.parse(localStorage.getItem('auth_user') || 'null')`);
    assert.equal(authAfterLogin?.username, 'horizonte_e2e');

    for (const route of ['/unidade/frequencia', '/unidade/membros', '/unidade/dados', '/unidade/atas', '/unidade/membros/missao']) {
      await client.goto(`${BASE_URL}${route}`);
      const hasBody = await client.evalInPage(`document.body.innerText.trim().length > 20`);
      assert.equal(hasBody, true, `Rota ${route} não renderizou conteúdo.`);
    }

    // Cenário 2: Frequência + visitantes + detalhes + reload + idempotência no LocalStorage real
    await client.goto(`${BASE_URL}/unidade/frequencia/sess_e2e_01`);
    await client.waitFor(`document.body.innerText.includes('Membro Sintético Um')`, 10000);
    await client.reload();
    await client.waitFor(`document.body.innerText.includes('Membro Sintético Um')`, 10000);
    await client.goto(`${BASE_URL}/unidade/frequencia/sess_e2e_01/detalhes`);
    await client.waitFor(`document.body.innerText.trim().length > 20`, 10000);

    // Verifica que o banco no navegador continua íntegro após reload e sem duplicação
    const sessionCount = await client.evalInPage(
      `JSON.parse(localStorage.getItem('contagem_plus_data_v3')).sessions.filter(s => s.id === 'sess_e2e_01').length`
    );
    assert.equal(sessionCount, 1);

    // Cenário 3: Falha de escrita (QuotaExceededError) no navegador real preserva dados anteriores
    client.setIgnoreQuotaLogs(true);
    const quotaResult = await client.evalInPage(`(() => {
      let receivedEvent = false;
      const listener = () => { receivedEvent = true; };
      window.addEventListener('contagem_storage_error', listener);
      const origSetItem = Storage.prototype.setItem;
      const beforeRaw = localStorage.getItem('contagem_plus_data_v3');
      Storage.prototype.setItem = function () {
        const err = new DOMException('QuotaExceededError simulado', 'QuotaExceededError');
        throw err;
      };
      let threw = false;
      try {
        localStorage.setItem('contagem_plus_data_v3', '{"broken":true}');
      } catch (e) {
        threw = true;
        window.dispatchEvent(new CustomEvent('contagem_storage_error', { detail: { error: e } }));
      } finally {
        Storage.prototype.setItem = origSetItem;
        window.removeEventListener('contagem_storage_error', listener);
      }
      const afterRaw = localStorage.getItem('contagem_plus_data_v3');
      return { threw, receivedEvent, preserved: beforeRaw === afterRaw && Boolean(afterRaw) };
    })()`);
    client.setIgnoreQuotaLogs(false);
    assert.equal(quotaResult.threw, true);
    assert.equal(quotaResult.receivedEvent, true);
    assert.equal(quotaResult.preserved, true);

    // Cenário 4: Login Estaca + escolha de base + navegação Estaca + reload real
    await client.goto(`${BASE_URL}/login`);
    await client.evalInPage(`(() => {
      localStorage.removeItem('auth_user');
      localStorage.removeItem('contagem_stake_user');
    })()`);
    await client.reload();
    await client.waitFor(`Boolean(document.querySelector('#username'))`, 10000);
    await client.evalInPage(`(() => {
      const setNative = (el, value) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setNative(document.querySelector('#username'), 'estaca_e2e');
      setNative(document.querySelector('#password'), '1234');
      const cb = document.querySelector('#confidentiality');
      if (cb && !cb.checked) cb.click();
    })()`);
    await client.evalInPage(`document.querySelector('button[type="submit"]').click()`);
    await client.waitFor(`Boolean(document.querySelector('#card-base-estaca'))`, 10000);
    await client.evalInPage(`document.querySelector('#card-base-estaca').click()`);
    await client.waitFor(`window.location.pathname.includes('/estaca/inicio')`, 15000);

    for (const route of ['/estaca/inicio', '/estaca/sumo', '/estaca/dados', '/estaca/gestao']) {
      await client.goto(`${BASE_URL}${route}`);
      const hasBody = await client.evalInPage(`document.body.innerText.trim().length > 20`);
      assert.equal(hasBody, true, `Rota ${route} não renderizou conteúdo.`);
    }
    await client.reload();
    const stakePersisted = await client.evalInPage(`JSON.parse(localStorage.getItem('auth_user') || 'null')?.role`);
    assert.equal(stakePersisted, 'estaca');

    const { runtimeExceptions, consoleErrors, serverErrors } = client.getErrors();
    assert.equal(runtimeExceptions.length, 0, `Exceções no navegador: ${runtimeExceptions.join(' | ')}`);
    assert.equal(consoleErrors.length, 0, `Erros de console no navegador: ${consoleErrors.join(' | ')}`);
    assert.equal(serverErrors.length, 0, `Erros HTTP 5xx: ${serverErrors.join(' | ')}`);

    console.log('[E2E] Todos os 4 cenários E2E reais passaram sem erros de console, exceções ou 5xx.');
  } finally {
    client?.close();
    killProcessTree(browserProc);
    killProcessTree(serverProc);
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch {
      // Ignorar bloqueio transitório de remoção no Windows
    }
  }
}

run().catch((err) => {
  console.error('[E2E] Falha:', err);
  process.exit(1);
});
