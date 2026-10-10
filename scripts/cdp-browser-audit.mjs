import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const screenshotsDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots');
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}
const profileDir = path.join(screenshotsDir, 'cdp-profile');

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// Inicia o Edge com CDP
console.log('Iniciando Edge headless com CDP na porta 9222...');
const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9222',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

edgeProcess.on('error', (err) => {
  console.error('Falha ao iniciar Edge:', err);
});

async function run() {
  await sleep(2500);

  // Obtém endpoint do WebSocket
  const listRes = await fetch('http://localhost:9222/json');
  const pages = await listRes.json();
  const page = pages.find(p => p.type === 'page') || pages[0];
  console.log('Página CDP encontrada:', page.id, page.webSocketDebuggerUrl);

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
  console.log('Conectado via WebSocket CDP nativo!');

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const msgId = id++;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  await send('Page.enable');
  await send('Runtime.enable');

  // Função para setar viewport
  async function setViewport(width, height, isMobile = false) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: isMobile
    });
  }

  // Função para navegar e aguardar
  async function navigate(url, waitMs = 3000) {
    console.log(`Navegando para ${url}...`);
    await send('Page.navigate', { url });
    await sleep(waitMs);
  }

  // Função para tirar screenshot
  async function screenshot(filename) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const filePath = path.join(screenshotsDir, filename);
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
    console.log(`Screenshot salvo: ${filename} (${fs.statSync(filePath).size} bytes)`);
  }

  // 1. Acesso à Home / Login
  await setViewport(1280, 800);
  await navigate('http://localhost:3000/login', 3000);
  await screenshot('01_login_desktop.png');

  // Faz login injetando usuário no localStorage e recarregando
  console.log('Injetando credenciais de Estaca no localStorage...');
  await send('Runtime.evaluate', {
    expression: `
      localStorage.setItem('auth_user', JSON.stringify({
        id: 'u-estaca',
        username: 'estaca',
        name: 'Presidência da Estaca',
        role: 'estaca'
      }));
    `
  });

  // 2. Dashboard da Estaca (Desktop)
  await navigate('http://localhost:3000/estaca/inicio', 4000);
  await screenshot('02_estaca_inicio_desktop.png');

  // 3. Gestão de Unidades da Estaca (Desktop)
  await navigate('http://localhost:3000/estaca/gestao/unidades', 4000);
  await screenshot('03_estaca_gestao_unidades_desktop.png');

  // 4. Injetando credenciais de Unidade (Ala Barreiro)
  console.log('Injetando credenciais de Unidade no localStorage...');
  await send('Runtime.evaluate', {
    expression: `
      const units = JSON.parse(localStorage.getItem('contagem_plus_data_v3') || '{}').units || [];
      const barreiro = units.find(u => u.name.includes('Barreiro')) || units[0];
      localStorage.setItem('auth_user', JSON.stringify({
        id: 'u-barreiro',
        username: 'barreiro',
        name: 'Bispado Ala Barreiro',
        role: 'unidade',
        unitId: barreiro ? barreiro.id : 'unit-1'
      }));
    `
  });

  // 5. Dashboard da Unidade (Desktop e Mobile)
  await navigate('http://localhost:3000/unidade/dashboard', 4000);
  await screenshot('04_unidade_dashboard_desktop.png');

  // Versão Mobile do Dashboard da Unidade (390x844)
  await setViewport(390, 844, true);
  await sleep(1000);
  await screenshot('05_unidade_dashboard_mobile.png');

  // 6. Atas Sacramentais (Desktop e Mobile)
  await setViewport(1280, 800);
  await navigate('http://localhost:3000/unidade/atas', 4000);
  await screenshot('06_unidade_atas_desktop.png');

  await setViewport(390, 844, true);
  await sleep(1000);
  await screenshot('07_unidade_atas_mobile.png');

  // 7. Frequência Dominical (Mobile)
  await navigate('http://localhost:3000/unidade/frequencia', 4000);
  await screenshot('08_unidade_frequencia_mobile.png');

  // 8. Dados e Indicadores (Desktop)
  await setViewport(1280, 800);
  await navigate('http://localhost:3000/unidade/dados', 5000);
  await screenshot('09_unidade_dados_desktop.png');

  console.log('Auditoria visual completada com sucesso!');
  ws.close();
  edgeProcess.kill();
}

run().catch(err => {
  console.error('Erro na auditoria CDP:', err);
  edgeProcess.kill();
  process.exit(1);
});
