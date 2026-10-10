import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import { AttendanceSession } from '../../types';

describe('Histórico de Frequência para Unidades e Grupos Vinculados', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('Cenário 1: Ala sem grupo (Ala Eldorado - u2): sem grupos disponíveis e histórico padrão', () => {
    // 1. Ala Eldorado não possui grupos
    const allGroups = db.getGroupsForUnit('u2', true);
    assert.strictEqual(allGroups.length, 0);

    // Grupos elegíveis para histórico
    const availableGroups = allGroups.filter(
      g => g.status === 'active' || db.getGroupSessions(g.id).length > 0
    );
    assert.strictEqual(availableGroups.length, 0, 'Unidade sem grupos não deve ter grupos no seletor');

    // Sessões da unidade
    const sessions = db.getSessions('u2');
    assert.ok(sessions.length > 0, 'Deve carregar as sessões da reunião principal da unidade');
    sessions.forEach(s => {
      assert.strictEqual(s.unitId, 'u2');
      assert.ok(!s.groupId, 'Sessões da reunião principal não possuem groupId');
    });
  });

  it('Cenário 2: Ala Barreiro (u1) com Grupo Olhos d\'Água ativo: alternância e separação estrita de sessões', () => {
    // 1. Grupos disponíveis
    const allGroups = db.getGroupsForUnit('u1', true);
    const availableGroups = allGroups.filter(
      g => g.status === 'active' || db.getGroupSessions(g.id).length > 0
    );
    assert.strictEqual(availableGroups.length, 1);
    assert.strictEqual(availableGroups[0].id, 'g_olhos_dagua');
    assert.strictEqual(availableGroups[0].name, "Grupo Olhos d'Água");

    // 2. Criar uma sessão na mesma data para a Reunião Principal e para o Grupo Olhos d'Água
    const testSunday = '2026-09-20';
    
    // Limpar sessões da data de teste se houver
    db.getAllSessionsForUnit('u1')
      .filter(s => s.sessionDate === testSunday)
      .forEach(s => db.deleteSession(s.id));

    const mainSession: AttendanceSession = {
      id: 'session-main-history-test',
      unitId: 'u1',
      sessionDate: testSunday,
      visitorsCount: 5,
      numericCount: 120,
      onlineCount: 10,
      status: 'completed',
      createdAt: '2026-09-20T10:00:00.000Z',
      updatedAt: '2026-09-20T10:00:00.000Z',
    };

    const groupSession: AttendanceSession = {
      id: 'session-group-history-test',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testSunday,
      visitorsCount: 2,
      numericCount: 25,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T18:00:00.000Z',
      updatedAt: '2026-09-20T18:00:00.000Z',
    };

    db.saveSession(mainSession, []);
    db.saveSession(groupSession, []);

    // 3. Ao selecionar a Reunião Principal (groupId: null / undefined)
    const mainSessions = db.getSessions('u1');
    const mainFound = mainSessions.find(s => s.id === 'session-main-history-test');
    const groupInMain = mainSessions.find(s => s.id === 'session-group-history-test');

    assert.ok(mainFound, 'Histórico da reunião principal deve conter a sessão principal');
    assert.strictEqual(groupInMain, undefined, 'Histórico da reunião principal NÃO deve conter a sessão do grupo');

    // 4. Ao selecionar o Grupo Olhos d'Água (groupId: 'g_olhos_dagua')
    const groupSessions = db.getGroupSessions('g_olhos_dagua');
    const groupFound = groupSessions.find(s => s.id === 'session-group-history-test');
    const mainInGroup = groupSessions.find(s => s.id === 'session-main-history-test');

    assert.ok(groupFound, 'Histórico do grupo deve conter a sessão do grupo');
    assert.strictEqual(mainInGroup, undefined, 'Histórico do grupo NÃO deve conter a sessão da reunião principal');
    assert.strictEqual(groupFound?.groupId, 'g_olhos_dagua');
  });

  it('Cenário 3: Grupo encerrado com histórico antigo permanece disponível e grupo inativo sem histórico é ocultado', () => {
    // 1. Cadastrar um grupo novo para a unidade
    const inactiveWithHistoryId = 'g_sarzedo_antigo';
    const inactiveWithoutHistoryId = 'g_ibirit_vazio';

    db.saveGroup({
      id: inactiveWithHistoryId,
      name: 'Grupo Sarzedo (Legado)',
      responsibleUnitId: 'u1',
      dayOfWeek: 'Domingo',
      time: '16:00',
      location: 'Sarzedo',
      status: 'active',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    });

    db.saveGroup({
      id: inactiveWithoutHistoryId,
      name: 'Grupo Ibirité (Nunca iniciado)',
      responsibleUnitId: 'u1',
      dayOfWeek: 'Domingo',
      time: '14:00',
      location: 'Ibirité',
      status: 'active',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    });

    // 2. Salvar histórico antigo para g_sarzedo_antigo
    const pastSession: AttendanceSession = {
      id: 'session-sarzedo-2025-06-01',
      unitId: 'u1',
      groupId: inactiveWithHistoryId,
      sessionDate: '2025-06-01', // Domingo
      visitorsCount: 3,
      numericCount: 18,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2025-06-01T16:00:00.000Z',
      updatedAt: '2025-06-01T16:00:00.000Z',
    };
    db.saveSession(pastSession, []);

    // 3. Inativar ambos os grupos
    db.inactivateGroup(inactiveWithHistoryId);
    db.inactivateGroup(inactiveWithoutHistoryId);

    // 4. Testar a regra de filtragem para o seletor de histórico
    const allGroups = db.getGroupsForUnit('u1', true);
    const availableForHistory = allGroups.filter(
      g => g.status === 'active' || db.getGroupSessions(g.id).length > 0
    );

    // Deve conter:
    // - Grupo Olhos d'Água (ativo)
    // - Grupo Sarzedo (inativo, mas com sessões gravadas)
    // NÃO deve conter:
    // - Grupo Ibirité (inativo e sem nenhuma sessão)
    const sarzedoGroup = availableForHistory.find(g => g.id === inactiveWithHistoryId);
    const ibiriteGroup = availableForHistory.find(g => g.id === inactiveWithoutHistoryId);

    assert.ok(sarzedoGroup, 'Grupo inativo com histórico DEVE constar no seletor de histórico');
    assert.strictEqual(sarzedoGroup?.status, 'inactive');
    assert.strictEqual(ibiriteGroup, undefined, 'Grupo inativo SEM histórico NÃO deve constar no seletor de histórico');

    // 5. Consultar as sessões do grupo inativo com histórico
    const sarzedoSessions = db.getGroupSessions(inactiveWithHistoryId);
    assert.strictEqual(sarzedoSessions.length, 1);
    assert.strictEqual(sarzedoSessions[0].id, 'session-sarzedo-2025-06-01');
    assert.strictEqual(sarzedoSessions[0].groupId, inactiveWithHistoryId);
  });
});
