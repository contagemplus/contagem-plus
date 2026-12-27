import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || '').replace(/\/+$/, '');
const LOOPBACK_RE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

if (!LOOPBACK_RE.test(BASE_URL)) {
  throw new Error(
    `BLOQUEADO: BASE_URL deve ser loopback local (http://127.0.0.1:<porta> ou http://localhost:<porta>). Recebido: "${BASE_URL}"`
  );
}

const TARGET_VUS = Number(__ENV.TARGET_VUS || 10);
const HOLD_DURATION = __ENV.HOLD_DURATION || '15s';
const P95_READ_MS = Number(__ENV.P95_READ_MS || 500);
const P95_WRITE_MS = Number(__ENV.P95_WRITE_MS || 1000);
const ADMIN_COOKIE = __ENV.ADMIN_COOKIE || '';
const SESSION_COOKIE = __ENV.SESSION_COOKIE || '';
const FORM_TOKEN = __ENV.FORM_TOKEN || '';
const CONFERENCE_ID = __ENV.CONFERENCE_ID || '';
const SESSION_ID = __ENV.SESSION_ID || '';
const NAME_FIELD_ID = __ENV.NAME_FIELD_ID || 'fld_name';
const UNIT_FIELD_ID = __ENV.UNIT_FIELD_ID || 'fld_unit';

if (!ADMIN_COOKIE || !SESSION_COOKIE || !FORM_TOKEN || !CONFERENCE_ID || !SESSION_ID) {
  throw new Error('Variáveis de ambiente sintéticas obrigatórias ausentes para o teste k6.');
}

export const confirmedWritesOk = new Counter('confirmed_writes_ok');
export const rateLimitTriggered = new Counter('rate_limit_triggered');

export const options = {
  scenarios: {
    mixed_load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '5s', target: TARGET_VUS },
        { duration: HOLD_DURATION, target: TARGET_VUS },
        { duration: '3s', target: 0 },
      ],
      gracefulRampDown: '3s',
      exec: 'mixedTraffic',
    },
    rate_limit_check: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: 1,
      startTime: '2s',
      exec: 'verifyRateLimit',
    },
  },
  thresholds: {
    'http_req_failed{expected:yes}': [
      { threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '8s' },
    ],
    'http_req_duration{kind:read}': [
      { threshold: `p(95)<${P95_READ_MS}`, abortOnFail: true, delayAbortEval: '10s' },
    ],
    'http_req_duration{kind:write}': [
      { threshold: `p(95)<${P95_WRITE_MS}`, abortOnFail: true, delayAbortEval: '10s' },
    ],
    checks: ['rate>0.99'],
    rate_limit_triggered: ['count>=1'],
  },
};

function buildSubmissionPayload(uniqueLabel) {
  return JSON.stringify({
    selectedSessionIds: [SESSION_ID],
    answers: {
      [NAME_FIELD_ID]: `Pessoa Sintetica ${uniqueLabel}`,
      [UNIT_FIELD_ID]: 'Ala Sintetica K6',
    },
  });
}

export function mixedTraffic() {
  const octet3 = ((__VU - 1) % 250) + 1;
  const octet4 = (Math.floor(__ITER / 4) % 250) + 1;
  const syntheticIp = `198.51.${octet3}.${octet4}`;
  const baseHeaders = {
    'X-Forwarded-For': syntheticIp,
  };

  // 1. Health check leve (sem ping ao banco)
  const healthRes = http.get(`${BASE_URL}/api/health`, {
    headers: baseHeaders,
    tags: { expected: 'yes', kind: 'read', endpoint: 'health' },
  });
  check(healthRes, {
    'health 200': (r) => r.status === 200,
  });

  // 2. Sessão autenticada
  const meRes = http.get(`${BASE_URL}/api/auth/me`, {
    headers: { ...baseHeaders, Cookie: SESSION_COOKIE },
    tags: { expected: 'yes', kind: 'read', endpoint: 'auth_me' },
  });
  check(meRes, {
    'auth/me 200': (r) => r.status === 200,
  });

  // 3. Formulário público (projeção sanitizada)
  const pubRes = http.get(`${BASE_URL}/api/conference-forms/${FORM_TOKEN}`, {
    headers: baseHeaders,
    tags: { expected: 'yes', kind: 'read', endpoint: 'form_public_get' },
  });
  check(pubRes, {
    'form public GET 200': (r) => r.status === 200,
  });

  // 4. Listagem administrativa paginada
  const adminRes = http.get(
    `${BASE_URL}/api/conference-forms?conferenceId=${encodeURIComponent(CONFERENCE_ID)}&limit=50&offset=0`,
    {
      headers: { ...baseHeaders, Cookie: ADMIN_COOKIE },
      tags: { expected: 'yes', kind: 'read', endpoint: 'form_admin_list' },
    }
  );
  check(adminRes, {
    'form admin GET 200': (r) => r.status === 200,
  });

  // 5. Gravação concorrente sintética (1 a cada 2 iterações para simular mix real ~80% leitura / ~20% escrita)
  if (__ITER % 2 === 0) {
    const label = `VU${__VU}_IT${__ITER}_T${TARGET_VUS}`;
    const writeRes = http.post(
      `${BASE_URL}/api/conference-forms/${FORM_TOKEN}`,
      buildSubmissionPayload(label),
      {
        headers: {
          ...baseHeaders,
          'Content-Type': 'application/json',
        },
        tags: { expected: 'yes', kind: 'write', endpoint: 'form_public_post' },
      }
    );
    const writeOk = check(writeRes, {
      'form POST 200 ok=true': (r) => {
        if (r.status !== 200) return false;
        try {
          const body = r.json();
          return body && body.ok === true;
        } catch {
          return false;
        }
      },
    });
    if (writeOk) {
      confirmedWritesOk.add(1);
    }
  }

  sleep(0.5);
}

export function verifyRateLimit() {
  let saw429 = false;
  const attackerIp = `203.0.113.${(TARGET_VUS % 200) + 10}`;
  for (let i = 0; i < 14; i++) {
    const res = http.post(
      `${BASE_URL}/api/conference-forms/${FORM_TOKEN}`,
      buildSubmissionPayload(`RL_${i}`),
      {
        headers: {
          'X-Forwarded-For': attackerIp,
          'Content-Type': 'application/json',
        },
        tags: { expected: 'rate_limit', kind: 'rate_limit', endpoint: 'rate_limit_probe' },
      }
    );
    if (res.status === 200) {
      try {
        const body = res.json();
        if (body && body.ok === true) {
          confirmedWritesOk.add(1);
        }
      } catch {
        // ignore
      }
    }
    if (res.status === 429) {
      saw429 = true;
      check(res, {
        '429 possui Retry-After': (r) => Boolean(r.headers['Retry-After'] || r.headers['retry-after']),
      });
      rateLimitTriggered.add(1);
      break;
    }
  }
  check(saw429, {
    'rate limit 429 acionado': (v) => v === true,
  });
}
