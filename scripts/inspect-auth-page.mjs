import { spawn } from 'node:child_process';
import path from 'node:path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const profileDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots', 'inspect-profile');

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9225',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

await new Promise(r => setTimeout(r, 2000));
const list = await (await fetch('http://localhost:9225/json')).json();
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

await send('Page.enable');
await send('Runtime.enable');

// Primeiro acessa login para o origin ter o localStorage do domínio
console.log('1. Acessando login...');
await send('Page.navigate', { url: 'http://localhost:3000/login' });
await new Promise(r => setTimeout(r, 2000));

// Seta o auth_user
console.log('2. Setando auth_user no localStorage...');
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

// Navega para dashboard
console.log('3. Navegando para dashboard...');
await send('Page.navigate', { url: 'http://localhost:3000/unidade/dashboard' });
await new Promise(r => setTimeout(r, 4000));

// Inspeciona URL atual, título e conteúdo HTML
const evalRes = await send('Runtime.evaluate', {
  expression: `
    JSON.stringify({
      url: window.location.href,
      title: document.title,
      storedUser: localStorage.getItem('auth_user'),
      bodySnippet: document.body.innerHTML.slice(0, 500)
    })
  `,
  returnByValue: true
});

console.log('Resultado da inspeção:', JSON.parse(evalRes.result.value));

ws.close();
edge.kill();
