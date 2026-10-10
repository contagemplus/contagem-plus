import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const screenshotsDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots');
const profileDir = path.join(screenshotsDir, 'cdp-stake-profile');

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9229',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

await sleep(2500);
const listRes = await fetch('http://localhost:9229/json');
const pages = await listRes.json();
const page = pages.find(p => p.type === 'page') || pages[0];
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
await new Promise(r => ws.onopen = r);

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

// Acessa login e seta user de estaca
await send('Page.navigate', { url: 'http://localhost:3000/login' });
await sleep(2000);

const stakeUser = { id: 'usr_estaca', username: 'estaca', role: 'estaca', stakeId: 'stake_contagem' };
await send('Runtime.evaluate', {
  expression: `
    localStorage.setItem('auth_user', JSON.stringify(${JSON.stringify(stakeUser)}));
    localStorage.setItem('contagem_stake_user', JSON.stringify(${JSON.stringify(stakeUser)}));
  `
});

async function captureRoute(url, prefix) {
  console.log(`\nCapturando rota da Estaca: ${prefix} (${url})...`);
  await setViewport(1280, 800, false);
  await send('Page.navigate', { url });

  // Polling de prontidão
  let readyVal = null;
  for (let i = 0; i < 25; i++) {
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
      const v = check?.result?.value;
      if (v && !v.hasSpinner && (v.hasMain || v.bodyLength > 100)) {
        readyVal = v;
        break;
      }
    } catch {}
    await sleep(600);
  }

  console.log('Estado capturado:', readyVal);
  await sleep(1000);

  // Desktop
  const snapD = await send('Page.captureScreenshot', { format: 'png' });
  const fileD = path.join(screenshotsDir, `${prefix}_desktop.png`);
  fs.writeFileSync(fileD, Buffer.from(snapD.data, 'base64'));
  console.log(`✓ Desktop salvo: ${fileD} (${fs.statSync(fileD).size} bytes)`);

  // Mobile
  await setViewport(390, 844, true);
  await sleep(1200);
  const snapM = await send('Page.captureScreenshot', { format: 'png' });
  const fileM = path.join(screenshotsDir, `${prefix}_mobile.png`);
  fs.writeFileSync(fileM, Buffer.from(snapM.data, 'base64'));
  console.log(`✓ Mobile salvo: ${fileM} (${fs.statSync(fileM).size} bytes)`);
}

await captureRoute('http://localhost:3000/estaca/inicio', 'estaca_inicio_renderizado');
await captureRoute('http://localhost:3000/estaca/gestao/unidades', 'estaca_gestao_unidades_renderizado');

ws.close();
edgeProcess.kill();
