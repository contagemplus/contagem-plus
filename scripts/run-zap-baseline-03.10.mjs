import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ZAP_MODE = 'passive-only';

/**
 * Trava obrigatória anti-terceiros e anti-produção:
 * aceita exclusivamente http://127.0.0.1:<porta> ou http://localhost:<porta>.
 */
export function assertLoopbackTarget(urlString) {
  let parsed;
  try {
    parsed = new URL(String(urlString));
  } catch {
    throw new Error(`Alvo inválido para OWASP ZAP passivo: ${urlString}`);
  }
  if (parsed.protocol !== 'http:') {
    throw new Error(`Protocolo não permitido no ZAP local (${parsed.protocol}). Use apenas http://127.0.0.1.`);
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw new Error(`Alvo externo/produção bloqueado (${host}). Somente loopback local é permitido.`);
  }
  return parsed.origin;
}

/**
 * Mascara cookies, JWTs, Bearer tokens, e-mails, CPFs e chaves antes de exibir ou gravar amostras.
 */
export function redactEvidence(input) {
  if (!input) return '';
  return String(input)
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_JWT]')
    .replace(/\bBearer\s+[A-Za-z0-9._\-~+/=]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/\b((?:cf_admin_session|contagem_local_session|sb-[A-Za-z0-9-]+-auth-token)=)[^;\s&]+/gi, '$1[REDACTED_COOKIE]')
    .replace(/\b(sb_secret_|sbp_|ghp_|gho_|ghu_|ghs_|github_pat_)[A-Za-z0-9_]+/g, '$1[REDACTED]')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[REDACTED_CPF]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '***@***.***')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 300);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Não foi possível alocar porta livre.')));
        return;
      }
      const port = addr.port;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function httpGetJson(urlString, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const req = http.get(urlString, { timeout: timeoutMs }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        if ((res.statusCode || 0) >= 400) {
          reject(new Error(`HTTP ${res.statusCode} em ${urlString}`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error(`Timeout em ${urlString}`)));
    req.on('error', reject);
  });
}

function requestViaZapProxy({ zapPort, targetUrl, method = 'GET', headers = {}, body = null }) {
  assertLoopbackTarget(targetUrl);
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const reqHeaders = {
      Host: parsed.host,
      Connection: 'close',
      ...headers,
    };
    const payload = body !== null ? Buffer.from(body, 'utf8') : null;
    if (payload) {
      reqHeaders['Content-Length'] = String(payload.length);
    }

    const req = http.request(
      {
        host: '127.0.0.1',
        port: zapPort,
        method,
        path: targetUrl,
        headers: reqHeaders,
        timeout: 15000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error(`Timeout proxy ZAP: ${method} ${parsed.pathname}`)));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function waitForHttpReady(urlString, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await new Promise((resolve, reject) => {
        const req = http.get(urlString, { timeout: 2500 }, (res) => {
          res.resume();
          resolve(res.statusCode || 0);
        });
        req.on('timeout', () => req.destroy(new Error('timeout')));
        req.on('error', reject);
      });
      return;
    } catch {
      await sleep(500);
    }
  }
  throw new Error(`Serviço não ficou disponível em ${urlString} após ${timeoutMs}ms.`);
}

async function waitForZapReady(zapBase, timeoutMs = 90000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const data = await httpGetJson(`${zapBase}/JSON/core/view/version/`, 3000);
      if (data && data.version) return data.version;
    } catch {
      await sleep(750);
    }
  }
  throw new Error(`OWASP ZAP daemon não respondeu em ${zapBase} após ${timeoutMs}ms.`);
}

async function waitForPassiveScanDrain(zapBase, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const data = await httpGetJson(`${zapBase}/JSON/pscan/view/recordsToScan/`, 5000);
    const remaining = Number(data?.recordsToScan ?? 0);
    if (remaining === 0) return { drained: true, remaining: 0 };
    await sleep(500);
  }
  const finalData = await httpGetJson(`${zapBase}/JSON/pscan/view/recordsToScan/`, 5000).catch(() => ({
    recordsToScan: -1,
  }));
  return { drained: false, remaining: Number(finalData?.recordsToScan ?? -1) };
}

function extractSetCookiePairs(setCookieHeader) {
  if (!setCookieHeader) return [];
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  return list
    .map((entry) => String(entry).split(';')[0]?.trim())
    .filter(Boolean);
}

const SYNTH_FORM_TOKEN = ['tok', 'zap', '0310', 'synth'].join('-');

function seedSyntheticStore(dataDir) {
  const now = new Date().toISOString();
  const store = {
    forms: [
      {
        id: 'cform-zap-0310',
        token: SYNTH_FORM_TOKEN,
        stakeId: 'stake-zap-0310',
        stakeName: 'Estaca Sintetica ZAP',
        conferenceId: 'conf-zap-0310',
        conferenceTitle: 'Conferencia Sintetica 0310',
        title: 'Confirmacao Sintetica 0310',
        status: 'open',
        sessionIds: ['sess-zap-0310'],
        sessionsSnapshot: [
          {
            id: 'sess-zap-0310',
            title: 'Sessao Geral Sintetica',
            date: '2027-05-16',
            startTime: '10:00',
          },
        ],
        fields: [
          {
            id: 'field_unit',
            label: 'Unidade',
            type: 'select',
            required: true,
            options: ['Ala Sintetica', 'Visitante / Outra unidade'],
            systemRole: 'unit',
          },
          {
            id: 'field_full_name',
            label: 'Nome completo',
            type: 'short_text',
            required: true,
            systemRole: 'full_name',
          },
          {
            id: 'field_birth_date',
            label: 'Data de nascimento',
            type: 'birth_date',
            required: true,
            systemRole: 'birth_date',
          },
        ],
        unitDirectorySnapshot: [
          {
            unitId: 'unit-zap-0310',
            unitName: 'Ala Sintetica',
            members: [
              {
                ref: 'mref_zap_0310_a',
                memberId: 'mem-zap-0310-a',
                fullName: 'Ana Exemplo Sintetica',
                gender: 'F',
              },
            ],
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ],
    responses: [],
  };
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'conference-forms.json'), JSON.stringify(store), 'utf8');
}

function resolveToolPaths() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const javaBin = path.join(localAppData, 'contagem-tools', 'jre21', 'jdk-21.0.13.1+2-jre', 'bin', 'java.exe');
  const zapJar = path.join(localAppData, 'contagem-tools', 'zap', 'ZAP_2.17.1', 'zap-2.17.1.jar');
  if (!fs.existsSync(javaBin)) {
    throw new Error(`OpenJDK JRE 21 não encontrado em ${javaBin}`);
  }
  if (!fs.existsSync(zapJar)) {
    throw new Error(`OWASP ZAP 2.17.1 não encontrado em ${zapJar}`);
  }
  return { javaBin, zapJar, zapDir: path.dirname(zapJar) };
}

function aggregateAlerts(rawAlerts) {
  const byRisk = { High: 0, Medium: 0, Low: 0, Informational: 0 };
  const grouped = new Map();

  for (const alert of rawAlerts) {
    const risk = byRisk[alert.risk] !== undefined ? alert.risk : 'Informational';
    byRisk[risk] += 1;
    const key = `${alert.pluginId}:${alert.risk}`;
    const existing = grouped.get(key) || {
      pluginId: String(alert.pluginId || ''),
      name: redactEvidence(alert.name || alert.alert || ''),
      risk,
      confidence: String(alert.confidence || ''),
      cweid: String(alert.cweid || ''),
      wascid: String(alert.wascid || ''),
      count: 0,
      samplePaths: [],
      sampleParam: redactEvidence(alert.param || ''),
    };
    existing.count += 1;
    try {
      const p = new URL(alert.url).pathname;
      if (existing.samplePaths.length < 4 && !existing.samplePaths.includes(p)) {
        existing.samplePaths.push(p);
      }
    } catch {
      // ignora URL malformada
    }
    grouped.set(key, existing);
  }

  const order = { High: 0, Medium: 1, Low: 2, Informational: 3 };
  const findings = Array.from(grouped.values()).sort(
    (a, b) => (order[a.risk] ?? 9) - (order[b.risk] ?? 9) || Number(a.pluginId) - Number(b.pluginId)
  );

  return { byRisk, totalAlerts: rawAlerts.length, uniquePlugins: findings.length, findings };
}

async function runCli() {
  const { javaBin, zapJar, zapDir } = resolveToolPaths();
  const rootDir = process.cwd();
  const nextBin = path.join(rootDir, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!fs.existsSync(path.join(rootDir, '.next', 'BUILD_ID'))) {
    throw new Error('Build de produção (.next/BUILD_ID) ausente. Execute npm run build antes.');
  }

  const appPort = await getFreePort();
  const zapPort = await getFreePort();
  const appBase = assertLoopbackTarget(`http://127.0.0.1:${appPort}`);
  const zapBase = `http://127.0.0.1:${zapPort}`;

  const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-zap-data-'));
  const tmpZapDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-zap-home-'));
  const secret = crypto.randomBytes(32).toString('hex');

  let nextProc = null;
  let zapProc = null;

  try {
    seedSyntheticStore(tmpDataDir);

    nextProc = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(appPort)], {
      cwd: rootDir,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        CONFERENCE_FORMS_DATA_DIR: tmpDataDir,
        CONFERENCE_FORMS_SECRET: secret,
        LOCAL_SESSION_SECRET: secret,
        NEXT_PUBLIC_DATA_BACKEND: 'local',
      },
      stdio: 'ignore',
    });

    await waitForHttpReady(`${appBase}/api/health`);

    zapProc = spawn(
      javaBin,
      [
        '-Xmx1024m',
        '-jar',
        zapJar,
        '-daemon',
        '-host',
        '127.0.0.1',
        '-port',
        String(zapPort),
        '-dir',
        tmpZapDir,
        '-config',
        'api.disablekey=true',
        '-config',
        'database.recoverylog=false',
        '-config',
        'connection.timeoutInSecs=15',
      ],
      { cwd: zapDir, stdio: 'ignore' }
    );

    const zapVersion = await waitForZapReady(zapBase);
    const routeResults = [];
    const record = (label, method, route, status) => {
      routeResults.push({ label, method, route, status });
    };

    // 1. Rotas deslogadas (16)
    const anonGetRoutes = [
      '/',
      '/login',
      '/esqueci-senha',
      '/convite/tok-synth-0310',
      '/redefinir-senha/tok-synth-0310',
      '/confirmar-presenca/tok-zap-0310-synth',
      '/manifest.json',
      '/robots.txt',
      '/sw.js',
      '/offline.html',
      '/api/health',
      '/api/auth/me',
      '/api/conference-forms?conferenceId=conf-zap-0310',
      '/api/conference-forms/tok-zap-0310-synth',
      '/api/conference-forms/tok-zap-0310-synth/members?unit=Ala%20Sintetica&q=Ana',
      '/api/notifications/push/subscribe',
    ];

    for (const route of anonGetRoutes) {
      const res = await requestViaZapProxy({ zapPort, targetUrl: `${appBase}${route}` });
      record('anon', 'GET', route, res.status);
    }

    // 2. Login local sintético + sessão admin sintética via proxy ZAP (valida Set-Cookie!)
    const cookieJar = [];
    const loginRes = await requestViaZapProxy({
      zapPort,
      targetUrl: `${appBase}/api/auth/login`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'usr-zap-estaca',
        username: 'estaca_zap_synth',
        role: 'estaca',
        stakeId: 'stake-zap-0310',
        status: 'active',
        rememberMe: false,
      }),
    });
    record('auth-setup', 'POST', '/api/auth/login', loginRes.status);
    cookieJar.push(...extractSetCookiePairs(loginRes.headers['set-cookie']));

    const adminRes = await requestViaZapProxy({
      zapPort,
      targetUrl: `${appBase}/api/conference-forms/session`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'usr-zap-estaca',
        role: 'estaca',
        stakeId: 'stake-zap-0310',
        canManage: true,
      }),
    });
    record('auth-setup', 'POST', '/api/conference-forms/session', adminRes.status);
    cookieJar.push(...extractSetCookiePairs(adminRes.headers['set-cookie']));

    const cookieHeader = cookieJar.join('; ');
    const authGetRoutes = [
      '/api/auth/me',
      '/api/conference-forms?conferenceId=conf-zap-0310',
      '/unidade/dashboard',
      '/estaca/inicio',
    ];
    for (const route of authGetRoutes) {
      const res = await requestViaZapProxy({
        zapPort,
        targetUrl: `${appBase}${route}`,
        headers: cookieHeader ? { Cookie: cookieHeader } : {},
      });
      record('authenticated-synthetic', 'GET', route, res.status);
    }

    // 3. Controle CSRF cross-site (POST /api/auth/logout -> 403)
    const csrfRes = await requestViaZapProxy({
      zapPort,
      targetUrl: `${appBase}/api/auth/logout`,
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    });
    record('csrf-probe', 'POST', '/api/auth/logout', csrfRes.status);

    // 4. Aguardar fila do scanner passivo zerar
    const pscan = await waitForPassiveScanDrain(zapBase, 60000);
    const alertsResp = await httpGetJson(
      `${zapBase}/JSON/alert/view/alerts/?baseurl=${encodeURIComponent(appBase)}&start=0&count=500`,
      15000
    );
    const rawAlerts = Array.isArray(alertsResp?.alerts) ? alertsResp.alerts : [];
    const summary = aggregateAlerts(rawAlerts);

    const report = {
      mode: ZAP_MODE,
      zapVersion,
      target: appBase,
      passiveDrain: pscan,
      routesScanned: routeResults.length,
      routeResults,
      ...summary,
    };

    console.log(JSON.stringify(report, null, 2));
  } finally {
    await httpGetJson(`${zapBase}/JSON/core/action/shutdown/`, 4000).catch(() => {});
    if (zapProc && !zapProc.killed) {
      try {
        zapProc.kill();
      } catch {}
    }
    if (nextProc && !nextProc.killed) {
      try {
        nextProc.kill();
      } catch {}
    }
    await sleep(500);
    fs.rmSync(tmpDataDir, { recursive: true, force: true });
    fs.rmSync(tmpZapDir, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  runCli().catch((err) => {
    console.error(`[ZAP 03.10] Falha: ${redactEvidence(err?.message || String(err))}`);
    process.exit(1);
  });
}
