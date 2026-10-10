import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const screenshotsDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots');
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}
const profileDir = path.join(screenshotsDir, 'cdp-real-profile');

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

console.log('Iniciando Edge headless...');
const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9223',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

async function run() {
  await sleep(2500);

  const listRes = await fetch('http://localhost:9223/json');
  const pages = await listRes.json();
  const page = pages.find(p => p.type === 'page') || pages[0];
  console.log('Conectando ao CDP...');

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
      deviceScaleFactor: 1,
      mobile: isMobile
    });
  }

  async function navigate(url, waitMs = 4000) {
    console.log(`Navegando para ${url}...`);
    await send('Page.navigate', { url });
    await sleep(waitMs);
  }

  async function screenshot(filename) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const filePath = path.join(screenshotsDir, filename);
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
    console.log(`Screenshot salvo: ${filename} (${fs.statSync(filePath).size} bytes)`);
  }

  // 1. Acessa login
  await setViewport(1280, 800);
  await navigate('http://localhost:3000/login', 3000);

  // 2. Preenche senha '1234', marca o checkbox e clica em Entrar
  console.log('Interagindo com o formulário de login real...');
  const loginResult = await send('Runtime.evaluate', {
    expression: `
      (function() {
        // Encontra o input de senha
        const pwdInput = document.querySelector('input[type="password"]');
        if (pwdInput) {
          pwdInput.value = '1234';
          pwdInput.dispatchEvent(new Event('input', { bubbles: true }));
          pwdInput.dispatchEvent(new Event('change', { bubbles: true }));
        }

        // Marca o checkbox de confidencialidade
        const checkbox = document.querySelector('input[type="checkbox"]');
        if (checkbox) {
          checkbox.checked = true;
          checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        }

        // Clica no botão Entrar
        const submitBtn = document.querySelector('button[type="submit"]');
        if (submitBtn) {
          submitBtn.click();
          return 'BOTÃO_CLICADO';
        }
        return 'BOTÃO_NÃO_ENCONTRADO';
      })()
    `,
    returnByValue: true
  });
  console.log('Resultado do clique no login:', loginResult);

  // Aguarda 5 segundos para a transição de rota acontecer
  await sleep(5000);

  // Captura o estado pós-login
  await screenshot('10_pos_login_desktop.png');

  // Agora que a sessão foi criada, navega para a área de unidades
  await navigate('http://localhost:3000/unidade/dashboard', 4000);
  await screenshot('11_unidade_dashboard_real.png');

  // Captura mobile
  await setViewport(390, 844, true);
  await sleep(1500);
  await screenshot('12_unidade_dashboard_mobile_real.png');

  // Navega para Atas
  await setViewport(1280, 800);
  await navigate('http://localhost:3000/unidade/atas', 4000);
  await screenshot('13_unidade_atas_real.png');

  // Navega para Frequência
  await setViewport(390, 844, true);
  await navigate('http://localhost:3000/unidade/frequencia', 4000);
  await screenshot('14_unidade_frequencia_mobile_real.png');

  console.log('Todas as telas capturadas com sucesso!');
  ws.close();
  edgeProcess.kill();
}

run().catch(err => {
  console.error('Erro:', err);
  edgeProcess.kill();
  process.exit(1);
});
