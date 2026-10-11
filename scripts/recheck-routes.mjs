import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-recheck-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

const proc = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9236',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

async function check() {
  await sleep(2500);
  const listRes = await fetch('http://localhost:9236/json');
  const pages = await listRes.json();
  const page = pages[0];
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

  // Login
  await send('Page.navigate', { url: 'http://localhost:3000/login' });
  await sleep(1500);
  await send('Runtime.evaluate', {
    expression: `localStorage.setItem('auth_user', JSON.stringify({ id: 'usr1', username: 'barreiro', role: 'unidade', unitId: 'u1' }));`
  });

  const routes = [
    '/unidade/membros', 
    '/unidade/dados', 
    '/unidade/atas/nova', 
    '/unidade/atas/s_u1_0/editar',
    '/estaca/sumo/membros/m1/editar',
    '/estaca/sumo/escalas/sched_demo_1'
  ];

  for (const r of routes) {
    if (r.startsWith('/estaca')) {
      await send('Runtime.evaluate', {
        expression: `localStorage.setItem('auth_user', JSON.stringify({ id: 'usr_estaca', username: 'estaca', role: 'estaca', stakeId: 'stake_contagem' }));`
      });
    }
    await send('Page.navigate', { url: 'http://localhost:3000' + r });
    await sleep(3500);
    const evalRes = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const h1 = document.querySelector('h1')?.innerText || '';
          const bodyLen = document.body ? document.body.innerText.length : 0;
          return { route: '${r}', h1, bodyLength: bodyLen, title: document.title };
        })()
      `,
      returnByValue: true
    });
    console.log(evalRes.result.value);
  }

  ws.close();
  proc.kill();
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch(e){}
}
check().catch(console.error);
