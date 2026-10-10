import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const screenshotsDir = path.join(rootDir, 'docs', 'auditoria', 'screenshots');
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profileDir = path.join(screenshotsDir, 'temp-chrome-profile');
if (!fs.existsSync(profileDir)) {
  fs.mkdirSync(profileDir, { recursive: true });
}

async function warmup() {
  console.log('Aquecendo rotas do Next.js dev server...');
  try {
    await fetch('http://localhost:3000/login');
    console.log('Login aquecido!');
  } catch (e) {
    console.log('Falha ao aquecer:', e.message);
  }
}

const commonArgs = [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-background-networking',
  '--disable-default-apps',
  '--disable-sync',
  '--disable-translate',
  '--hide-scrollbars',
  '--metrics-recording-only',
  '--mute-audio',
  '--no-first-run',
  '--safebrowsing-disable-auto-update',
  `--user-data-dir=${profileDir}`,
];

async function capture() {
  await warmup();
  
  const outDesktop = path.join(screenshotsDir, 'login_desktop.png');
  const outMobile = path.join(screenshotsDir, 'login_mobile.png');

  try {
    // Desktop - aguarda 3s virtuais para garantir o fim do spinner
    execFileSync(chromePath, [
      ...commonArgs,
      '--window-size=1280,800',
      '--virtual-time-budget=3000',
      `--screenshot=${outDesktop}`,
      'http://localhost:3000/login'
    ], { timeout: 20000 });

    // Mobile - aguarda 3s virtuais
    execFileSync(chromePath, [
      ...commonArgs,
      '--window-size=390,844',
      '--virtual-time-budget=3000',
      `--screenshot=${outMobile}`,
      'http://localhost:3000/login'
    ], { timeout: 20000 });

    console.log('Captura desktop /login:', fs.existsSync(outDesktop) ? `${fs.statSync(outDesktop).size} bytes` : 'FALHOU');
    console.log('Captura mobile /login:', fs.existsSync(outMobile) ? `${fs.statSync(outMobile).size} bytes` : 'FALHOU');
  } catch (e) {
    console.error('Erro na execução do Chrome:', e.message);
  }
}

capture();
