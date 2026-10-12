import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-audit-membros-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

const screenshotsDir = path.join(process.cwd(), 'docs', 'auditoria', 'piloto-membros', 'screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9244',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  'http://localhost:3000/login'
]);

async function main() {
  try {
    await sleep(2500);
    const listRes = await fetch('http://localhost:9244/json');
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

    // 1. Injetar auth_user da Ala Barreiro
    await send('Page.navigate', { url: 'http://localhost:3000/login' });
    await sleep(1500);

    await send('Runtime.evaluate', {
      expression: `
        (() => {
          localStorage.setItem('auth_user', JSON.stringify({ id: 'usr1', username: 'barreiro', role: 'unidade', unitId: 'u1' }));
        })()
      `
    });

    const viewports = [
      { name: '360x800-compact', width: 360, height: 800, scale: 2, mobile: true },
      { name: '390x844-standard', width: 390, height: 844, scale: 3, mobile: true },
      { name: '430x932-promax', width: 430, height: 932, scale: 3, mobile: true },
      { name: '768x1024-tablet', width: 768, height: 1024, scale: 2, mobile: false },
      { name: '1440x900-desktop', width: 1440, height: 900, scale: 1, mobile: false },
    ];

    const auditMetrics = {};

    for (const vp of viewports) {
      console.log(`\nAuditando viewport: ${vp.name} (${vp.width}x${vp.height})`);

      await send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.scale,
        mobile: vp.mobile
      });

      await send('Page.navigate', { url: 'http://localhost:3000/unidade/membros' });
      await sleep(2000);

      // Capturar screenshot da lista de membros
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const shotPath = path.join(screenshotsDir, `membros-lista-${vp.name}.png`);
      fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
      console.log(`Saved screenshot: ${shotPath}`);

      // Coletar métricas do DOM
      const domMetrics = await send('Runtime.evaluate', {
        expression: `
          (() => {
            const pageHeader = document.querySelector('h1')?.getBoundingClientRect();
            const searchInput = document.querySelector('input[type="text"]')?.getBoundingClientRect();
            const actionButtons = Array.from(document.querySelectorAll('button, a')).filter(el => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            }).map(el => {
              const r = el.getBoundingClientRect();
              return {
                text: el.innerText.trim().slice(0, 30),
                tag: el.tagName,
                width: Math.round(r.width),
                height: Math.round(r.height),
                isUnder44px: r.height < 44 || r.width < 44
              };
            });

            const memberCards = Array.from(document.querySelectorAll('[role="button"]')).slice(0, 5).map(el => {
              const r = el.getBoundingClientRect();
              return {
                text: el.querySelector('h4')?.innerText || '',
                height: Math.round(r.height),
                width: Math.round(r.width)
              };
            });

            const scrollW = document.documentElement.scrollWidth;
            const innerW = window.innerWidth;
            const hasHorizontalScroll = scrollW > innerW;

            return JSON.stringify({
              scrollWidth: scrollW,
              innerWidth: innerW,
              hasHorizontalScroll,
              headerHeight: pageHeader ? Math.round(pageHeader.height) : 0,
              searchWidth: searchInput ? Math.round(searchInput.width) : 0,
              memberCardsSample: memberCards,
              smallButtons: actionButtons.filter(b => b.isUnder44px)
            });
          })()
        `
      });

      auditMetrics[vp.name] = JSON.parse(domMetrics.result.value);
    }

    // Capturar BottomSheet de Filtros em 390x844
    console.log('\nCapturando BottomSheet de Filtros em 390x844...');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await send('Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('[aria-label="Filtrar membros"]') || Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Filtros'));
          if (btn) btn.click();
        })()
      `
    });
    await sleep(1000);
    const filterShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(screenshotsDir, 'membros-filtersheet-390x844.png'), Buffer.from(filterShot.data, 'base64'));
    console.log('Saved screenshot: membros-filtersheet-390x844.png');

    // Fechar filtro
    await send('Runtime.evaluate', {
      expression: `
        (() => {
          const closeBtn = document.querySelector('[aria-label="Fechar janela"]');
          if (closeBtn) closeBtn.click();
        })()
      `
    });
    await sleep(800);

    // Capturar Perfil do Membro (MemberProfileSheet) em 390x844 e em Desktop 1440x900
    console.log('\nCapturando MemberProfileSheet em 390x844...');
    await send('Runtime.evaluate', {
      expression: `
        (() => {
          const firstCard = Array.from(document.querySelectorAll('[role="button"]')).find(el => el.querySelector('h4')) || document.querySelector('[role="button"]');
          if (firstCard) firstCard.click();
        })()
      `
    });
    await sleep(1500);
    const profileMobileShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(screenshotsDir, 'membros-profilesheet-390x844.png'), Buffer.from(profileMobileShot.data, 'base64'));
    console.log('Saved screenshot: membros-profilesheet-390x844.png');

    console.log('\nCapturando MemberProfileSheet em 1440x900 (Desktop)...');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(1000);
    const profileDesktopShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(screenshotsDir, 'membros-profilesheet-1440x900.png'), Buffer.from(profileDesktopShot.data, 'base64'));
    console.log('Saved screenshot: membros-profilesheet-1440x900.png');

    fs.writeFileSync(
      path.join(process.cwd(), 'docs', 'auditoria', 'piloto-membros', 'metricas-dom.json'),
      JSON.stringify(auditMetrics, null, 2),
      'utf8'
    );

    ws.close();
    edgeProcess.kill();
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
    console.log('\n--- Auditoria Visual Real Concluída com Sucesso ---');
  } catch (err) {
    console.error('Erro na auditoria visual:', err);
    edgeProcess.kill();
    process.exit(1);
  }
}

main();
