import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const APP_PORT = 3197;
const BASE_URL = `http://127.0.0.1:${APP_PORT}`;
const TIERS = [10, 30, 100];
const HOLD_DURATION = process.env.K6_HOLD_DURATION || '15s';
const K6_SCRIPT = path.join(process.cwd(), 'tests', 'load', 'k6-contagem-plus.js');

function findK6Binary() {
  const candidate = path.join(
    process.env.LOCALAPPDATA || '',
    'contagem-tools',
    'k6',
    process.platform === 'win32' ? 'k6.exe' : 'k6'
  );
  if (candidate && fs.existsSync(candidate)) return candidate;
  const check = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['k6'], {
    encoding: 'utf8',
  });
  if (check.status === 0 && check.stdout.trim()) {
    return check.stdout.trim().split(/\r?\n/)[0];
  }
  throw new Error('Binário k6 não encontrado em %LOCALAPPDATA%\\contagem-tools\\k6 nem no PATH.');
}

function signToken(payload, secret) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttpReady(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status >= 200 && res.status < 500) return;
    } catch {
      // aguardando inicialização
    }
    await sleep(300);
  }
  throw new Error(`Timeout aguardando servidor HTTP em ${url}`);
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
    // já encerrado
  }
}

function sampleProcessMetrics(pid) {
  if (!pid || process.platform !== 'win32') return null;
  const res = spawnSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if ($p) { Write-Output "$($p.WorkingSet64),$($p.CPU)" }`,
    ],
    { encoding: 'utf8', timeout: 3000 }
  );
  if (res.status !== 0 || !res.stdout.trim()) return null;
  const [wsStr, cpuStr] = res.stdout.trim().split(',');
  const rssMb = Number(wsStr) / (1024 * 1024);
  const cpuSec = Number(cpuStr);
  if (!Number.isFinite(rssMb)) return null;
  return {
    rssMb: Number(rssMb.toFixed(1)),
    cpuSec: Number.isFinite(cpuSec) ? Number(cpuSec.toFixed(2)) : null,
  };
}

function getMetricValue(summary, name, key) {
  const metric = summary?.metrics?.[name];
  if (!metric) return null;
  const vals = metric.values || metric;
  let v = vals?.[key];
  if (v === undefined && key === 'rate') {
    v = vals?.value;
  }
  if (v === undefined && key === 'rate' && typeof vals?.passes === 'number' && typeof vals?.fails === 'number') {
    const total = vals.passes + vals.fails;
    v = total > 0 ? vals.passes / total : 0;
  }
  return typeof v === 'number' ? Number(v.toFixed(2)) : null;
}

function getMetricCount(summary, name) {
  const metric = summary?.metrics?.[name];
  if (!metric) return 0;
  const vals = metric.values || metric;
  return typeof vals?.count === 'number' ? vals.count : 0;
}

async function getTotalResponses(conferenceId, adminCookieHeader) {
  const res = await fetch(
    `${BASE_URL}/api/conference-forms?conferenceId=${encodeURIComponent(conferenceId)}&limit=1&offset=0`,
    { headers: { Cookie: adminCookieHeader } }
  );
  if (!res.ok) {
    throw new Error(`Falha ao consultar totalResponses: HTTP ${res.status}`);
  }
  const data = await res.json();
  return Number(data.totalResponses ?? 0);
}

async function runK6Tier(k6Bin, envVars, summaryPath) {
  return await new Promise((resolve, reject) => {
    const child = spawn(
      k6Bin,
      [
        'run',
        '--quiet',
        '--summary-trend-stats=min,med,avg,p(90),p(95),p(99),max',
        '--summary-export',
        summaryPath,
        K6_SCRIPT,
      ],
      {
        env: { ...process.env, ...envVars },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += String(d);
    });
    child.stderr.on('data', (d) => {
      stderr += String(d);
    });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

async function run() {
  const label = process.argv[2] || 'baseline';
  if (!fs.existsSync(path.join(process.cwd(), '.next', 'BUILD_ID'))) {
    throw new Error('Build .next ausente. Execute `npm run build` antes do teste k6.');
  }

  const k6Bin = findK6Binary();
  const k6Version = spawnSync(k6Bin, ['version'], { encoding: 'utf8' }).stdout.trim();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contagem-k6-0308-'));
  const ephemeralSecret = crypto.randomBytes(32).toString('hex');

  const conferenceId = 'conf_k6_0308';
  const sessionId = 'csess_k6_0308';
  const formToken = 'k6-load-token-0308-synthetic';
  const stakeId = 'stake_k6_0308';
  const exp = Date.now() + 2 * 3600 * 1000;

  const adminToken = signToken(
    {
      userId: 'usr_k6_admin',
      role: 'estaca',
      stakeId,
      canManage: true,
      exp,
    },
    ephemeralSecret
  );
  const sessionToken = signToken(
    {
      userId: 'usr_k6_admin',
      username: 'estaca_k6_synth',
      role: 'estaca',
      stakeId,
      exp,
    },
    ephemeralSecret
  );

  const adminCookieHeader = `cf_admin_session=${adminToken}`;
  const sessionCookieHeader = `contagem_session=${sessionToken}`;

  const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  const server = spawn(
    process.execPath,
    [nextBin, 'start', '-H', '127.0.0.1', '-p', String(APP_PORT)],
    {
      stdio: 'ignore',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        NEXT_PUBLIC_DATA_BACKEND: 'local',
        CONFERENCE_FORMS_DATA_DIR: tmpDir,
        CONFERENCE_FORMS_SECRET: ephemeralSecret,
        SESSION_SIGNING_SECRET: ephemeralSecret,
      },
    }
  );

  try {
    await waitForHttpReady(`${BASE_URL}/api/health`, 30000);

    // Seed formulário sintético via API administrativa
    const seedRes = await fetch(`${BASE_URL}/api/conference-forms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookieHeader,
        'X-Forwarded-For': '198.51.100.1',
      },
      body: JSON.stringify({
        form: {
          id: 'cform_k6_0308',
          token: formToken,
          conferenceId,
          stakeId,
          title: 'Conferência Sintética — Teste de Carga k6',
          status: 'open',
          sessionIds: [sessionId],
          sessionsSnapshot: [
            {
              id: sessionId,
              name: 'Sessão Geral Sintética',
              date: '2099-12-20',
              startTime: '10:00',
              endTime: '12:00',
            },
          ],
          unitOptions: ['Ala Sintetica K6'],
          fields: [
            {
              id: 'fld_name',
              type: 'short_text',
              systemRole: 'full_name',
              label: 'Nome completo',
              required: true,
              order: 1,
            },
            {
              id: 'fld_unit',
              type: 'short_text',
              systemRole: 'unit',
              label: 'Unidade',
              required: true,
              order: 2,
            },
          ],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      }),
    });

    if (!seedRes.ok) {
      const txt = await seedRes.text();
      throw new Error(`Falha ao criar formulário sintético de carga: HTTP ${seedRes.status} — ${txt}`);
    }

    const tiersReport = [];

    for (const vus of TIERS) {
      const beforeCount = await getTotalResponses(conferenceId, adminCookieHeader);
      const summaryPath = path.join(tmpDir, `summary-${vus}vus.json`);

      let peakRssMb = 0;
      const startMetrics = sampleProcessMetrics(server.pid);
      const poller = setInterval(() => {
        const m = sampleProcessMetrics(server.pid);
        if (m && m.rssMb > peakRssMb) peakRssMb = m.rssMb;
      }, 1500);

      const k6Result = await runK6Tier(
        k6Bin,
        {
          BASE_URL,
          TARGET_VUS: String(vus),
          HOLD_DURATION,
          P95_READ_MS: vus <= 30 ? '600' : '1500',
          P95_WRITE_MS: vus <= 30 ? '1000' : '2500',
          ADMIN_COOKIE: adminCookieHeader,
          SESSION_COOKIE: sessionCookieHeader,
          FORM_TOKEN: formToken,
          CONFERENCE_ID: conferenceId,
          SESSION_ID: sessionId,
          NAME_FIELD_ID: 'fld_name',
          UNIT_FIELD_ID: 'fld_unit',
        },
        summaryPath
      );

      clearInterval(poller);
      const endMetrics = sampleProcessMetrics(server.pid);
      if (endMetrics && endMetrics.rssMb > peakRssMb) peakRssMb = endMetrics.rssMb;
      const cpuDeltaSec =
        startMetrics?.cpuSec != null && endMetrics?.cpuSec != null
          ? Number((endMetrics.cpuSec - startMetrics.cpuSec).toFixed(2))
          : null;

      const afterCount = await getTotalResponses(conferenceId, adminCookieHeader);
      const persistedDelta = afterCount - beforeCount;

      let summary = null;
      if (fs.existsSync(summaryPath)) {
        summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
      }

      const confirmedWrites = getMetricCount(summary, 'confirmed_writes_ok');
      const rateLimitCount = getMetricCount(summary, 'rate_limit_triggered');
      const totalReqs = getMetricCount(summary, 'http_reqs');
      const rps = getMetricValue(summary, 'http_reqs', 'rate');
      const expectedFailRate = getMetricValue(summary, 'http_req_failed{expected:yes}', 'rate');
      const checksRate = getMetricValue(summary, 'checks', 'rate');

      tiersReport.push({
        vus,
        exitCode: k6Result.code,
        totalReqs,
        rps,
        expectedFailPct:
          expectedFailRate !== null ? Number((expectedFailRate * 100).toFixed(2)) : null,
        checksPct: checksRate !== null ? Number((checksRate * 100).toFixed(2)) : null,
        readP50Ms: getMetricValue(summary, 'http_req_duration{kind:read}', 'med'),
        readP95Ms: getMetricValue(summary, 'http_req_duration{kind:read}', 'p(95)'),
        readP99Ms: getMetricValue(summary, 'http_req_duration{kind:read}', 'p(99)'),
        writeP50Ms: getMetricValue(summary, 'http_req_duration{kind:write}', 'med'),
        writeP95Ms: getMetricValue(summary, 'http_req_duration{kind:write}', 'p(95)'),
        writeP99Ms: getMetricValue(summary, 'http_req_duration{kind:write}', 'p(99)'),
        confirmedWrites,
        persistedDelta,
        writeIntegrityExact: confirmedWrites === persistedDelta && confirmedWrites > 0,
        rateLimit429Triggered: rateLimitCount >= 1,
        peakRssMb: peakRssMb || null,
        cpuDeltaSec,
        stderrTail: k6Result.code !== 0 ? k6Result.stderr.slice(-400) : '',
      });
    }

    console.log(
      JSON.stringify(
        {
          label,
          k6Version,
          baseUrl: BASE_URL,
          holdDuration: HOLD_DURATION,
          tiers: tiersReport,
        },
        null,
        2
      )
    );
  } finally {
    killProcessTree(server);
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignora erro de cleanup em temp
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
