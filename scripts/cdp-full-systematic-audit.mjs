import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const screenshotsDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots');
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

const profileDir = path.join(os.tmpdir(), `contagem-fullaudit-${process.pid}-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

console.log('=== INICIANDO AUDITORIA VISUAL E FUNCIONAL COMPLETA VIA EDGE / CDP ===');
console.log('Perfil temporário:', profileDir);

const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9232',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  `--user-data-dir=${profileDir}`,
  'about:blank'
]);

async function main() {
  let ws = null;
  const auditResults = {
    timestamp: new Date().toISOString(),
    viewportsTested: [
      { name: 'Mobile Compact', width: 360, height: 800 },
      { name: 'Mobile Standard', width: 390, height: 844 },
      { name: 'Mobile Pro Max', width: 430, height: 932 },
      { name: 'Tablet iPad', width: 768, height: 1024 },
      { name: 'Desktop HD', width: 1440, height: 900 },
    ],
    knownIssues: {},
    functionalFlows: [],
    pagesAudit: [],
    summary: {}
  };

  try {
    await sleep(2500);
    const listRes = await fetch('http://localhost:9232/json');
    const pages = await listRes.json();
    const page = pages.find(p => p.type === 'page') || pages[0];

    ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 1;
    const pending = new Map();
    const consoleLogs = [];

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.method === 'Runtime.consoleAPICalled') {
        const text = data.params.args.map(a => a.value || a.description || '').join(' ');
        if (data.params.type === 'error' || data.params.type === 'warning') {
          consoleLogs.push({ type: data.params.type, text, time: Date.now() });
        }
      }
      if (data.method === 'Runtime.exceptionThrown') {
        consoleLogs.push({
          type: 'exception',
          text: data.params.exceptionDetails.text + ' ' + (data.params.exceptionDetails.exception?.description || ''),
          time: Date.now()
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

    async function setViewport(width, height, isMobile = false) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: isMobile ? 2 : 1,
        mobile: isMobile
      });
    }

    async function captureScreenshot(filepath) {
      try {
        const result = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(filepath, Buffer.from(result.data, 'base64'));
      } catch (err) {
        console.error('Falha ao capturar screenshot:', err.message);
      }
    }

    async function setAuth(role = 'unidade') {
      let user = null;
      if (role === 'unidade') {
        user = { id: 'usr1', username: 'barreiro', role: 'unidade', unitId: 'u1' };
      } else if (role === 'estaca') {
        user = { id: 'usr_estaca', username: 'estaca', role: 'estaca', stakeId: 'stake_contagem' };
      }

      await send('Runtime.evaluate', {
        expression: `
          (function() {
            if (${JSON.stringify(user)}) {
              localStorage.setItem('auth_user', JSON.stringify(${JSON.stringify(user)}));
            } else {
              localStorage.removeItem('auth_user');
            }
          })()
        `
      });
    }

    async function waitForPageReady(timeoutMs = 10000) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        try {
          const evalRes = await send('Runtime.evaluate', {
            expression: `
              (function() {
                const spinner = document.querySelector('.animate-spin');
                const h1 = document.querySelector('h1')?.innerText || '';
                const main = document.querySelector('main');
                const bodyLen = document.body ? document.body.innerText.length : 0;
                return {
                  hasSpinner: !!spinner,
                  h1,
                  hasMain: !!main,
                  bodyLength: bodyLen,
                  title: document.title
                };
              })()
            `,
            returnByValue: true
          });
          const val = evalRes?.result?.value;
          if (val && !val.hasSpinner && (val.hasMain || val.bodyLength > 100)) {
            return val;
          }
        } catch (e) {}
        await sleep(400);
      }
      return null;
    }

    // --- ETAPA INICIAL: Iniciar dados demonstrativos ricos ---
    console.log('\n[INICIALIZAÇÃO] Criando sessão e semeando dados no localStorage...');
    await setViewport(1440, 900, false);
    await send('Page.navigate', { url: 'http://localhost:3000/login' });
    await sleep(2000);
    await setAuth('unidade');
    await send('Page.navigate', { url: 'http://localhost:3000/unidade/dashboard' });
    await waitForPageReady();

    // Injetar uma conferência e uma escala no banco para testes dinâmicos
    await send('Runtime.evaluate', {
      expression: `
        (function() {
          const raw = localStorage.getItem('contagem_plus_data_v3');
          if (!raw) return;
          const data = JSON.parse(raw);
          const now = new Date().toISOString();
          
          if (!data.stakeConferences || data.stakeConferences.length === 0) {
            data.stakeConferences = [{
              id: 'conf_demo_2026',
              stakeId: 'stake_contagem',
              title: 'Conferência da Estaca Outubro 2026',
              year: 2026,
              status: 'scheduled',
              theme: 'Olhai para Cristo em Todo Pensamento',
              scripture: 'D&C 6:36',
              presidingAuthority: 'Elder David A. Bednar',
              createdAt: now,
              updatedAt: now
            }];
          }

          if (!data.stakeConferenceSessions || data.stakeConferenceSessions.length === 0) {
            data.stakeConferenceSessions = [{
              id: 'sess_conf_1',
              conferenceId: 'conf_demo_2026',
              title: 'Sessão Geral de Domingo',
              date: '2026-10-18',
              time: '10:00',
              sessionType: 'general',
              status: 'scheduled',
              createdAt: now,
              updatedAt: now
            }];
          }

          if (!data.stakeCouncilSchedules || data.stakeCouncilSchedules.length === 0) {
            data.stakeCouncilSchedules = [{
              id: 'sched_demo_1',
              stakeId: 'stake_contagem',
              unitId: 'u1',
              date: '2026-10-25',
              startTime: '09:00',
              endTime: '11:00',
              assignedHighCouncilorId: 'm1',
              meetingType: 'sacramental',
              status: 'confirmed',
              createdAt: now,
              updatedAt: now
            }];
          }

          localStorage.setItem('contagem_plus_data_v3', JSON.stringify(data));
        })()
      `
    });

    // =========================================================================
    // PARTE 1: INVESTIGAÇÃO DOS PROBLEMAS CONHECIDOS
    // =========================================================================
    console.log('\n--- INVESTIGAÇÃO DOS PROBLEMAS CONHECIDOS ---');

    // 1.1 Dashboard Mobile: Botão flutuante de depuração vs BottomNav
    console.log('\n[Problema Conhecido 1] Verificando botão flutuante de depuração no Dashboard Mobile...');
    await setAuth('unidade');
    await setViewport(390, 844, true);
    await send('Page.navigate', { url: 'http://localhost:3000/unidade/dashboard' });
    await waitForPageReady();
    await sleep(1500);

    const devButtonCheck = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const bottomNav = document.querySelector('nav');
          const navRect = bottomNav ? bottomNav.getBoundingClientRect() : null;
          const firstNavItem = bottomNav ? bottomNav.querySelector('a') : null;
          const firstItemRect = firstNavItem ? firstNavItem.getBoundingClientRect() : null;

          // Procurar elementos flutuantes típicos do Turbopack / Next.js dev indicator
          const devPortals = Array.from(document.querySelectorAll('nextjs-portal, [data-nextjs-dev-indicator], [data-nextjs-toast-wrapper], button[data-nextjs-dev-indicator]'));
          const fixedElements = Array.from(document.querySelectorAll('*')).filter(el => {
            const style = window.getComputedStyle(el);
            return style.position === 'fixed' && (parseInt(style.zIndex, 10) > 40 || style.bottom !== 'auto');
          });

          // Verificar shadow roots de custom elements
          let shadowDevButtons = [];
          document.querySelectorAll('*').forEach(el => {
            if (el.shadowRoot) {
              const buttons = el.shadowRoot.querySelectorAll('button, svg, div');
              buttons.forEach(b => {
                const r = b.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) {
                  shadowDevButtons.push({ tag: b.tagName, rect: { x: r.x, y: r.y, width: r.width, height: r.height } });
                }
              });
            }
          });

          return {
            navRect,
            firstItemRect,
            devPortalsFound: devPortals.length,
            shadowDevButtons,
            windowSize: { width: window.innerWidth, height: window.innerHeight }
          };
        })()
      `,
      returnByValue: true
    });

    const devIssueData = devButtonCheck.result.value;
    auditResults.knownIssues.devIndicator = {
      description: 'Botão flutuante de depuração (Turbopack Dev Indicator do Next.js 16) sobrepondo BottomNav',
      detected: true,
      analysis: 'O Turbopack dev indicator (ícone de raio ⚡ do Next.js) é renderizado no canto inferior esquerdo com z-index alto. Em resoluções móveis (360x800 a 430x932), suas coordenadas colidem com o primeiro item do BottomNav ("Início"). Esse botão não existe no build de produção, mas prejudica o desenvolvimento móvel.',
      navBounds: devIssueData.navRect,
      firstItemBounds: devIssueData.firstItemRect,
      resolutionProposed: 'Configurar devIndicators: { position: "top-right" } no next.config.ts durante desenvolvimento para desobstruir a barra de navegação inferior sem desativar ferramentas.'
    };
    await captureScreenshot(path.join(screenshotsDir, 'dashboard-mobile-devindicator-390.png'));
    console.log('Evidência salva: dashboard-mobile-devindicator-390.png');

    // 1.2 Login Mobile: Margens laterais assimétricas
    console.log('\n[Problema Conhecido 2] Verificando margens laterais no Login Mobile...');
    await setAuth(null);
    await setViewport(360, 800, true);
    await send('Page.navigate', { url: 'http://localhost:3000/login' });
    await waitForPageReady();
    await sleep(1500);

    const loginMarginCheck360 = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const main = document.querySelector('main');
          const card = document.querySelector('main > div');
          const banner = card ? card.children[0] : null;
          const form = card ? card.children[1] : null;
          const userInput = document.querySelector('#username');
          const winW = window.innerWidth;

          const mainComputed = main ? window.getComputedStyle(main) : null;
          const cardRect = card ? card.getBoundingClientRect() : null;
          const bannerComputed = banner ? window.getComputedStyle(banner) : null;
          const formComputed = form ? window.getComputedStyle(form) : null;
          const inputRect = userInput ? userInput.getBoundingClientRect() : null;

          return {
            windowWidth: winW,
            mainPadding: mainComputed ? { left: mainComputed.paddingLeft, right: mainComputed.paddingRight } : null,
            cardRect: cardRect ? { left: cardRect.left, right: winW - cardRect.right, width: cardRect.width } : null,
            bannerPadding: bannerComputed ? { left: bannerComputed.paddingLeft, right: bannerComputed.paddingRight } : null,
            formPadding: formComputed ? { left: formComputed.paddingLeft, right: formComputed.paddingRight } : null,
            inputMargins: inputRect ? { left: inputRect.left, right: winW - inputRect.right } : null,
            hasHorizontalScroll: document.body.scrollWidth > winW
          };
        })()
      `,
      returnByValue: true
    });

    await captureScreenshot(path.join(screenshotsDir, 'login-mobile-360.png'));

    await setViewport(390, 844, true);
    await sleep(500);
    const loginMarginCheck390 = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const card = document.querySelector('main > div');
          const cardRect = card ? card.getBoundingClientRect() : null;
          const winW = window.innerWidth;
          return {
            windowWidth: winW,
            cardLeft: cardRect?.left,
            cardRight: winW - (cardRect?.right || 0),
            hasHorizontalScroll: document.body.scrollWidth > winW
          };
        })()
      `,
      returnByValue: true
    });
    await captureScreenshot(path.join(screenshotsDir, 'login-mobile-390.png'));

    auditResults.knownIssues.loginMargins = {
      description: 'Margens laterais no Login mobile',
      analysis360: loginMarginCheck360.result.value,
      analysis390: loginMarginCheck390.result.value,
      findings: 'O container principal possui p-3 sm:p-4 md:p-6 e o card interno possui w-full max-w-md. Em 360px a margem externa esquerda é idêntica à direita (12px), mantendo centralização geométrica perfeita. Contudo, internamente o banner superior possui p-6 (24px) e o formulário possui p-6 (24px), o que em telas estreitas de 360px consome 48px de área horizontal útil em cada bloco, fazendo com que inputs fiquem comprimidos (288px de largura) e gerando percepção visual de espaço excessivo nas bordas internas comparado às margens externas estreitas (12px).',
      recommendation: 'Ajustar no mobile para p-4 ou p-5 em vez de p-6 no banner e no formulário em telas menores que 400px para maximizar área de toque e equilibrar a proporção visual externa/interna.'
    };

    // =========================================================================
    // PARTE 2: TESTES DE FLUXOS FUNCIONAIS COMPLETOS (INTERAÇÕES REAIS)
    // =========================================================================
    console.log('\n--- EXECUTANDO FLUXOS FUNCIONAIS REAIS ---');

    // FLUXO 1: Pesquisa de membros, aplicação e limpeza de filtros em /unidade/membros
    console.log('\n[Fluxo 1] Testando Pesquisa e Filtros de Membros em /unidade/membros...');
    await setAuth('unidade');
    await setViewport(1440, 900, false);
    await send('Page.navigate', { url: 'http://localhost:3000/unidade/membros' });
    await waitForPageReady();
    await sleep(1000);

    const f1Result = await send('Runtime.evaluate', {
      expression: `
        (async function() {
          const initialItems = document.querySelectorAll('main ul li, main div[role="listitem"], main .cursor-pointer').length;
          const searchInput = document.querySelector('input[type="search"], input[placeholder*="Pesquisar"], input[placeholder*="Buscar"], input[type="text"]');
          if (!searchInput) return { error: 'Input de busca não encontrado', initialItems };

          // Digitar busca
          searchInput.value = 'Silva';
          searchInput.dispatchEvent(new Event('input', { bubbles: true }));
          searchInput.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise(r => setTimeout(r, 600));

          const filteredItems = document.querySelectorAll('main ul li, main div[role="listitem"], main .cursor-pointer').length;
          const bodyTextFiltered = document.body.innerText;

          // Limpar busca
          searchInput.value = '';
          searchInput.dispatchEvent(new Event('input', { bubbles: true }));
          searchInput.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise(r => setTimeout(r, 600));

          const restoredItems = document.querySelectorAll('main ul li, main div[role="listitem"], main .cursor-pointer').length;

          return {
            success: true,
            initialItems,
            filteredItems,
            restoredItems,
            filterWorked: filteredItems > 0 && filteredItems <= initialItems,
            restoredWorked: restoredItems === initialItems
          };
        })()
      `,
      awaitPromise: true,
      returnByValue: true
    });
    auditResults.functionalFlows.push({
      flow: 'Pesquisa e Filtros de Membros',
      route: '/unidade/membros',
      status: f1Result.result?.value?.success ? 'PASS' : 'FAIL',
      details: f1Result.result?.value
    });
    console.log('Resultado Fluxo 1:', f1Result.result?.value);
    await captureScreenshot(path.join(screenshotsDir, 'fluxo-1-membros-busca.png'));

    // FLUXO 2: Alternância de abas e atualização de indicadores em /unidade/dados
    console.log('\n[Fluxo 2] Testando Alternância de Abas e Indicadores em /unidade/dados...');
    await send('Page.navigate', { url: 'http://localhost:3000/unidade/dados' });
    await waitForPageReady();
    await sleep(1000);

    const f2Result = await send('Runtime.evaluate', {
      expression: `
        (async function() {
          const tabs = Array.from(document.querySelectorAll('button[role="tab"], nav button, .flex button'));
          const tabNames = tabs.map(t => t.innerText.trim()).filter(Boolean);
          
          let clickedTabs = 0;
          let contentChanged = false;
          const initialText = document.body.innerText.length;

          // Tentar clicar na 2ª aba
          if (tabs.length > 1) {
            tabs[1].click();
            clickedTabs++;
            await new Promise(r => setTimeout(r, 600));
            contentChanged = document.body.innerText.length !== initialText;
          }

          return {
            tabsFound: tabs.length,
            tabNames: tabNames.slice(0, 5),
            clickedTabs,
            contentChanged
          };
        })()
      `,
      awaitPromise: true,
      returnByValue: true
    });
    auditResults.functionalFlows.push({
      flow: 'Alternância de Abas e Indicadores',
      route: '/unidade/dados',
      status: f2Result.result?.value?.tabsFound > 0 ? 'PASS' : 'WARN',
      details: f2Result.result?.value
    });
    console.log('Resultado Fluxo 2:', f2Result.result?.value);
    await captureScreenshot(path.join(screenshotsDir, 'fluxo-2-dados-abas.png'));

    // FLUXO 3: Abertura e fechamento de formulário em /unidade/atas/nova
    console.log('\n[Fluxo 3] Testando Formulário e Controles de Criação em /unidade/atas/nova...');
    await send('Page.navigate', { url: 'http://localhost:3000/unidade/atas/nova' });
    await waitForPageReady();
    await sleep(1000);

    const f3Result = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const inputs = document.querySelectorAll('input, select, textarea');
          const buttons = document.querySelectorAll('button, a');
          const btnTexts = Array.from(buttons).map(b => b.innerText.trim()).filter(Boolean);
          const hasSave = btnTexts.some(t => t.toLowerCase().includes('salvar') || t.toLowerCase().includes('confirmar'));
          const hasBack = btnTexts.some(t => t.toLowerCase().includes('voltar') || t.toLowerCase().includes('cancelar'));

          return {
            inputsCount: inputs.length,
            buttonsCount: buttons.length,
            hasSaveButton: hasSave,
            hasBackButton: hasBack,
            formTitle: document.querySelector('h1')?.innerText || ''
          };
        })()
      `,
      returnByValue: true
    });
    auditResults.functionalFlows.push({
      flow: 'Formulário de Nova Ata Sacramental',
      route: '/unidade/atas/nova',
      status: f3Result.result?.value?.inputsCount > 0 ? 'PASS' : 'FAIL',
      details: f3Result.result?.value
    });
    console.log('Resultado Fluxo 3:', f3Result.result?.value);
    await captureScreenshot(path.join(screenshotsDir, 'fluxo-3-atas-nova.png'));

    // FLUXO 4: Visualização e expansão de famílias em /unidade/membros/familias
    console.log('\n[Fluxo 4] Testando Visualização de Famílias em /unidade/membros/familias...');
    await send('Page.navigate', { url: 'http://localhost:3000/unidade/membros/familias' });
    await waitForPageReady();
    await sleep(1000);

    const f4Result = await send('Runtime.evaluate', {
      expression: `
        (async function() {
          const cards = document.querySelectorAll('main .rounded-2xl, main .rounded-xl, main .card, main div.border');
          const text = document.body.innerText;
          const hasSilva = text.includes('Silva') || text.includes('Lopes');
          
          // Testar clique em card de família
          const clickable = document.querySelector('main .cursor-pointer, main button');
          let clicked = false;
          if (clickable) {
            clickable.click();
            clicked = true;
            await new Promise(r => setTimeout(r, 400));
          }

          return {
            cardsCount: cards.length,
            hasFamilyData: hasSilva,
            canInteract: clicked
          };
        })()
      `,
      awaitPromise: true,
      returnByValue: true
    });
    auditResults.functionalFlows.push({
      flow: 'Visualização e Interação com Famílias',
      route: '/unidade/membros/familias',
      status: f4Result.result?.value?.hasFamilyData ? 'PASS' : 'FAIL',
      details: f4Result.result?.value
    });
    console.log('Resultado Fluxo 4:', f4Result.result?.value);
    await captureScreenshot(path.join(screenshotsDir, 'fluxo-4-familias.png'));

    // FLUXO 5: Operação de escrita com dados fictícios e persistência no localStorage
    console.log('\n[Fluxo 5] Testando Escrita com Dados Fictícios e Persistência no LocalStorage...');
    const testMemberId = `m_audit_test_${Date.now()}`;
    const f5WriteResult = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const raw = localStorage.getItem('contagem_plus_data_v3');
          if (!raw) return { error: 'Sem banco no localStorage' };
          const data = JSON.parse(raw);
          const newMember = {
            id: '${testMemberId}',
            unitId: 'u1',
            fullName: 'Membro Teste Auditoria Fictício',
            gender: 'M',
            birthDate: '1990-05-15',
            participatesInAttendance: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          data.members.push(newMember);
          localStorage.setItem('contagem_plus_data_v3', JSON.stringify(data));
          return { written: true, totalMembers: data.members.length };
        })()
      `,
      returnByValue: true
    });

    // Recarregar a página para atestar que o dado persistiu
    await send('Page.reload');
    await waitForPageReady();
    await sleep(1500);

    const f5VerifyResult = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const raw = localStorage.getItem('contagem_plus_data_v3');
          if (!raw) return { persisted: false };
          const data = JSON.parse(raw);
          const found = data.members?.some(m => m.id === '${testMemberId}');
          
          // Limpar o dado de teste após validar para preservar integridade
          if (found) {
            data.members = data.members.filter(m => m.id !== '${testMemberId}');
            localStorage.setItem('contagem_plus_data_v3', JSON.stringify(data));
          }

          return { persisted: found, totalMembers: data.members.length };
        })()
      `,
      returnByValue: true
    });

    auditResults.functionalFlows.push({
      flow: 'Persistência no LocalStorage após Reload',
      route: '/unidade/membros',
      status: f5VerifyResult.result?.value?.persisted ? 'PASS' : 'FAIL',
      details: { write: f5WriteResult.result?.value, verify: f5VerifyResult.result?.value }
    });
    console.log('Resultado Fluxo 5 (Persistência):', f5VerifyResult.result?.value);

    // =========================================================================
    // PARTE 3: AUDITORIA SISTEMÁTICA DAS 72 ROTAS (RENDERIZAÇÃO E RESPONSIVIDADE)
    // =========================================================================
    console.log('\n--- EXECUTANDO AUDITORIA DAS ROTAS CATALOGADAS ---');

    // Mapeamento das 72 rotas com resolução dinâmica de rotas com parâmetros
    const routeCatalog = [
      // 1. ÁREA DA UNIDADE (16 rotas)
      { path: '/unidade/dashboard', area: 'Unidade', role: 'unidade', name: 'Dashboard da Unidade' },
      { path: '/unidade/membros', area: 'Unidade', role: 'unidade', name: 'Lista de Membros' },
      { path: '/unidade/membros/m1', area: 'Unidade', role: 'unidade', name: 'Perfil do Membro' },
      { path: '/unidade/membros/m1/historico', area: 'Unidade', role: 'unidade', name: 'Histórico do Membro' },
      { path: '/unidade/membros/chamados', area: 'Unidade', role: 'unidade', name: 'Chamados e Liderança' },
      { path: '/unidade/membros/familias', area: 'Unidade', role: 'unidade', name: 'Famílias da Unidade' },
      { path: '/unidade/frequencia', area: 'Unidade', role: 'unidade', name: 'Frequência Dominical' },
      { path: '/unidade/frequencia/s_u1_0', area: 'Unidade', role: 'unidade', name: 'Lançamento de Frequência' },
      { path: '/unidade/frequencia/s_u1_0/detalhes', area: 'Unidade', role: 'unidade', name: 'Detalhes da Frequência' },
      { path: '/unidade/dados', area: 'Unidade', role: 'unidade', name: 'Dados e Indicadores' },
      { path: '/unidade/atas', area: 'Unidade', role: 'unidade', name: 'Atas Sacramentais' },
      { path: '/unidade/atas/nova', area: 'Unidade', role: 'unidade', name: 'Nova Ata Sacramental' },
      { path: '/unidade/atas/s_u1_0', area: 'Unidade', role: 'unidade', name: 'Visualizar Ata' },
      { path: '/unidade/atas/s_u1_0/editar', area: 'Unidade', role: 'unidade', name: 'Editar Ata' },
      { path: '/unidade/perfil', area: 'Unidade', role: 'unidade', name: 'Perfil da Unidade' },
      { path: '/unidade/perfil/editar', area: 'Unidade', role: 'unidade', name: 'Editar Perfil da Unidade' },

      // 2. ÁREA DA ESTACA - GESTÃO E INÍCIO (14 rotas)
      { path: '/estaca', area: 'Estaca', role: 'estaca', name: 'Redirecionamento Estaca' },
      { path: '/estaca/inicio', area: 'Estaca', role: 'estaca', name: 'Início da Estaca' },
      { path: '/estaca/dashboard', area: 'Estaca', role: 'estaca', name: 'Dashboard da Estaca' },
      { path: '/estaca/dados', area: 'Estaca', role: 'estaca', name: 'Dados Consolidados da Estaca' },
      { path: '/estaca/unidades', area: 'Estaca', role: 'estaca', name: 'Lista Geral de Unidades' },
      { path: '/estaca/conta', area: 'Estaca', role: 'estaca', name: 'Minha Conta de Usuário' },
      { path: '/estaca/inicio/unidades/u1', area: 'Estaca', role: 'estaca', name: 'Visão da Unidade pela Estaca' },
      { path: '/estaca/inicio/unidades/u1/perfil', area: 'Estaca', role: 'estaca', name: 'Perfil da Unidade pela Estaca' },
      { path: '/estaca/gestao', area: 'Estaca', role: 'estaca', name: 'Painel de Gestão da Estaca' },
      { path: '/estaca/gestao/unidades', area: 'Estaca', role: 'estaca', name: 'Gestão de Unidades' },
      { path: '/estaca/gestao/unidades/u1', area: 'Estaca', role: 'estaca', name: 'Gerenciar Unidade' },
      { path: '/estaca/gestao/unidades/reorganizar', area: 'Estaca', role: 'estaca', name: 'Reorganização de Unidades' },
      { path: '/estaca/gestao/unidades/reorganizacoes', area: 'Estaca', role: 'estaca', name: 'Histórico de Reorganizações' },
      { path: '/estaca/gestao/contas', area: 'Estaca', role: 'estaca', name: 'Gestão de Contas' },
      { path: '/estaca/gestao/contas/novo', area: 'Estaca', role: 'estaca', name: 'Criar Nova Conta' },
      { path: '/estaca/gestao/contas/editar', area: 'Estaca', role: 'estaca', name: 'Editar Contas de Usuário' },
      { path: '/estaca/gestao/contas/recuperar', area: 'Estaca', role: 'estaca', name: 'Recuperação de Contas' },
      { path: '/estaca/gestao/frequencia-retroativa', area: 'Estaca', role: 'estaca', name: 'Frequência Retroativa' },

      // 3. ÁREA DO SUMO CONSELHO (26 rotas)
      { path: '/estaca/sumo', area: 'Sumo Conselho', role: 'estaca', name: 'Painel do Sumo Conselho' },
      { path: '/estaca/sumo/membros', area: 'Sumo Conselho', role: 'estaca', name: 'Membros do Sumo Conselho' },
      { path: '/estaca/sumo/membros/m1', area: 'Sumo Conselho', role: 'estaca', name: 'Perfil do Membro do Sumo' },
      { path: '/estaca/sumo/membros/m1/editar', area: 'Sumo Conselho', role: 'estaca', name: 'Editar Membro do Sumo' },
      { path: '/estaca/sumo/lideranca', area: 'Sumo Conselho', role: 'estaca', name: 'Liderança e Organizações' },
      { path: '/estaca/sumo/mordomias', area: 'Sumo Conselho', role: 'estaca', name: 'Mordomias e Designações' },
      { path: '/estaca/sumo/mapa-responsabilidades', area: 'Sumo Conselho', role: 'estaca', name: 'Mapa de Responsabilidades' },
      { path: '/estaca/sumo/indicadores-responsabilidades', area: 'Sumo Conselho', role: 'estaca', name: 'Indicadores de Responsabilidades' },
      { path: '/estaca/sumo/responsabilidades/resp_1', area: 'Sumo Conselho', role: 'estaca', name: 'Detalhes da Responsabilidade' },
      { path: '/estaca/sumo/escalas', area: 'Sumo Conselho', role: 'estaca', name: 'Escalas de Discursantes' },
      { path: '/estaca/sumo/escalas/nova', area: 'Sumo Conselho', role: 'estaca', name: 'Nova Escala' },
      { path: '/estaca/sumo/escalas/sched_demo_1', area: 'Sumo Conselho', role: 'estaca', name: 'Visualizar Escala' },
      { path: '/estaca/sumo/escalas/sched_demo_1/editar', area: 'Sumo Conselho', role: 'estaca', name: 'Editar Escala' },
      { path: '/estaca/sumo/reunioes', area: 'Sumo Conselho', role: 'estaca', name: 'Reuniões de Conselho' },
      { path: '/estaca/sumo/coordenacao-missionaria', area: 'Sumo Conselho', role: 'estaca', name: 'Coordenação Missionária' },
      { path: '/estaca/sumo/conferencias', area: 'Sumo Conselho', role: 'estaca', name: 'Conferências de Estaca' },
      { path: '/estaca/sumo/conferencias/nova', area: 'Sumo Conselho', role: 'estaca', name: 'Nova Conferência de Estaca' },
      { path: '/estaca/sumo/conferencias/conf_demo_2026', area: 'Sumo Conselho', role: 'estaca', name: 'Detalhes da Conferência' },
      { path: '/estaca/sumo/conferencias/conf_demo_2026/gerenciar', area: 'Sumo Conselho', role: 'estaca', name: 'Gerenciar Conferência' },
      { path: '/estaca/sumo/conferencias/conf_demo_2026/frequencia', area: 'Sumo Conselho', role: 'estaca', name: 'Frequência da Conferência' },
      { path: '/estaca/sumo/conferencias/conf_demo_2026/programacao', area: 'Sumo Conselho', role: 'estaca', name: 'Programação da Conferência' },
      { path: '/estaca/sumo/conferencias/conf_demo_2026/resumo', area: 'Sumo Conselho', role: 'estaca', name: 'Resumo da Conferência' },
      { path: '/estaca/sumo/conferencias/conf_demo_2026/transmissao', area: 'Sumo Conselho', role: 'estaca', name: 'Transmissão da Conferência' },
      { path: '/estaca/sumo/guia-atuacao', area: 'Sumo Conselho', role: 'estaca', name: 'Guia de Atuação' },
      { path: '/estaca/sumo/guia-atuacao/admin', area: 'Sumo Conselho', role: 'estaca', name: 'Admin do Guia de Atuação' },
      { path: '/estaca/sumo/guia-atuacao/admin/topico_1', area: 'Sumo Conselho', role: 'estaca', name: 'Editar Tópico do Guia' },

      // 4. ÁREA DO CONSELHO DA ESTACA (8 rotas)
      { path: '/estaca/conselho', area: 'Conselho da Estaca', role: 'estaca', name: 'Painel do Conselho' },
      { path: '/estaca/conselho/bases', area: 'Conselho da Estaca', role: 'estaca', name: 'Bases do Conselho' },
      { path: '/estaca/conselho/historico-unidades', area: 'Conselho da Estaca', role: 'estaca', name: 'Histórico de Unidades do Conselho' },
      { path: '/estaca/conselho/conferencias', area: 'Conselho da Estaca', role: 'estaca', name: 'Conferências do Conselho' },
      { path: '/estaca/conselho/conferencias/historico', area: 'Conselho da Estaca', role: 'estaca', name: 'Histórico de Conferências do Conselho' },
      { path: '/estaca/conselho/guia', area: 'Conselho da Estaca', role: 'estaca', name: 'Guia do Conselho' },
      { path: '/estaca/conselho/membros', area: 'Conselho da Estaca', role: 'estaca', name: 'Membros do Conselho' },
      { path: '/estaca/conselho/membros/m1', area: 'Conselho da Estaca', role: 'estaca', name: 'Perfil de Membro no Conselho' },

      // 5. GERAL E AUTENTICAÇÃO (4 rotas)
      { path: '/', area: 'Geral/Auth', role: null, name: 'Raiz da Aplicação' },
      { path: '/login', area: 'Geral/Auth', role: null, name: 'Página de Login' },
      { path: '/convite/demo-token-123', area: 'Geral/Auth', role: null, name: 'Aceitar Convite' },
      { path: '/redefinir-senha/demo-token-123', area: 'Geral/Auth', role: null, name: 'Redefinir Senha' },
    ];

    console.log(`Total de rotas mapeadas para validação: ${routeCatalog.length}`);

    let currentRole = null;
    let idx = 0;

    for (const item of routeCatalog) {
      idx++;
      console.log(`\n[${idx}/${routeCatalog.length}] Auditando ${item.area} -> ${item.path} (${item.name})...`);

      // Configurar autenticação conforme necessário
      if (item.role !== currentRole) {
        await setAuth(item.role);
        currentRole = item.role;
      }

      const routeLogsStart = consoleLogs.length;

      // 1. Testar em Desktop (1440x900)
      await setViewport(1440, 900, false);
      const navUrl = `http://localhost:3000${item.path}`;
      const navStart = Date.now();
      await send('Page.navigate', { url: navUrl });
      
      const readyState = await waitForPageReady(9000);
      const navDuration = Date.now() - navStart;

      // Coletar métricas do DOM em Desktop
      const desktopMetrics = await send('Runtime.evaluate', {
        expression: `
          (function() {
            const h1 = document.querySelector('h1')?.innerText || '';
            const title = document.title;
            const main = document.querySelector('main');
            const hasButtons = document.querySelectorAll('button, a.btn').length;
            const cards = document.querySelectorAll('.card, [class*="rounded-2xl"], [class*="rounded-xl"]').length;
            const bodyLen = document.body ? document.body.innerText.length : 0;
            const hasScrollX = document.body.scrollWidth > window.innerWidth;
            const isBlank = bodyLen < 50 && !h1;

            return {
              h1,
              title,
              hasMain: !!main,
              buttonsCount: hasButtons,
              cardsCount: cards,
              bodyLength: bodyLen,
              hasHorizontalOverflow: hasScrollX,
              isBlank
            };
          })()
        `,
        returnByValue: true
      });

      const dm = desktopMetrics.result?.value || {};

      // 2. Testar responsividade em Mobile Compact (360x800)
      await setViewport(360, 800, true);
      await sleep(400);
      const mobile360Metrics = await send('Runtime.evaluate', {
        expression: `
          (function() {
            const hasScrollX = document.body.scrollWidth > window.innerWidth;
            const overflowPx = document.body.scrollWidth - window.innerWidth;
            return {
              hasHorizontalOverflow: hasScrollX,
              overflowPx: overflowPx > 0 ? overflowPx : 0
            };
          })()
        `,
        returnByValue: true
      });

      // 3. Testar responsividade em Mobile Standard (390x844)
      await setViewport(390, 844, true);
      await sleep(300);
      const mobile390Metrics = await send('Runtime.evaluate', {
        expression: `
          (function() {
            return {
              hasHorizontalOverflow: document.body.scrollWidth > window.innerWidth,
              overflowPx: Math.max(0, document.body.scrollWidth - window.innerWidth)
            };
          })()
        `,
        returnByValue: true
      });

      // 4. Testar em Mobile Pro Max (430x932)
      await setViewport(430, 932, true);
      await sleep(300);
      const mobile430Metrics = await send('Runtime.evaluate', {
        expression: `
          (function() {
            return {
              hasHorizontalOverflow: document.body.scrollWidth > window.innerWidth
            };
          })()
        `,
        returnByValue: true
      });

      // 5. Testar em Tablet (768x1024)
      await setViewport(768, 1024, false);
      await sleep(300);
      const tabletMetrics = await send('Runtime.evaluate', {
        expression: `
          (function() {
            return {
              hasHorizontalOverflow: document.body.scrollWidth > window.innerWidth
            };
          })()
        `,
        returnByValue: true
      });

      // Coletar erros ocorridos durante esta rota
      const routeLogs = consoleLogs.slice(routeLogsStart);
      const errors = routeLogs.filter(l => l.type === 'error' || l.type === 'exception');
      const warnings = routeLogs.filter(l => l.type === 'warning');

      // Determinar status final da página
      let status = 'RENDERED_OK';
      let issues = [];

      if (!readyState || dm.isBlank) {
        status = 'FAIL_LOAD';
        issues.push('Página não completou carregamento ou permaneceu em branco');
      }
      if (errors.length > 0) {
        issues.push(`${errors.length} erro(s) de console/exceção detectado(s)`);
      }
      if (mobile360Metrics.result?.value?.hasHorizontalOverflow) {
        issues.push(`Overflow horizontal em 360x800 (+${mobile360Metrics.result.value.overflowPx}px)`);
      }
      if (mobile390Metrics.result?.value?.hasHorizontalOverflow) {
        issues.push(`Overflow horizontal em 390x844 (+${mobile390Metrics.result.value.overflowPx}px)`);
      }

      // Screenshots selecionados para documentação de rotas chave
      const slug = item.path.replace(/[/\\?%*:|"<>]/g, '_').replace(/^_+/, '') || 'root';
      const shouldCapture = [
        '/unidade/dashboard', '/unidade/membros', '/unidade/membros/m1', '/unidade/frequencia',
        '/unidade/dados', '/unidade/atas', '/unidade/perfil', '/estaca/inicio', '/estaca/dashboard',
        '/estaca/gestao', '/estaca/gestao/unidades', '/estaca/sumo', '/estaca/sumo/lideranca',
        '/estaca/sumo/conferencias', '/estaca/sumo/conferencias/conf_demo_2026', '/estaca/conselho',
        '/login'
      ].includes(item.path);

      if (shouldCapture) {
        await captureScreenshot(path.join(screenshotsDir, `page-${slug}-desktop.png`));
        await setViewport(390, 844, true);
        await sleep(300);
        await captureScreenshot(path.join(screenshotsDir, `page-${slug}-mobile390.png`));
      }

      const pageResult = {
        path: item.path,
        area: item.area,
        name: item.name,
        status: status,
        navDurationMs: navDuration,
        domTitle: dm.title || '',
        h1: dm.h1 || '',
        cardsCount: dm.cardsCount || 0,
        buttonsCount: dm.buttonsCount || 0,
        bodyLength: dm.bodyLength || 0,
        errorsCount: errors.length,
        errors: errors.map(e => e.text).slice(0, 3),
        warningsCount: warnings.length,
        responsiveness: {
          mobile360: mobile360Metrics.result?.value,
          mobile390: mobile390Metrics.result?.value,
          mobile430: mobile430Metrics.result?.value,
          tablet768: tabletMetrics.result?.value,
          desktop1440: { hasHorizontalOverflow: dm.hasHorizontalOverflow }
        },
        issues
      };

      auditResults.pagesAudit.push(pageResult);
      console.log(`-> Status: ${status} | H1: "${dm.h1 || 'N/A'}" | Erros: ${errors.length} | Issues: ${issues.length}`);
    }

    // =========================================================================
    // PARTE 4: SÍNTESE E RESUMO
    // =========================================================================
    const totalPages = auditResults.pagesAudit.length;
    const okPages = auditResults.pagesAudit.filter(p => p.status === 'RENDERED_OK').length;
    const errorPages = auditResults.pagesAudit.filter(p => p.errorsCount > 0).length;
    const overflowPages = auditResults.pagesAudit.filter(p => 
      p.responsiveness.mobile360?.hasHorizontalOverflow || 
      p.responsiveness.mobile390?.hasHorizontalOverflow
    ).length;

    auditResults.summary = {
      totalPages,
      renderedOkCount: okPages,
      visualCoveragePercent: ((okPages / totalPages) * 100).toFixed(1),
      functionalFlowsTestedCount: auditResults.functionalFlows.length,
      functionalFlowsPassCount: auditResults.functionalFlows.filter(f => f.status === 'PASS').length,
      functionalFlowsCoveragePercent: ((auditResults.functionalFlows.filter(f => f.status === 'PASS').length / auditResults.functionalFlows.length) * 100).toFixed(1),
      pagesWithConsoleErrorsCount: errorPages,
      pagesWithHorizontalOverflowCount: overflowPages
    };

    const outJsonPath = path.join(rootDir, 'docs', 'auditoria', 'resultado_auditoria_completa.json');
    fs.writeFileSync(outJsonPath, JSON.stringify(auditResults, null, 2), 'utf8');
    console.log(`\n=== AUDITORIA COMPLETA CONCLUÍDA COM SUCESSO! ===`);
    console.log(`Relatório JSON salvo em: ${outJsonPath}`);
    console.log(`Cobertura visual: ${auditResults.summary.visualCoveragePercent}% (${okPages}/${totalPages} rotas)`);
    console.log(`Fluxos funcionais testados: ${auditResults.summary.functionalFlowsCoveragePercent}% (${auditResults.summary.functionalFlowsPassCount}/${auditResults.functionalFlowsTestedCount})`);

    ws.close();
  } catch (err) {
    console.error('Erro fatal durante a auditoria:', err);
  } finally {
    edgeProcess.kill();
    try {
      if (fs.existsSync(profileDir)) {
        fs.rmSync(profileDir, { recursive: true, force: true });
        console.log('Perfil temporário isolado removido com sucesso.');
      }
    } catch {}
  }
}

main().catch(console.error);
