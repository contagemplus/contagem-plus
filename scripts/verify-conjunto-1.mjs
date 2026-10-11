import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-verify-c1-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9232',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  'http://localhost:3000/login'
]);

async function main() {
  try {
    await sleep(3000);
    const listRes = await fetch('http://localhost:9232/json');
    const pages = await listRes.json();
    const page = pages.find(p => p.type === 'page') || pages[0];

    const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 1;
    const pending = new Map();
    const consoleLogs = [];

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.method === 'Runtime.consoleAPICalled') {
        const type = data.params.type;
        const text = (data.params.args || []).map(a => a.value || a.description || '').join(' ');
        consoleLogs.push({ type, text });
      }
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

    await send('Runtime.enable');
    await send('Page.enable');

    // Autenticar como estaca
    await send('Runtime.evaluate', {
      expression: `
        localStorage.setItem('auth_user', JSON.stringify({
          id: 'usr_estaca',
          username: 'estaca',
          role: 'estaca',
          stakeId: 'stake_contagem'
        }));
      `
    });

    const testRoutes = [
      '/estaca/sumo/escalas',
      '/estaca/sumo/escalas/sched_demo_1',
      '/estaca/sumo/escalas/sched_demo_1/editar',
      '/estaca/sumo/escalas/inexistente',
      '/estaca/sumo/membros/m1/editar',
      '/estaca/sumo/membros',
      '/estaca/sumo/conferencias/conf_demo_2026/transmissao',
    ];

    console.log('--- TESTANDO ROTAS DO CONJUNTO 1 VIA EDGE CDP ---');

    for (const r of testRoutes) {
      const logStart = consoleLogs.length;
      await send('Page.navigate', { url: `http://localhost:3000${r}` });
      await sleep(2500);

      const res = await send('Runtime.evaluate', {
        expression: `
          ({
            title: document.title,
            h1: document.querySelector('h1')?.innerText || '',
            hasCard: !!document.querySelector('.card, div[class*="rounded"]'),
            bodyTextSnippet: document.body.innerText.slice(0, 150).replace(/\\n/g, ' ')
          })
        `,
        returnByValue: true
      });

      const logs = consoleLogs.slice(logStart);
      const errors = logs.filter(l => l.type === 'error');
      const keyWarnings = logs.filter(l => l.text.includes('same key') || l.text.includes('duplicate key'));

      console.log(`Rota: ${r}`);
      console.log(`  H1: "${res.result?.value?.h1}" | Snippet: "${res.result?.value?.bodyTextSnippet}"`);
      console.log(`  Erros no console: ${errors.length}`);
      console.log(`  Warnings de React key: ${keyWarnings.length}`);
      if (errors.length > 0) {
        console.log('  Detalhes dos erros:', errors);
      }
      if (keyWarnings.length > 0) {
        console.log('  Detalhes dos warnings:', keyWarnings);
      }
    }

    ws.close();
  } finally {
    edgeProcess.kill();
    try {
      if (fs.existsSync(profileDir)) {
        fs.rmSync(profileDir, { recursive: true, force: true });
      }
    } catch {}
  }
}

main().catch(console.error);
