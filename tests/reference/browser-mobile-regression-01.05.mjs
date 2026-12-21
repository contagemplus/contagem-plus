import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = 3198;
const CDP_PORT = 9334;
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
  throw new Error('Nenhum navegador Chromium/Edge encontrado para executar verificação mobile.');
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
      // Navegador ainda iniciando
    }
    await sleep(250);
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
    // Ignorar erro se o processo já terminou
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
      if (msg.error) {
        reject(new Error(msg.error.message || 'Erro CDP'));
      } else {
        resolve(msg.result);
      }
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const details = msg.params?.exceptionDetails;
      runtimeExceptions.push(details?.exception?.description || details?.text || 'Exceção de runtime');
    } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
      consoleErrors.push(msg.params?.entry?.text || 'Log error');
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
          'Falha em Runtime.evaluate'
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
    throw new Error(`Timeout aguardando condição no DOM: ${predicateExpr}`);
  }

  return {
    ready,
    send,
    evalInPage,
    waitFor,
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
        // Ignorar falha ao fechar socket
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

function buildSyntheticPayload(sundayIso) {
  const nowIso = new Date().toISOString();
  const stake = {
    id: 'stake_mob_01',
    name: 'Estaca Sintética Mobile',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const unit1 = { id: 'unit_mob_01', name: 'Ala Horizonte Mobile', active: true, stakeId: stake.id };
  const unit2 = { id: 'unit_mob_02', name: 'Ala Aurora Mobile', active: true, stakeId: stake.id };
  const members = [
    {
      id: 'mem_mob_01',
      unitId: unit1.id,
      fullName: 'Membro Sintético Alfa',
      gender: 'M',
      ageRange: '31-45',
      attendanceGroup: 'Quórum de élderes',
      participatesInAttendance: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'mem_mob_02',
      unitId: unit1.id,
      fullName: 'Membro Sintético Beta',
      gender: 'F',
      ageRange: '31-45',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'mem_mob_03',
      unitId: unit2.id,
      fullName: 'Membro Sintético Gama',
      gender: 'M',
      ageRange: '31-45',
      attendanceGroup: 'Quórum de élderes',
      participatesInAttendance: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const unitUser = {
    id: 'usr_mob_unit',
    username: 'horizonte_mob',
    role: 'unidade',
    unitId: unit1.id,
    stakeId: stake.id,
  };
  const stakeUser = {
    id: 'usr_mob_stake',
    username: 'estaca_mob',
    role: 'estaca',
    stakeId: stake.id,
  };
  const userAccounts = [
    {
      id: 'acc_mob_unit',
      memberId: members[0].id,
      memberName: members[0].fullName,
      memberUnitId: unit1.id,
      memberUnitName: unit1.name,
      username: unitUser.username,
      accessArea: 'unidade',
      callingTitle: 'Bispo Teste',
      stakeId: stake.id,
      unitId: unit1.id,
      status: 'active',
      createdAt: nowIso,
      activatedAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'acc_mob_stake',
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
    {
      id: 'acc_mob_hc',
      memberId: members[2].id,
      memberName: members[2].fullName,
      memberUnitId: unit2.id,
      memberUnitName: unit2.name,
      username: 'sumo_mob',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: stake.id,
      highCouncilDetails: {
        responsibleUnitId: unit1.id,
        responsibleUnitName: unit1.name,
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro',
        responsibleCounselorName: members[0].fullName,
        responsibilities: ['VA_BATISMO', 'RT_SACRAMENTAL'],
        isAuditor: false,
      },
      status: 'active',
      permissions: { accessMode: 'restrito', modules: { stake_home: true }, unitFullAccess: false },
      createdAt: nowIso,
      activatedAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const session = {
    id: 'sess_mob_01',
    unitId: unit1.id,
    sessionDate: sundayIso,
    visitorsCount: 1,
    identifiedVisitorIds: [],
    onlineCount: 0,
    status: 'completed',
    rosterSnapshot: [members[0].id, members[1].id],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const records = [
    {
      id: 'rec_mob_01',
      sessionId: session.id,
      memberId: members[0].id,
      present: true,
      memberNameSnapshot: members[0].fullName,
      memberGenderSnapshot: 'M',
      attendanceGroupSnapshot: 'Quórum de élderes',
    },
    {
      id: 'rec_mob_02',
      sessionId: session.id,
      memberId: members[1].id,
      present: true,
      memberNameSnapshot: members[1].fullName,
      memberGenderSnapshot: 'F',
      attendanceGroupSnapshot: 'Sociedade de Socorro',
    },
  ];
  const ata = {
    id: 'ata_mob_01',
    unitId: unit1.id,
    unitName: unit1.name,
    date: sundayIso,
    meetingType: 'regular',
    status: 'finalized',
    presiding: 'Líder Sintético Presidindo',
    conducting: 'Líder Sintético Dirigindo',
    announcements: 'Anúncio sintético de validação mobile.',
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
      members,
      families: [],
      users: [unitUser, stakeUser],
      userAccounts,
      sessions: [session],
      records,
      unitProfiles: [{ unitId: unit1.id, unitName: unit1.name, stakeId: stake.id }],
      unitCallings: [],
      retroactivePermissions: [],
      unitReorganizations: [],
      stakeLeadershipCallings: [],
    },
    atas: [ata],
    unitUser,
    stakeUser,
  };
}

async function run() {
  if (!fs.existsSync(path.resolve('.next'))) {
    throw new Error('Diretório .next ausente. Execute "npm run build" antes da verificação mobile.');
  }

  const serverProc = spawn(
    process.execPath,
    [path.resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)],
    { stdio: 'pipe' }
  );
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-mob-0105-'));
  let browserProc;
  let cdp;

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

    const payload = buildSyntheticPayload(getLastPastSundayIso());
    await sleep(300);
    await cdp.send('Page.navigate', { url: `${BASE_URL}/login` });
    await cdp.waitFor(`window.location.href.startsWith('${BASE_URL}') && document.readyState === 'complete'`, 30000);
    await sleep(500);

    const viewports = [
      { width: 320, height: 720 },
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
    ];

    const routeMatrix = [
      { auth: null, path: '/login' },
      { auth: 'unit', path: '/unidade/dashboard' },
      { auth: 'unit', path: '/unidade/frequencia' },
      { auth: 'unit', path: '/unidade/atas' },
      { auth: 'unit', path: '/unidade/atas/nova' },
      { auth: 'unit', path: '/unidade/atas/ata_mob_01' },
      { auth: 'unit', path: '/unidade/atas/ata_mob_01/editar' },
      { auth: 'unit', path: '/unidade/membros/missao' },
      { auth: 'stake', path: '/estaca/inicio' },
      { auth: 'stake', path: '/estaca/dados' },
      { auth: 'stake', path: '/estaca/gestao' },
      { auth: 'stake', path: '/estaca/gestao/unidades' },
      { auth: 'stake', path: '/estaca/gestao/unidades/reorganizar' },
      { auth: 'stake', path: '/estaca/gestao/unidades/reorganizacoes' },
      { auth: 'stake', path: '/estaca/gestao/contas/novo' },
      { auth: 'stake', path: '/estaca/gestao/contas/editar' },
      { auth: 'stake', path: '/estaca/sumo/guia-atuacao/editar' },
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

      cdp.clearErrors();
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await cdp.send('Page.navigate', { url: `${BASE_URL}${r.path}` });
      await cdp.waitFor(`document.readyState === 'complete'`, 25000);
      await sleep(800);

      for (const vp of viewports) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 2,
          mobile: true,
        });
        await sleep(150);

        const metrics = await cdp.evalInPage(`(() => {
          const docEl = document.documentElement;
          const body = document.body;
          const innerW = window.innerWidth;
          const scrollW = Math.max(docEl.scrollWidth, body ? body.scrollWidth : 0);
          return {
            overflow: scrollW - innerW,
            textLen: (body?.innerText || '').trim().length,
            hasNextError: Boolean(document.querySelector('#__next_error__') || (body?.innerText || '').includes('Application error:')),
          };
        })()`);

        const errs = cdp.getErrors();
        assert.equal(errs.runtimeExceptions.length, 0, `${r.path} (${vp.width}px) runtime errors: ${errs.runtimeExceptions.join('; ')}`);
        assert.equal(errs.consoleErrors.length, 0, `${r.path} (${vp.width}px) console errors: ${errs.consoleErrors.join('; ')}`);
        assert.equal(errs.serverErrors.length, 0, `${r.path} (${vp.width}px) HTTP 5xx: ${errs.serverErrors.join('; ')}`);
        assert.equal(metrics.hasNextError, false, `${r.path} (${vp.width}px) Next error boundary triggered`);
        assert.ok(metrics.textLen >= 20, `${r.path} (${vp.width}px) rendered empty body`);
        assert.ok(metrics.overflow <= 1, `${r.path} (${vp.width}px) horizontal overflow: ${metrics.overflow}px`);
      }
    }

    // Verificação interativa: montar HighCouncilAccountFields em /estaca/gestao/contas/editar
    await cdp.evalInPage(`(() => {
      localStorage.clear();
      localStorage.setItem('contagem_plus_data_v3', ${JSON.stringify(JSON.stringify(payload.dbData))});
      localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(payload.stakeUser))});
    })()`);
    cdp.clearErrors();
    await cdp.send('Page.navigate', { url: `${BASE_URL}/estaca/gestao/contas/editar` });
    await cdp.waitFor(`document.readyState === 'complete'`);
    await sleep(700);

    // Seleciona "Sumo Conselheiro" na busca rápida
    await cdp.evalInPage(`(() => {
      const searchInput = document.querySelector('input[type="search"]');
      if (!searchInput) throw new Error('Campo de busca rápida não encontrado');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(searchInput, 'Sumo');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await cdp.waitFor(`Array.from(document.querySelectorAll('button')).some((b) => (b.innerText || '').includes('sumo_mob'))`);
    await cdp.evalInPage(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').includes('sumo_mob'));
      btn.click();
    })()`);
    await cdp.waitFor(`(document.body.textContent || '').includes('Visão de Área') && Boolean(document.getElementById('switch-auditoria-edit'))`);

    for (const vp of viewports) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await sleep(150);
      const hcMetrics = await cdp.evalInPage(`(() => {
        const innerW = window.innerWidth;
        const scrollW = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
        return {
          overflow: scrollW - innerW,
          hasAuditorSwitch: Boolean(document.getElementById('switch-auditoria-edit')),
        };
      })()`);
      assert.equal(hcMetrics.hasAuditorSwitch, true, 'HighCouncilAccountFields deve estar montado');
      assert.ok(hcMetrics.overflow <= 1, `HighCouncilAccountFields (${vp.width}px) overflow: ${hcMetrics.overflow}px`);
    }

    const hcErrs = cdp.getErrors();
    assert.equal(hcErrs.runtimeExceptions.length, 0, `HighCouncilAccountFields runtime errors: ${hcErrs.runtimeExceptions.join('; ')}`);
    assert.equal(hcErrs.consoleErrors.length, 0, `HighCouncilAccountFields console errors: ${hcErrs.consoleErrors.join('; ')}`);
    assert.equal(hcErrs.serverErrors.length, 0, `HighCouncilAccountFields HTTP 5xx: ${hcErrs.serverErrors.join('; ')}`);

    console.log(`MOBILE_REGRESSION_PASS: ${routeMatrix.length} routes x ${viewports.length} viewports + HighCouncilAccountFields interactive check (0px overflow, 0 errors).`);
  } finally {
    if (cdp) cdp.close();
    killProcessTree(browserProc);
    killProcessTree(serverProc);
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignorar limpeza temporária
    }
  }
}

run().catch((err) => {
  console.error('MOBILE_REGRESSION_FAIL:', err);
  process.exitCode = 1;
});
