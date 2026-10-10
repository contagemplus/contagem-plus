import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const screenshotsDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots');
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}
const profileDir = path.join(os.tmpdir(), `contagem-cdp-${process.pid}-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function cleanupProfile() {
  try {
    if (fs.existsSync(profileDir)) {
      fs.rmSync(profileDir, { recursive: true, force: true });
    }
  } catch {}
}

console.log('Iniciando Edge headless para auditoria visual de alta fidelidade...');
const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9228',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

async function run() {
  await sleep(2500);

  const listRes = await fetch('http://localhost:9228/json');
  const pages = await listRes.json();
  const page = pages.find(p => p.type === 'page') || pages[0];
  console.log('Conectado ao CDP do Edge nativo.');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 1;
  const pending = new Map();

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error.message));
      else resolve(data.result);
    }
  };

  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const msgId = id++;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  await send('Page.enable');
  await send('Runtime.enable');

  async function setViewport(width, height, isMobile = false) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: isMobile ? 2 : 1,
      mobile: isMobile
    });
  }

  async function setAuth(role = 'unidade') {
    const user = role === 'unidade'
      ? { id: 'usr1', username: 'barreiro', role: 'unidade', unitId: 'u1' }
      : { id: 'usr_estaca', username: 'estaca', role: 'estaca', stakeId: 'stake_contagem' };

    await send('Runtime.evaluate', {
      expression: `localStorage.setItem('auth_user', JSON.stringify(${JSON.stringify(user)}));`
    });
  }

  async function waitForAppReady(maxWaitMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < maxWaitMs) {
      try {
        const check = await send('Runtime.evaluate', {
          expression: `
            (function() {
              const spinner = document.querySelector('.animate-spin');
              const main = document.querySelector('main');
              const h1 = document.querySelector('h1');
              const bodyLen = document.body ? document.body.innerText.length : 0;
              return {
                hasSpinner: !!spinner,
                hasMain: !!main,
                h1Text: h1 ? h1.innerText : null,
                bodyLength: bodyLen
              };
            })()
          `,
          returnByValue: true
        });
        const val = check?.result?.value;
        if (val && !val.hasSpinner && (val.hasMain || val.bodyLength > 100)) {
          return val;
        }
      } catch (e) {
        // Ignora erro de transição de contexto
      }
      await sleep(600);
    }
    return null;
  }

  async function screenshot(filename) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const filePath = path.join(screenshotsDir, filename);
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
    const size = fs.statSync(filePath).size;
    console.log(`  ✓ Screenshot: ${filename} (${size} bytes)`);
    return size;
  }

  const routes = [
    { name: '01_login', url: 'http://localhost:3000/login', auth: null },
    { name: '02_unidade_dashboard', url: 'http://localhost:3000/unidade/dashboard', auth: 'unidade' },
    { name: '03_unidade_frequencia', url: 'http://localhost:3000/unidade/frequencia', auth: 'unidade' },
    { name: '04_unidade_atas', url: 'http://localhost:3000/unidade/atas', auth: 'unidade' },
    { name: '05_unidade_dados', url: 'http://localhost:3000/unidade/dados', auth: 'unidade' },
    { name: '06_unidade_membros', url: 'http://localhost:3000/unidade/membros', auth: 'unidade' },
    { name: '07_unidade_chamados', url: 'http://localhost:3000/unidade/chamados', auth: 'unidade' },
    { name: '08_estaca_inicio', url: 'http://localhost:3000/estaca/inicio', auth: 'estaca' },
    { name: '09_estaca_gestao_unidades', url: 'http://localhost:3000/estaca/gestao/unidades', auth: 'estaca' },
    { name: '10_estaca_sumo_membros', url: 'http://localhost:3000/estaca/sumo/membros', auth: 'estaca' },
    { name: '11_estaca_frequencia', url: 'http://localhost:3000/estaca/frequencia', auth: 'estaca' }
  ];

  console.log('\n--- INICIANDO VALIDAÇÃO VISUAL DE ALTA FIDELIDADE ---');

  // Inicializa origin
  await send('Page.navigate', { url: 'http://localhost:3000/login' });
  await sleep(2000);

  const results = [];

  for (const r of routes) {
    console.log(`\nAuditando ${r.name} (${r.url})...`);

    if (r.auth) {
      await setAuth(r.auth);
    } else {
      await send('Runtime.evaluate', { expression: `localStorage.removeItem('auth_user');` });
    }

    // 1. Desktop 1280x800
    await setViewport(1280, 800, false);
    await send('Page.navigate', { url: r.url });
    const readyState = await waitForAppReady(15000);
    await sleep(800);
    const desktopSize = await screenshot(`${r.name}_desktop.png`);

    // 2. Mobile 390x844
    await setViewport(390, 844, true);
    await sleep(1000);
    const mobileSize = await screenshot(`${r.name}_mobile.png`);

    results.push({
      name: r.name,
      url: r.url,
      h1: readyState?.h1Text || 'N/A',
      bodyLength: readyState?.bodyLength || 0,
      desktopSize,
      mobileSize
    });
  }

  console.log('\n--- RESUMO DOS RESULTADOS VISUAIS ---');
  console.table(results);

  fs.writeFileSync(
    path.join(rootDir, 'docs', 'auditoria', 'validacao_visual_cdp.json'),
    JSON.stringify(results, null, 2)
  );

  ws.close();
  edgeProcess.kill();
  await sleep(1000);
  cleanupProfile();
}

run().catch(err => {
  console.error('Erro na auditoria visual:', err);
  try { edgeProcess.kill(); } catch {}
  setTimeout(cleanupProfile, 1000);
  process.exit(1);
});
