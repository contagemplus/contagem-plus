import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import { evaluateNewFrequencyFlow } from '../../attendance-new-flow';
import { validateSave } from '../../attendance-save-flow';
import { AttendanceSession } from '../../types';

describe('Fluxo de Lançamento de Frequência para Grupos Vinculados', () => {
  beforeEach(() => {
    // Reset data to seed before each test
    db.resetDemoData();
  });

  it('1. Unidade sem grupos vinculados (Ala Eldorado - u2): comportamento padrão inalterado', () => {
    // Ala Eldorado (u2) não tem grupos vinculados
    const activeGroups = db.getActiveGroupsForUnit('u2');
    assert.strictEqual(activeGroups.length, 0);

    const flow = evaluateNewFrequencyFlow('u2');
    // Deve retornar navigate ou popup-not-sunday, NUNCA select-meeting
    assert.notStrictEqual(flow.type, 'select-meeting');
    assert.notStrictEqual(flow.type, 'all-already-exists');
  });

  it('2. Unidade com grupos vinculados (Ala Barreiro - u1) quando ambas as reuniões estão pendentes', () => {
    // Ala Barreiro (u1) tem o Grupo Olhos d'Água
    const activeGroups = db.getActiveGroupsForUnit('u1');
    assert.strictEqual(activeGroups.length, 1);
    assert.strictEqual(activeGroups[0].name, "Grupo Olhos d'Água");

    // Limpamos quaisquer sessões na data de teste para simular domingo sem lançamentos
    const testSunday = '2026-09-20'; // Domingo
    const sessions = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    sessions.forEach(s => db.deleteSession(s.id));

    const flow = evaluateNewFrequencyFlow('u1', undefined, testSunday);

    assert.strictEqual(flow.type, 'select-meeting');
    if (flow.type === 'select-meeting') {
      assert.strictEqual(flow.pendingMeetings.length, 2);
      
      const main = flow.pendingMeetings.find(m => m.isMain);
      const group = flow.pendingMeetings.find(m => !m.isMain);

      assert.ok(main, 'Deveria conter a reunião principal');
      assert.ok(group, 'Deveria conter o grupo vinculado');
      assert.strictEqual(main.name, 'Ala Barreiro (Principal)');
      assert.strictEqual(main.groupId, undefined);
      assert.strictEqual(group.name, "Grupo Olhos d'Água");
      assert.strictEqual(group.groupId, 'g_olhos_dagua');
    }
  });

  it('3. Unidade com grupos vinculados quando apenas o grupo está pendente: abre direto o grupo', () => {
    const testSunday = '2026-09-20';
    // Remove sessões da data
    const existing = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    existing.forEach(s => db.deleteSession(s.id));

    // Lança a frequência principal
    const mainSession: AttendanceSession = {
      id: 'session-main-2026-09-20',
      unitId: 'u1',
      sessionDate: testSunday,
      visitorsCount: 0,
      numericCount: 50,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T12:00:00.000Z',
      updatedAt: '2026-09-20T12:00:00.000Z',
    };
    db.saveSession(mainSession, []);

    const flow = evaluateNewFrequencyFlow('u1', undefined, testSunday);

    // Como apenas o Grupo Olhos d'Água está pendente, deve navegar direto para o grupo
    assert.strictEqual(flow.type, 'navigate');
    if (flow.type === 'navigate') {
      assert.strictEqual(flow.date, testSunday);
      assert.strictEqual(flow.groupId, 'g_olhos_dagua');
    }
  });

  it('4. Unidade com grupos vinculados quando apenas a principal está pendente: abre direto a principal', () => {
    const testSunday = '2026-09-20';
    const existing = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    existing.forEach(s => db.deleteSession(s.id));

    // Lança a frequência do grupo
    const groupSession: AttendanceSession = {
      id: 'session-group-2026-09-20',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testSunday,
      visitorsCount: 0,
      numericCount: 20,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T19:00:00.000Z',
      updatedAt: '2026-09-20T19:00:00.000Z',
    };
    db.saveSession(groupSession, []);

    const flow = evaluateNewFrequencyFlow('u1', undefined, testSunday);

    // Como apenas a reunião principal está pendente, deve navegar direto para a principal (sem groupId)
    assert.strictEqual(flow.type, 'navigate');
    if (flow.type === 'navigate') {
      assert.strictEqual(flow.date, testSunday);
      assert.strictEqual(flow.groupId, undefined);
    }
  });

  it('5. Unidade com grupos vinculados quando ambas já foram lançadas: exibe all-already-exists', () => {
    const testSunday = '2026-09-20';
    const existing = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    existing.forEach(s => db.deleteSession(s.id));

    // Lança a principal
    db.saveSession({
      id: 'session-main-2026-09-20',
      unitId: 'u1',
      sessionDate: testSunday,
      visitorsCount: 0,
      numericCount: 50,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T12:00:00.000Z',
      updatedAt: '2026-09-20T12:00:00.000Z',
    }, []);

    // Lança o grupo
    db.saveSession({
      id: 'session-group-2026-09-20',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testSunday,
      visitorsCount: 0,
      numericCount: 20,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T19:00:00.000Z',
      updatedAt: '2026-09-20T19:00:00.000Z',
    }, []);

    const flow = evaluateNewFrequencyFlow('u1', undefined, testSunday);

    assert.strictEqual(flow.type, 'all-already-exists');
    if (flow.type === 'all-already-exists') {
      assert.strictEqual(flow.allMeetings.length, 2);
      assert.strictEqual(flow.allMeetings[0].isPending, false);
      assert.strictEqual(flow.allMeetings[1].isPending, false);
    }
  });

  it('6. Validação de salvamento: permite frequência principal e de grupo no mesmo domingo sem conflito', () => {
    const testSunday = '2026-09-20';
    const existing = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    existing.forEach(s => db.deleteSession(s.id));

    // Salva a frequência principal no domingo
    db.saveSession({
      id: 'session-main-2026-09-20',
      unitId: 'u1',
      sessionDate: testSunday,
      visitorsCount: 0,
      numericCount: 50,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T12:00:00.000Z',
      updatedAt: '2026-09-20T12:00:00.000Z',
    }, []);

    // Tentar salvar outra frequência principal na mesma data deve acusar duplicidade
    const mainValidation = validateSave('u1', testSunday, false, null, true, undefined);
    assert.strictEqual(mainValidation.type, 'duplicate');

    // Mas validar para o grupo Olhos d'Água na mesma data deve ser VÁLIDO (não é duplicidade)
    const groupValidation = validateSave('u1', testSunday, false, null, true, 'g_olhos_dagua');
    assert.strictEqual(groupValidation.type, 'valid');

    // Agora salva o grupo
    db.saveSession({
      id: 'session-group-2026-09-20',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testSunday,
      visitorsCount: 0,
      numericCount: 20,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T19:00:00.000Z',
      updatedAt: '2026-09-20T19:00:00.000Z',
    }, []);

    // Agora o grupo também deve acusar duplicidade se tentar salvar de novo
    const groupValidation2 = validateSave('u1', testSunday, false, null, true, 'g_olhos_dagua');
    assert.strictEqual(groupValidation2.type, 'duplicate');
  });

  it('7. PARTE 1 — Lançar frequência com Grupo selecionado: sem frequência abre nova chamada do grupo', () => {
    const testSunday = '2026-09-20';
    const existing = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    existing.forEach(s => db.deleteSession(s.id));

    // Grupo Olhos d'Água selecionado explicitamente
    const flow = evaluateNewFrequencyFlow('u1', 'g_olhos_dagua', testSunday);

    assert.strictEqual(flow.type, 'navigate');
    if (flow.type === 'navigate') {
      assert.strictEqual(flow.date, testSunday);
      assert.strictEqual(flow.groupId, 'g_olhos_dagua', 'Deve preservar groupId do grupo');
    }
  });

  it('8. PARTE 1 — Lançar frequência com Grupo selecionado: com frequência abre edição do grupo', () => {
    const testSunday = '2026-09-20';
    const existing = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    existing.forEach(s => db.deleteSession(s.id));

    // Cria sessão existente para o grupo
    const groupSession: AttendanceSession = {
      id: 'session-group-test-exists',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testSunday,
      visitorsCount: 0,
      numericCount: 15,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T19:00:00.000Z',
      updatedAt: '2026-09-20T19:00:00.000Z',
    };
    db.saveSession(groupSession, []);

    const flow = evaluateNewFrequencyFlow('u1', 'g_olhos_dagua', testSunday);

    assert.strictEqual(flow.type, 'popup-already-exists');
    if (flow.type === 'popup-already-exists') {
      assert.strictEqual(flow.existingId, 'session-group-test-exists');
      assert.strictEqual(flow.groupId, 'g_olhos_dagua', 'Deve preservar groupId do grupo no popup-already-exists');
    }
  });

  it('9. PARTE 1 — Lançar frequência com Grupo selecionado fora do domingo: mantém contexto do grupo', () => {
    // Chamar sem targetDate em dia de semana simula o popup-not-sunday
    const flow = evaluateNewFrequencyFlow('u1', 'g_olhos_dagua');

    // Se hoje não for domingo (ou simulando fora do domingo)
    if (flow.type === 'popup-not-sunday') {
      assert.strictEqual(flow.groupId, 'g_olhos_dagua', 'Deve preservar groupId no popup-not-sunday');
    }
  });

  it('10. PARTE 1 — Lançar frequência com Ala Barreiro (Principal) selecionada explicitamente (null)', () => {
    const testSunday = '2026-09-20';
    const existing = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    existing.forEach(s => db.deleteSession(s.id));

    // Ala Barreiro selecionada explicitamente via targetGroupId = null
    const flow = evaluateNewFrequencyFlow('u1', null, testSunday);

    assert.strictEqual(flow.type, 'navigate');
    if (flow.type === 'navigate') {
      assert.strictEqual(flow.date, testSunday);
      assert.strictEqual(flow.groupId, undefined, 'Reunião principal não deve ter groupId');
    }
  });

  it('12. PARTE 1 — Lançar frequência com Ala Barreiro (Principal) selecionada via string "main"', () => {
    const testSunday = '2026-09-20';
    const existing = db.getSessions('u1').filter(s => s.sessionDate === testSunday);
    existing.forEach(s => db.deleteSession(s.id));

    // Ala Barreiro selecionada explicitamente via targetGroupId = 'main'
    const flow = evaluateNewFrequencyFlow('u1', 'main', testSunday);

    assert.strictEqual(flow.type, 'navigate');
    if (flow.type === 'navigate') {
      assert.strictEqual(flow.date, testSunday);
      assert.strictEqual(flow.groupId, undefined, 'Reunião principal não deve ter groupId');
    }

    // Com frequência já salva para a principal, deve acusar popup-already-exists
    db.saveSession({
      id: 'session-main-exists-test',
      unitId: 'u1',
      sessionDate: testSunday,
      visitorsCount: 0,
      numericCount: 40,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T12:00:00.000Z',
      updatedAt: '2026-09-20T12:00:00.000Z',
    }, []);

    const flowExists = evaluateNewFrequencyFlow('u1', 'main', testSunday);
    assert.strictEqual(flowExists.type, 'popup-already-exists');
    if (flowExists.type === 'popup-already-exists') {
      assert.strictEqual(flowExists.existingId, 'session-main-exists-test');
      assert.strictEqual(flowExists.groupId, undefined);
    }
  });
});
