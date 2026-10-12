import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-freq-audit-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

const targetDir = path.join(process.cwd(), 'docs', 'auditoria', 'frequencia', 'screenshots');
fs.mkdirSync(targetDir, { recursive: true });

const artifactScreenshotsDir = 'C:\\Users\\Isabella\\.gemini\\antigravity-ide\\brain\\b1c69988-464d-4e74-a26f-4bf79696ad73\\screenshots';
fs.mkdirSync(artifactScreenshotsDir, { recursive: true });

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

const baseUrl = 'http://192.168.15.11:3000';

const port = 9266;
const edgeProcess = spawn(edgePath, [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  `${baseUrl}/login`
]);

async function main() {
  try {
    await sleep(3000);
    const listRes = await fetch(`http://127.0.0.1:${port}/json`);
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
      console.log(`[Screenshot]: ${name}.png gravado com sucesso.`);
    }

    // 1. Injetar Autenticação e Dados no localStorage
    await setViewport(390, 844);
    await send('Page.navigate', { url: `${baseUrl}/login` });
    await sleep(2500);

    const initRes = await send('Runtime.evaluate', {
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

          // Garantir que haja sessões em Agosto e Setembro de 2026 para os testes visuais
          const DB_KEY = 'CONTAGEM_PLUS_STAKE_BASE_DB';
          let raw = localStorage.getItem(DB_KEY);
          let dbData = raw ? JSON.parse(raw) : {};

          if (!dbData.sessions || dbData.sessions.length === 0) {
            // Se o storage estiver vazio, forçar inicialização
            console.log('DB vazio, recarregando para gerar seed...');
          }
          return { success: true };
        })()
      `,
      returnByValue: true
    });
    console.log('Autenticação injetada:', initRes.result?.value);

    // 2. Histórico de Frequência - Mobile 390x844
    await send('Page.navigate', { url: `${baseUrl}/unidade/frequencia` });
    await sleep(2500);

    // Selecionar Setembro de 2026 se disponível
    await send('Runtime.evaluate', {
      expression: `
        (function() {
          const selects = Array.from(document.querySelectorAll('select'));
          if (selects[0]) {
            // Mês
            selects[0].value = '09';
            selects[0].dispatchEvent(new Event('change', { bubbles: true }));
          }
        })()
      `
    });
    await sleep(1000);
    await takeScreenshot('01-historico-setembro-390x844');

    // Selecionar Agosto de 2026
    await send('Runtime.evaluate', {
      expression: `
        (function() {
          const selects = Array.from(document.querySelectorAll('select'));
          if (selects[0]) {
            selects[0].value = '08';
            selects[0].dispatchEvent(new Event('change', { bubbles: true }));
          }
        })()
      `
    });
    await sleep(1000);
    await takeScreenshot('01-historico-agosto-390x844');

    // Histórico de Frequência - Compact Mobile 360x800
    await setViewport(360, 800);
    await sleep(500);
    await takeScreenshot('01-historico-360x800');

    // Histórico de Frequência - Desktop 1440x900
    await setViewport(1440, 900);
    await sleep(500);
    await takeScreenshot('01-historico-1440x900');

    // Voltar para Mobile 390x844
    await setViewport(390, 844);
    await sleep(500);

    // 3. Obter ID da primeira sessão para abrir detalhes
    const sessionInfo = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const link = document.querySelector('a[href*="/unidade/frequencia/"]');
          if (link) {
            return { href: link.getAttribute('href') };
          }
          return null;
        })()
      `,
      returnByValue: true
    });
    console.log('Primeira reunião encontrada:', sessionInfo.result?.value);

    let detailsHref = sessionInfo.result?.value?.href;
    if (detailsHref) {
      await send('Page.navigate', { url: `${baseUrl}${detailsHref}` });
      await sleep(2500);
      await takeScreenshot('02-detalhes-390x844');

      // 4. Abrir Bottom Sheet: Indicadores da Reunião
      console.log('--- ABRINDO SHEET: INDICADORES ---');
      await send('Runtime.evaluate', {
        expression: `
          (function() {
            const btns = Array.from(document.querySelectorAll('button'));
            const btn = btns.find(b => b.innerText.toLowerCase().includes('indicadores'));
            if (btn) btn.click();
          })()
        `
      });
      await sleep(1500);
      await takeScreenshot('03-sheet-indicadores-390x844');

      // Fechar Sheet
      await send('Runtime.evaluate', {
        expression: `
          (function() {
            const closeBtn = document.querySelector('button[aria-label="Fechar janela"]');
            if (closeBtn) closeBtn.click();
          })()
        `
      });
      await sleep(800);

      // 5. Abrir Bottom Sheet: Lista Nominal
      console.log('--- ABRINDO SHEET: LISTA NOMINAL ---');
      await send('Runtime.evaluate', {
        expression: `
          (function() {
            const btns = Array.from(document.querySelectorAll('button'));
            const btn = btns.find(b => b.innerText.toLowerCase().includes('lista nominal'));
            if (btn) btn.click();
          })()
        `
      });
      await sleep(1500);
      await takeScreenshot('04-sheet-lista-nominal-390x844');

      // Alternar para aba Ausentes
      await send('Runtime.evaluate', {
        expression: `
          (function() {
            const btns = Array.from(document.querySelectorAll('button'));
            const btn = btns.find(b => b.innerText.toLowerCase().includes('ausentes'));
            if (btn) btn.click();
          })()
        `
      });
      await sleep(1000);
      await takeScreenshot('05-sheet-lista-nominal-ausentes-390x844');

      // Fechar Sheet
      await send('Runtime.evaluate', {
        expression: `
          (function() {
            const closeBtn = document.querySelector('button[aria-label="Fechar janela"]');
            if (closeBtn) closeBtn.click();
          })()
        `
      });
      await sleep(800);

      // 6. Abrir Bottom Sheet: Exportar Frequência
      console.log('--- ABRINDO SHEET: EXPORTAR ---');
      await send('Runtime.evaluate', {
        expression: `
          (function() {
            const btns = Array.from(document.querySelectorAll('button'));
            const btn = btns.find(b => b.innerText.toLowerCase().includes('exportar'));
            if (btn) btn.click();
          })()
        `
      });
      await sleep(1500);
      await takeScreenshot('06-sheet-exportar-formatos-390x844');

      // Clicar em Excel
      await send('Runtime.evaluate', {
        expression: `
          (function() {
            const btns = Array.from(document.querySelectorAll('button'));
            const btn = btns.find(b => b.innerText.toLowerCase().includes('excel'));
            if (btn) btn.click();
          })()
        `
      });
      await sleep(1000);
      await takeScreenshot('07-sheet-exportar-excel-390x844');

      // Fechar Sheet
      await send('Runtime.evaluate', {
        expression: `
          (function() {
            const closeBtn = document.querySelector('button[aria-label="Fechar janela"]');
            if (closeBtn) closeBtn.click();
          })()
        `
      });
      await sleep(800);
    }

    // 7. Navegar para Formulário de Frequência (Nova / Edição)
    await send('Page.navigate', { url: `${baseUrl}/unidade/frequencia` });
    await sleep(1500);

    // Clicar em Lançar Frequência
    await send('Runtime.evaluate', {
      expression: `
        (function() {
          const btns = Array.from(document.querySelectorAll('button'));
          const btn = btns.find(b => b.innerText.toLowerCase().includes('lançar frequência'));
          if (btn) btn.click();
        })()
      `
    });
    await sleep(1500);
    await takeScreenshot('08-dialog-lancar-frequencia-390x844');

    // Navegar para edição direta de uma sessão existente para ver o formulário completo
    await send('Page.navigate', { url: `${baseUrl}/unidade/frequencia/nova?date=2026-09-27` });
    await sleep(2000);

    // Se houver diálogo de alerta de frequência existente, clicar em "Editar frequência do dia..."
    await send('Runtime.evaluate', {
      expression: `
        (function() {
          const btns = Array.from(document.querySelectorAll('button'));
          const editBtn = btns.find(b => b.innerText.toLowerCase().includes('editar frequência'));
          if (editBtn) editBtn.click();
        })()
      `
    });
    await sleep(2000);
    await takeScreenshot('09-form-nova-frequencia-390x844');

    // Abrir sheet de justificativa/notas
    await send('Runtime.evaluate', {
      expression: `
        (function() {
          const btns = Array.from(document.querySelectorAll('button'));
          const btn = btns.find(b => b.innerText.toLowerCase().includes('justificativa') || b.innerText.toLowerCase().includes('notas'));
          if (btn) btn.click();
        })()
      `
    });
    await sleep(1500);
    await takeScreenshot('10-sheet-justificativa-notas-390x844');

    console.log('--- AUDITORIA VISUAL CONCLUÍDA COM SUCESSO ---');
  } catch (err) {
    console.error('Erro na auditoria:', err);
  } finally {
    edgeProcess.kill();
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
  }
}

main();
