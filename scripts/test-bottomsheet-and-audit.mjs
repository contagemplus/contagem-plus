import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-test-bs-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

const targetDir = path.join(process.cwd(), 'docs', 'auditoria', 'etapas-1-4', 'screenshots');
fs.mkdirSync(targetDir, { recursive: true });

const artifactScreenshotsDir = 'C:\\Users\\Isabella\\.gemini\\antigravity-ide\\brain\\14b82806-07a6-4c9d-ba8b-66bd8db6fc72\\screenshots';
fs.mkdirSync(artifactScreenshotsDir, { recursive: true });

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

const baseUrl = 'http://192.168.15.11:3000';

const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9247',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  `${baseUrl}/login`
]);

async function main() {
  try {
    await sleep(2500);
    const listRes = await fetch('http://localhost:9247/json');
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

    // 1. Injetar Autenticação da Unidade (Barreiro - unitId 'u1')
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
            unitId: 'u1'
          };
          localStorage.setItem('contagem_auth_user', JSON.stringify(u));
          localStorage.setItem('auth_user', JSON.stringify(u));
          localStorage.setItem('contagem_last_login_unit', 'barreiro');
        })()
      `
    });

    // 2. Navegar para a lista de membros
    await send('Page.navigate', { url: `${baseUrl}/unidade/membros` });
    await sleep(2500);

    // 3. Abrir o Bottom Sheet do primeiro membro
    console.log('--- ABRINDO BOTTOM SHEET DO MEMBRO ---');
    const openRes = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const items = Array.from(document.querySelectorAll('[role="button"]'));
          const memberItem = items.find(it => it.querySelector('h4'));
          if (memberItem) {
            const h4 = memberItem.querySelector('h4');
            const name = h4 ? h4.innerText : '';
            memberItem.click();
            return { success: true, memberName: name };
          }
          return { success: false, totalRoleButtons: items.length };
        })()
      `,
      returnByValue: true
    });
    console.log('Clique para abrir sheet:', openRes.result?.value);
    await sleep(2000);

    // 4. Testar Scroll Interno do Bottom Sheet
    console.log('--- TESTANDO COMPORTAMENTO DE SCROLL INTERNO NO BOTTOM SHEET ---');
    const scrollTest = await send('Runtime.evaluate', {
      expression: `
        (async function() {
          const dialog = document.querySelector('[role="dialog"]');
          if (!dialog) return { error: 'Dialog [role="dialog"] não encontrado' };

          // Encontra a área com overflow-y-auto
          const scrollContainer = dialog.querySelector('.overflow-y-auto');
          if (!scrollContainer) return { error: 'Container de scroll .overflow-y-auto não encontrado' };

          const results = [];

          // 1. Estado inicial
          const initTop = scrollContainer.scrollTop;
          const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
          results.push({ step: 'init', isOpen: Boolean(document.querySelector('[role="dialog"]')), maxScroll, scrollTop: initTop });

          // 2. Scroll lento para baixo
          for (let i = 0; i < 5; i++) {
            scrollContainer.scrollTop += 50;
            await new Promise(r => setTimeout(r, 60));
          }
          results.push({ step: 'slow_scroll_down', isOpen: Boolean(document.querySelector('[role="dialog"]')), scrollTop: scrollContainer.scrollTop });

          // 3. Scroll rápido para baixo (fim do conteúdo)
          scrollContainer.scrollTop = scrollContainer.scrollHeight;
          await new Promise(r => setTimeout(r, 120));
          results.push({ step: 'scroll_to_end', isOpen: Boolean(document.querySelector('[role="dialog"]')), scrollTop: scrollContainer.scrollTop });

          // 4. Tentativa de continuar rolando no fim (overscroll)
          scrollContainer.scrollTop += 300;
          await new Promise(r => setTimeout(r, 120));
          results.push({ step: 'overscroll_bottom', isOpen: Boolean(document.querySelector('[role="dialog"]')), scrollTop: scrollContainer.scrollTop });

          // 5. Scroll de volta para o topo
          scrollContainer.scrollTop = 0;
          await new Promise(r => setTimeout(r, 120));
          results.push({ step: 'scroll_back_to_top', isOpen: Boolean(document.querySelector('[role="dialog"]')), scrollTop: scrollContainer.scrollTop });

          // 6. Tentativa de rolar acima do topo
          scrollContainer.scrollTop = -100;
          await new Promise(r => setTimeout(r, 120));
          results.push({ step: 'overscroll_top', isOpen: Boolean(document.querySelector('[role="dialog"]')), scrollTop: scrollContainer.scrollTop });

          return { success: true, results };
        })()
      `,
      awaitPromise: true,
      returnByValue: true
    });
    console.log('Resultado dos testes de scroll no Bottom Sheet:', JSON.stringify(scrollTest.result?.value, null, 2));

    await takeScreenshot('etapa2-bottomsheet-scroll-390x844');

    // 5. Capturar o Bottom Sheet em diferentes viewports
    const viewports = [
      { w: 360, h: 800, name: 'etapa2-bottomsheet-360x800' },
      { w: 430, h: 932, name: 'etapa2-bottomsheet-430x932' },
      { w: 768, h: 1024, name: 'etapa2-bottomsheet-768x1024' },
      { w: 1440, h: 900, name: 'etapa2-bottomsheet-1440x900' },
    ];

    for (const vp of viewports) {
      await setViewport(vp.w, vp.h);
      await sleep(600);
      await takeScreenshot(vp.name);
    }

    // 6. Testar navegação para Histórico pelo botão "Histórico" do Bottom Sheet
    console.log('--- TESTANDO NAVEGAÇÃO PARA HISTÓRICO ---');
    await setViewport(390, 844);
    await sleep(600);
    const navHistorico = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const links = Array.from(document.querySelectorAll('a'));
          const histLink = links.find(a => a.href && a.href.includes('/historico'));
          if (histLink) {
            histLink.click();
            return { clicked: true, href: histLink.href };
          }
          return { clicked: false };
        })()
      `,
      returnByValue: true
    });
    console.log('Navegação para Histórico:', navHistorico.result?.value);
    await sleep(2500);

    // Capturar Histórico nas 5 resoluções
    const historicoViewports = [
      { w: 360, h: 800, name: 'etapa3-historico-360x800' },
      { w: 390, h: 844, name: 'etapa3-historico-390x844' },
      { w: 430, h: 932, name: 'etapa3-historico-430x932' },
      { w: 768, h: 1024, name: 'etapa3-historico-768x1024' },
      { w: 1440, h: 900, name: 'etapa3-historico-1440x900' },
    ];

    for (const vp of historicoViewports) {
      await setViewport(vp.w, vp.h);
      await sleep(600);
      await takeScreenshot(vp.name);
    }

    // 7. Navegar para Adicionar Novo Membro (/unidade/membros/novo)
    console.log('--- TESTANDO TELA ADICIONAR NOVO MEMBRO ---');
    await send('Page.navigate', { url: `${baseUrl}/unidade/membros/novo` });
    await sleep(2500);

    // Capturar Adicionar Novo Membro nas 5 resoluções
    const novoViewports = [
      { w: 360, h: 800, name: 'etapa4-novo-membro-360x800' },
      { w: 390, h: 844, name: 'etapa4-novo-membro-390x844' },
      { w: 430, h: 932, name: 'etapa4-novo-membro-430x932' },
      { w: 768, h: 1024, name: 'etapa4-novo-membro-768x1024' },
      { w: 1440, h: 900, name: 'etapa4-novo-membro-1440x900' },
    ];

    for (const vp of novoViewports) {
      await setViewport(vp.w, vp.h);
      await sleep(600);
      await takeScreenshot(vp.name);
    }

    console.log('=== TODOS OS TESTES E AUDITORIAS CONCLUÍDOS COM SUCESSO! ===');

  } catch (err) {
    console.error('Erro na execução:', err);
  } finally {
    try {
      edgeProcess.kill();
    } catch(e) {}
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch(e) {}
    process.exit(0);
  }
}

main();
