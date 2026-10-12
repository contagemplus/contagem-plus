import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-audit-modulo-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

const targetDir = path.join(process.cwd(), 'docs', 'auditoria', 'modulo-membros', 'screenshots');
fs.mkdirSync(targetDir, { recursive: true });

const artifactScreenshotsDir = 'C:\\Users\\Isabella\\.gemini\\antigravity-ide\\brain\\14b82806-07a6-4c9d-ba8b-66bd8db6fc72\\screenshots';
fs.mkdirSync(artifactScreenshotsDir, { recursive: true });

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

const baseUrl = 'http://192.168.15.11:3000';

const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9246',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  `${baseUrl}/login`
]);

async function main() {
  try {
    await sleep(2500);
    const listRes = await fetch('http://localhost:9246/json');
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
    await send('DOM.enable');

    async function setViewport(width, height) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 2,
        mobile: width < 600,
      });
    }

    async function takeScreenshot(name) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const buf = Buffer.from(data, 'base64');
      fs.writeFileSync(path.join(targetDir, `${name}.png`), buf);
      fs.writeFileSync(path.join(artifactScreenshotsDir, `${name}.png`), buf);
      console.log(`[Screenshot capturado]: ${name}.png`);
    }

    // 1. Injetar Autenticação da Unidade (Barreiro)
    await setViewport(390, 844);
    await send('Page.navigate', { url: `${baseUrl}/login` });
    await sleep(2000);

    await send('Runtime.evaluate', {
      expression: `
        (function() {
          const u = {
            id: 'user-barreiro',
            username: 'barreiro',
            name: 'Ala Barreiro',
            role: 'unidade',
            unitId: 'unit-barreiro'
          };
          localStorage.setItem('auth_user', JSON.stringify(u));
          localStorage.setItem('contagem_last_login_unit', 'barreiro');
        })()
      `
    });

    await sleep(1000);

    // 2. Página Principal Membros (390x844 e 1440x900)
    await setViewport(390, 844);
    await send('Page.navigate', { url: `${baseUrl}/unidade/membros` });
    await sleep(2000);
    await takeScreenshot('modulo-membros-principal-390x844');

    await setViewport(1440, 900);
    await sleep(1000);
    await takeScreenshot('modulo-membros-principal-1440x900');

    // 3. Submódulo Famílias (390x844 e 1440x900)
    await setViewport(390, 844);
    await send('Page.navigate', { url: `${baseUrl}/unidade/membros/familias` });
    await sleep(2000);
    await takeScreenshot('modulo-familias-390x844');

    await setViewport(1440, 900);
    await sleep(1000);
    await takeScreenshot('modulo-familias-1440x900');

    // 4. Submódulo Chamados (390x844 e 1440x900)
    await setViewport(390, 844);
    await send('Page.navigate', { url: `${baseUrl}/unidade/membros/chamados` });
    await sleep(2000);
    await takeScreenshot('modulo-chamados-390x844');

    await setViewport(1440, 900);
    await sleep(1000);
    await takeScreenshot('modulo-chamados-1440x900');

    // 5. Novo Membro (SubpageHeader + Sticky Footer) em 390x844 e 1440x900
    await setViewport(390, 844);
    await send('Page.navigate', { url: `${baseUrl}/unidade/membros/novo` });
    await sleep(2000);
    await takeScreenshot('modulo-membro-novo-390x844');

    await setViewport(1440, 900);
    await sleep(1000);
    await takeScreenshot('modulo-membro-novo-1440x900');

    // 6. Histórico Individual do primeiro membro
    const memberRes = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const raw = localStorage.getItem('contagem_plus_data_v3');
          if (raw) {
            const data = JSON.parse(raw);
            if (data.members && data.members.length > 0) {
              return data.members[0].id;
            }
          }
          return null;
        })()
      `,
      returnByValue: true
    });

    const firstMemberId = memberRes?.result?.value;
    if (firstMemberId) {
      await setViewport(390, 844);
      await send('Page.navigate', { url: `${baseUrl}/unidade/membros/${firstMemberId}/historico` });
      await sleep(2000);
      await takeScreenshot('modulo-historico-390x844');

      await setViewport(1440, 900);
      await sleep(1000);
      await takeScreenshot('modulo-historico-1440x900');
    }

    console.log('Auditoria visual concluída com sucesso!');
    ws.close();
  } catch (err) {
    console.error('Erro na auditoria visual:', err);
  } finally {
    edgeProcess.kill();
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
    process.exit(0);
  }
}

main();
