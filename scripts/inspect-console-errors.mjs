import { spawn } from 'node:child_process';
import path from 'node:path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const profileDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots', 'console-profile');

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9226',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

await new Promise(r => setTimeout(r, 2000));
const list = await (await fetch('http://localhost:9226/json')).json();
const page = list.find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);

let id = 1;
const pending = new Map();
const consoleLogs = [];
const errors = [];

ws.onmessage = e => {
  const d = JSON.parse(e.data);
  if (d.method === 'Runtime.consoleAPICalled') {
    consoleLogs.push({ type: d.params.type, args: d.params.args.map(a => a.value || a.description) });
  }
  if (d.method === 'Runtime.exceptionThrown') {
    errors.push(d.params.exceptionDetails);
  }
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

await send('Page.navigate', { url: 'http://localhost:3000/login' });
await new Promise(r => setTimeout(r, 2000));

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

await send('Page.navigate', { url: 'http://localhost:3000/unidade/dashboard' });
await new Promise(r => setTimeout(r, 6000));

console.log('--- CONSOLE LOGS ---');
console.log(consoleLogs);
console.log('--- UNHANDLED EXCEPTIONS ---');
console.log(errors);

ws.close();
edge.kill();
