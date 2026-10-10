import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const screenshotsDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots');
const profileDir = path.join(screenshotsDir, 'cdp-render-profile');

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9227',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

await new Promise(r => setTimeout(r, 2000));
const list = await (await fetch('http://localhost:9227/json')).json();
const page = list.find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);

let id = 1;
const pending = new Map();
ws.onmessage = e => {
  const d = JSON.parse(e.data);
  if (d.id && pending.has(d.id)) {
    const { resolve, reject } = pending.get(d.id);
    pending.delete(d.id);
    if (d.error) reject(new Error(d.error.message));
    else resolve(d.result);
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

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

await send('Page.enable');
await send('Runtime.enable');

// Seta viewport Desktop
await send('Emulation.setDeviceMetricsOverride', {
  width: 1280,
  height: 800,
  deviceScaleFactor: 1,
  mobile: false
});

console.log('1. Acessando login...');
await send('Page.navigate', { url: 'http://localhost:3000/login' });
await sleep(2000);

console.log('2. Injetando auth_user no localStorage...');
await send('Runtime.evaluate', {
  expression: `
    localStorage.setItem('auth_user', JSON.stringify({
      id: 'usr1',
      username: 'barreiro',
      role: 'unidade',
      unitId: 'u1'
    }));
  `
});

console.log('3. Navegando para dashboard...');
await send('Page.navigate', { url: 'http://localhost:3000/unidade/dashboard' });

// Aguarda o spinner sumir e a aplicação carregar
let ready = false;
for (let i = 0; i < 20; i++) {
  const check = await send('Runtime.evaluate', {
    expression: `
      (function() {
        const spinner = document.querySelector('.animate-spin');
        const main = document.querySelector('main');
        const h1 = document.querySelector('h1');
        return {
          hasSpinner: !!spinner,
          hasMain: !!main,
          h1Text: h1 ? h1.innerText : null,
          bodyLength: document.body.innerText.length
        };
      })()
    `,
    returnByValue: true
  });
  const val = check?.result?.value;
  console.log(`Checagem ${i + 1}:`, val);
  if (val && !val.hasSpinner && val.hasMain && val.bodyLength > 50) {
    ready = true;
    break;
  }
  await sleep(1000);
}

console.log('Aplicação pronta?', ready);

// Captura screenshot renderizado
const { data } = await send('Page.captureScreenshot', { format: 'png' });
const filePath = path.join(screenshotsDir, 'dashboard_renderizado_sucesso.png');
fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
console.log('Screenshot salvo:', filePath, `(${fs.statSync(filePath).size} bytes)`);

ws.close();
edge.kill();
