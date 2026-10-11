import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-verify-unit-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

const proc = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9238',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

async function run() {
  await sleep(2500);
  const listRes = await fetch('http://localhost:9238/json');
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
  await sleep(2000);
  await send('Runtime.evaluate', {
    expression: `localStorage.setItem('auth_user', JSON.stringify({ id: 'usr1', username: 'barreiro', role: 'unidade', unitId: 'u1' }));`
  });

  const routes = [
    { path: '/unidade/membros', name: 'Membros' },
    { path: '/unidade/dados', name: 'Dados e Indicadores' },
    { path: '/unidade/atas/nova', name: 'Nova Ata' },
    { path: '/unidade/atas/s_u1_0/editar', name: 'Editar Ata' },
  ];

  console.log('Verificando carregamento e DOM das 4 rotas da Unidade com espera ativa...');
  for (const r of routes) {
    await send('Page.navigate', { url: 'http://localhost:3000' + r.path });
    
    // Aguardar ativamente até que o DOM tenha conteúdo
    let loaded = false;
    let evalVal = null;
    const start = Date.now();
    while (Date.now() - start < 12000) {
      await sleep(600);
      try {
        const check = await send('Runtime.evaluate', {
          expression: `
            (function() {
              const h1 = document.querySelector('h1')?.innerText || '';
              const cards = document.querySelectorAll('.card, [class*="rounded-2xl"], div.border').length;
              const buttons = document.querySelectorAll('button, a').length;
              const inputs = document.querySelectorAll('input').length;
              const bodyLen = document.body ? document.body.innerText.length : 0;
              const isSpinning = !!document.querySelector('.animate-spin');
              return {
                h1,
                cards,
                buttons,
                inputs,
                bodyLength: bodyLen,
                isSpinning
              };
            })()
          `,
          returnByValue: true
        });
        evalVal = check?.result?.value;
        if (evalVal && !evalVal.isSpinning && evalVal.bodyLength > 100) {
          loaded = true;
          break;
        }
      } catch (e) {}
    }

    console.log(`Rota: ${r.path} (${r.name}) -> Loaded: ${loaded} | H1: "${evalVal?.h1}" | Cards: ${evalVal?.cards} | Buttons: ${evalVal?.buttons} | Inputs: ${evalVal?.inputs} | BodyLen: ${evalVal?.bodyLength}`);
  }

  ws.close();
  proc.kill();
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch(e){}
}

run().catch(console.error);
