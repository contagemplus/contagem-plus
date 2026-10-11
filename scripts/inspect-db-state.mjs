import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profileDir = path.join(os.tmpdir(), `contagem-inspect-${process.pid}-${Date.now()}`);
fs.mkdirSync(profileDir, { recursive: true });

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

const edgeProcess = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9231',
  '--no-sandbox',
  '--disable-gpu',
  `--user-data-dir=${profileDir}`,
  'http://localhost:3000/unidade/dashboard'
]);

async function main() {
  try {
    await sleep(3000);
    const listRes = await fetch('http://localhost:9231/json');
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

    await send('Runtime.enable');
    await send('Page.enable');

    // Login as barreiro to populate db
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

    await send('Page.navigate', { url: 'http://localhost:3000/unidade/dashboard' });
    await sleep(2000);

    const dbSummary = await send('Runtime.evaluate', {
      expression: `
        (function() {
          const raw = localStorage.getItem('contagem_plus_data_v3');
          if (!raw) return { error: 'No raw db found' };
          const data = JSON.parse(raw);
          return {
            membersCount: data.members?.length || 0,
            firstMemberId: data.members?.[0]?.id,
            sessionsCount: data.sessions?.length || 0,
            firstSessionId: data.sessions?.[0]?.id,
            unitsCount: data.units?.length || 0,
            firstUnitId: data.units?.[0]?.id,
            conferencesCount: data.stakeConferences?.length || 0,
            firstConferenceId: data.stakeConferences?.[0]?.id,
            schedulesCount: data.stakeCouncilSchedules?.length || 0,
            firstScheduleId: data.stakeCouncilSchedules?.[0]?.id,
            familiesCount: data.families?.length || 0,
            firstFamilyId: data.families?.[0]?.id,
          };
        })()
      `,
      returnByValue: true
    });

    console.log('DB State Summary:', JSON.stringify(dbSummary.result.value, null, 2));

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
