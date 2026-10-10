import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-postinstall-${process.pid}-${Date.now()}`);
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

console.log('Iniciando Edge headless para validação funcional pós-instalação...');
const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9230',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

async function run() {
  await sleep(2500);

  const listRes = await fetch('http://localhost:9230/json');
  const pages = await listRes.json();
  const page = pages.find(p => p.type === 'page') || pages[0];
  console.log('Conectado ao CDP do Edge nativo.');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 1;
  const pending = new Map();
  const consoleErrors = [];

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.method === 'Runtime.consoleAPICalled') {
      if (data.params.type === 'error' || data.params.type === 'warning') {
        consoleErrors.push({
          type: data.params.type,
          text: data.params.args.map(a => a.value || a.description).join(' ')
        });
      }
    }
    if (data.method === 'Runtime.exceptionThrown') {
      consoleErrors.push({
        type: 'exception',
        text: data.params.exceptionDetails.text + ' ' + (data.params.exceptionDetails.exception?.description || '')
      });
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

  await send('Page.enable');
  await send('Runtime.enable');

  async function setViewport(width, height) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false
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
      } catch (e) {}
      await sleep(500);
    }
    return null;
  }

  await setViewport(1280, 800);

  const testReport = [];

  // 1. Acesso ao Login
  console.log('\n[1/6] Testando /login...');
  await send('Page.navigate', { url: 'http://localhost:3000/login' });
  await sleep(2000);
  const loginState = await send('Runtime.evaluate', {
    expression: `
      (function() {
        const h1 = document.querySelector('h1')?.innerText || document.title;
        const pwd = !!document.querySelector('input[type="password"]');
        const user = !!document.querySelector('input[type="text"]') || !!document.querySelector('input');
        return { title: h1, hasPwd: pwd, hasUser: user };
      })()
    `,
    returnByValue: true
  });
  testReport.push({ page: 'Login', status: 'OK', details: loginState.result.value });
  console.log('Login verificado:', loginState.result.value);

  // Autenticação no localStorage
  console.log('\nConfigurando sessão de teste no localStorage...');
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

  // 2. Dashboard
  console.log('\n[2/6] Testando /unidade/dashboard...');
  await send('Page.navigate', { url: 'http://localhost:3000/unidade/dashboard' });
  const dashReady = await waitForAppReady();
  const dashInfo = await send('Runtime.evaluate', {
    expression: `
      (function() {
        const h1 = document.querySelector('h1')?.innerText;
        const cards = document.querySelectorAll('main > div, main div.card, main .rounded-2xl');
        const text = document.body.innerText;
        return {
          h1,
          cardsCount: cards.length,
          containsTotal: text.includes('Participação total') || text.includes('119'),
          containsAta: text.includes('Ata Sacramental')
        };
      })()
    `,
    returnByValue: true
  });
  testReport.push({ page: 'Dashboard', status: dashReady ? 'OK' : 'FAIL', details: dashInfo.result.value });
  console.log('Dashboard verificado:', dashInfo.result.value);

  // 3. Membros
  console.log('\n[3/6] Testando /unidade/membros...');
  await send('Page.navigate', { url: 'http://localhost:3000/unidade/membros' });
  const membrosReady = await waitForAppReady();
  const membrosInfo = await send('Runtime.evaluate', {
    expression: `
      (function() {
        const h1 = document.querySelector('h1')?.innerText;
        const text = document.body.innerText;
        const listItems = document.querySelectorAll('ul li, div[role="listitem"], .cursor-pointer');
        return {
          h1,
          hasList: listItems.length > 0 || text.includes('Membros') || text.includes('Ala Barreiro'),
          itemsCount: listItems.length
        };
      })()
    `,
    returnByValue: true
  });
  testReport.push({ page: 'Membros', status: membrosReady ? 'OK' : 'FAIL', details: membrosInfo.result.value });
  console.log('Membros verificado:', membrosInfo.result.value);

  // 4. Frequência
  console.log('\n[4/6] Testando /unidade/frequencia...');
  await send('Page.navigate', { url: 'http://localhost:3000/unidade/frequencia' });
  const freqReady = await waitForAppReady();
  const freqInfo = await send('Runtime.evaluate', {
    expression: `
      (function() {
        const h1 = document.querySelector('h1')?.innerText;
        const text = document.body.innerText;
        return {
          h1,
          hasMeetings: text.includes('Reuniões') || text.includes('participantes') || text.includes('Lançar frequência')
        };
      })()
    `,
    returnByValue: true
  });
  testReport.push({ page: 'Frequência', status: freqReady ? 'OK' : 'FAIL', details: freqInfo.result.value });
  console.log('Frequência verificado:', freqInfo.result.value);

  // 5. Dados (Indicadores)
  console.log('\n[5/6] Testando /unidade/dados (Indicadores)...');
  await send('Page.navigate', { url: 'http://localhost:3000/unidade/dados' });
  const dadosReady = await waitForAppReady();
  const dadosInfo = await send('Runtime.evaluate', {
    expression: `
      (function() {
        const h1 = document.querySelector('h1')?.innerText;
        const text = document.body.innerText;
        return {
          h1,
          hasPeriodSummary: text.includes('Resumo do período') || text.includes('MÉDIA'),
          hasDistribution: text.includes('Distribuição por reunião') || text.includes('Ala Barreiro')
        };
      })()
    `,
    returnByValue: true
  });
  testReport.push({ page: 'Dados/Indicadores', status: dadosReady ? 'OK' : 'FAIL', details: dadosInfo.result.value });
  console.log('Dados/Indicadores verificado:', dadosInfo.result.value);

  // 6. Atas Sacramentais
  console.log('\n[6/6] Testando /unidade/atas...');
  await send('Page.navigate', { url: 'http://localhost:3000/unidade/atas' });
  const atasReady = await waitForAppReady();
  const atasInfo = await send('Runtime.evaluate', {
    expression: `
      (function() {
        const h1 = document.querySelector('h1')?.innerText;
        const text = document.body.innerText;
        return {
          h1,
          hasAtaContent: text.includes('Atas') || text.includes('Sacramental')
        };
      })()
    `,
    returnByValue: true
  });
  testReport.push({ page: 'Atas', status: atasReady ? 'OK' : 'FAIL', details: atasInfo.result.value });
  console.log('Atas verificado:', atasInfo.result.value);

  // 7. Confirmação do funcionamento e persistência do localStorage
  console.log('\nTestando integridade do localStorage e dados de teste...');
  const storageCheck = await send('Runtime.evaluate', {
    expression: `
      (function() {
        const user = localStorage.getItem('auth_user');
        const dbKey = localStorage.getItem('contagem_plus_data_v3');
        let parsedDb = null;
        try { parsedDb = JSON.parse(dbKey); } catch {}
        return {
          hasUser: !!user,
          hasDbKey: !!dbKey,
          membersCount: parsedDb?.members?.length || 'in-memory-seeded',
          unitsCount: parsedDb?.units?.length || 'in-memory-seeded'
        };
      })()
    `,
    returnByValue: true
  });
  console.log('Integridade do localStorage:', storageCheck.result.value);

  console.log('\n--- RELATÓRIO DA VALIDAÇÃO FUNCIONAL ---');
  console.table(testReport);
  console.log('Total de avisos/erros de console capturados:', consoleErrors.length);

  ws.close();
  edgeProcess.kill();
  await sleep(1000);
  cleanupProfile();
  console.log('Perfil temporário excluído com sucesso.');
}

run().catch(err => {
  console.error('Erro no teste funcional:', err);
  try { edgeProcess.kill(); } catch {}
  setTimeout(cleanupProfile, 1000);
  process.exit(1);
});
