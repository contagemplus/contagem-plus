import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import { AttendanceSession, AttendanceRecord, Member, UnitGroup } from '../../types';
import { validateSave } from '../../attendance-save-flow';
import { getNextAvailableSundayFromToday } from '../../attendance-utils';

describe('Auditoria de Correções: Grupos Vinculados e Consolidação', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('Cenário 1: Ala sem grupo - Comportamento inalterado', () => {
    // Ala Eldorado (u2) não tem grupos
    const groups = db.getGroupsForUnit('u2', true);
    assert.strictEqual(groups.length, 0);

    const testDate = '2026-09-20';
    // Limpar sessões na data
    db.getAllSessionsForUnit('u2')
      .filter(s => s.sessionDate === testDate)
      .forEach(s => db.deleteSession(s.id));

    const session: AttendanceSession = {
      id: 'session-eldorado-c1',
      unitId: 'u2',
      sessionDate: testDate,
      visitorsCount: 2,
      numericCount: 50,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T10:00:00.000Z',
      updatedAt: '2026-09-20T10:00:00.000Z',
    };
    db.saveSession(session, []);

    const consolidated = db.getConsolidatedAttendanceForDate('u2', testDate);
    assert.strictEqual(consolidated.sessions.length, 1);
    assert.strictEqual(consolidated.sessions[0].id, 'session-eldorado-c1');
    assert.strictEqual(Object.keys(consolidated.breakdown.groups).length, 0);
  });

  it('Cenário 2: Ala Barreiro + Grupo Olhos d\'Água - João presente em ambos: Consolidação deduplica para 1 pessoa', () => {
    const testDate = '2026-09-20';

    // Limpa sessões da data em u1
    db.getAllSessionsForUnit('u1')
      .filter(s => s.sessionDate === testDate)
      .forEach(s => db.deleteSession(s.id));

    // Pega um membro de u1
    const members = db.getMembers('u1');
    const joao = members[0];
    assert.ok(joao, 'Deve existir membro');

    // 1. Cria sessão da Ala Barreiro com João presente
    const mainSession: AttendanceSession = {
      id: 'session-main-c2',
      unitId: 'u1',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 80,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T10:00:00.000Z',
      updatedAt: '2026-09-20T10:00:00.000Z',
    };
    const mainRecord: AttendanceRecord = {
      id: 'r_main_joao',
      sessionId: 'session-main-c2',
      memberId: joao.id,
      present: true,
      memberNameSnapshot: joao.fullName,
    };
    db.saveSession(mainSession, [mainRecord]);

    // 2. Cria sessão do Grupo Olhos d'Água com João presente
    const groupSession: AttendanceSession = {
      id: 'session-group-c2',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 15,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T11:00:00.000Z',
      updatedAt: '2026-09-20T11:00:00.000Z',
    };
    const groupRecord: AttendanceRecord = {
      id: 'r_group_joao',
      sessionId: 'session-group-c2',
      memberId: joao.id,
      present: true,
      memberNameSnapshot: joao.fullName,
    };
    db.saveSession(groupSession, [groupRecord]);

    // Executa consolidação através do método em storage.ts que agora usa getAllSessionsForUnit!
    const consolidated = db.getConsolidatedAttendanceForDate('u1', testDate);

    // Ambas as reuniões devem estar presentes
    assert.strictEqual(consolidated.sessions.length, 2, 'Consolidação deve incluir tanto a Ala quanto o Grupo');
    
    // João deve constar apenas 1 vez no total nominal consolidado
    assert.strictEqual(consolidated.totalNominalPresent, 1, 'João não pode ser contado em duplicidade no total nominal');
  });

  it('Cenário 3: João DESIGNADO para grupo, presente na Ala e Grupo - Grupo recebe prioridade', () => {
    const testDate = '2026-09-27';

    // Limpa sessões da data em u1
    db.getAllSessionsForUnit('u1')
      .filter(s => s.sessionDate === testDate)
      .forEach(s => db.deleteSession(s.id));

    // Configura João como designado para o grupo Olhos d'Água
    const joao: Member = {
      id: 'member-joao-designado',
      unitId: 'u1',
      assignedGroupId: 'g_olhos_dagua',
      fullName: 'João Designado',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };
    db.saveMember(joao);

    // Sessão da Ala
    const mainSession: AttendanceSession = {
      id: 'session-main-c3',
      unitId: 'u1',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 70,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-27T10:00:00.000Z',
      updatedAt: '2026-09-27T10:00:00.000Z',
    };
    // Sessão do Grupo
    const groupSession: AttendanceSession = {
      id: 'session-group-c3',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 15,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-27T11:00:00.000Z',
      updatedAt: '2026-09-27T11:00:00.000Z',
    };

    db.saveSession(mainSession, [{
      id: 'r_main_c3',
      sessionId: 'session-main-c3',
      memberId: joao.id,
      present: true,
      memberNameSnapshot: joao.fullName,
    }]);

    db.saveSession(groupSession, [{
      id: 'r_group_c3',
      sessionId: 'session-group-c3',
      memberId: joao.id,
      present: true,
      memberNameSnapshot: joao.fullName,
    }]);

    const consolidated = db.getConsolidatedAttendanceForDate('u1', testDate);
    const joaoPresence = consolidated.members[joao.id];

    assert.ok(joaoPresence, 'João deve ter presença calculada');
    assert.strictEqual(joaoPresence.attributedSessionId, 'session-group-c3', 'Grupo recebe prioridade para membro designado');
    assert.strictEqual(joaoPresence.attributedGroupId, 'g_olhos_dagua');
    assert.strictEqual(joaoPresence.attributionReason, 'assigned_group');
  });

  it('Cenário 4: Maria SEM DESIGNAÇÃO, presente na Ala e Grupo - Ala recebe prioridade', () => {
    const testDate = '2026-09-27';

    // Limpa sessões da data em u1
    db.getAllSessionsForUnit('u1')
      .filter(s => s.sessionDate === testDate)
      .forEach(s => db.deleteSession(s.id));

    // Maria não possui assignedGroupId
    const maria: Member = {
      id: 'member-maria-sem-designacao',
      unitId: 'u1',
      fullName: 'Maria Sem Designação',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };
    db.saveMember(maria);

    // Sessão da Ala
    const mainSession: AttendanceSession = {
      id: 'session-main-c4',
      unitId: 'u1',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 70,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-27T10:00:00.000Z',
      updatedAt: '2026-09-27T10:00:00.000Z',
    };
    // Sessão do Grupo
    const groupSession: AttendanceSession = {
      id: 'session-group-c4',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 15,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-27T11:00:00.000Z',
      updatedAt: '2026-09-27T11:00:00.000Z',
    };

    db.saveSession(mainSession, [{
      id: 'r_main_c4',
      sessionId: 'session-main-c4',
      memberId: maria.id,
      present: true,
      memberNameSnapshot: maria.fullName,
    }]);

    db.saveSession(groupSession, [{
      id: 'r_group_c4',
      sessionId: 'session-group-c4',
      memberId: maria.id,
      present: true,
      memberNameSnapshot: maria.fullName,
    }]);

    const consolidated = db.getConsolidatedAttendanceForDate('u1', testDate);
    const mariaPresence = consolidated.members[maria.id];

    assert.ok(mariaPresence, 'Maria deve ter presença calculada');
    assert.strictEqual(mariaPresence.attributedSessionId, 'session-main-c4', 'Ala principal recebe prioridade para membro sem designação');
    assert.strictEqual(mariaPresence.attributedGroupId, undefined);
    assert.strictEqual(mariaPresence.attributionReason, 'main_meeting');
  });

  it('Cenário 5: Novo grupo sem histórico anterior - Primeiro lançamento não exige frequência antiga da Ala', () => {
    // 1. Cria um novo grupo para u1
    const newGroupId = 'g_novo_sem_historico';
    const newGroup: UnitGroup = {
      id: newGroupId,
      responsibleUnitId: 'u1',
      name: 'Grupo Recém Criado',
      dayOfWeek: 'Domingo',
      time: '09:00',
      location: 'Capela',
      status: 'active',
      createdAt: '2026-09-19T00:00:00.000Z',
      updatedAt: '2026-09-19T00:00:00.000Z',
    };
    db.saveGroup(newGroup);

    // O grupo não possui nenhuma sessão anterior gravada
    const groupSessions = db.getGroupSessions(newGroupId);
    assert.strictEqual(groupSessions.length, 0);

    // A Ala possui várias sessões anteriores gravadas
    const alaSessions = db.getSessions('u1');
    assert.ok(alaSessions.length > 0, 'Ala deve ter histórico anterior');

    // Ao validar salvamento do novo grupo em uma data atual, a validação não deve bloquear por falta de sessões do grupo
    const validation = validateSave('u1', '2026-09-20', false, null, false, newGroupId);
    // Deve ser válido (não deve bloquear por lacunas da Ala)
    assert.strictEqual(validation.type, 'valid');

    // A lógica de bloqueio de domingo anterior no primeiro lançamento:
    // groupId ? db.getGroupSessions(groupId) : db.getSessions(unitId)
    const hasPastSessionsForGroup = (newGroupId ? db.getGroupSessions(newGroupId) : db.getSessions('u1')).length > 0;
    assert.strictEqual(hasPastSessionsForGroup, false, 'Novo grupo não tem sessões passadas e não deve ser bloqueado por domingos anteriores da Ala');
  });

  it('Correção 2: Aviso de sobreposição (getAttendanceOverlapNotice) encontra outras reuniões entre Ala e Grupo', () => {
    const testDate = '2026-09-20';

    // Membro designado para o grupo
    const joao: Member = {
      id: 'member-joao-overlap',
      unitId: 'u1',
      assignedGroupId: 'g_olhos_dagua',
      fullName: 'João Overlap',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };
    db.saveMember(joao);

    // Membro sem designação
    const maria: Member = {
      id: 'member-maria-overlap',
      unitId: 'u1',
      fullName: 'Maria Overlap',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };
    db.saveMember(maria);

    // Cria sessão da Ala com João e Maria
    const mainSession: AttendanceSession = {
      id: 'session-main-corr2',
      unitId: 'u1',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 80,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T10:00:00.000Z',
      updatedAt: '2026-09-20T10:00:00.000Z',
    };
    db.saveSession(mainSession, [
      { id: 'r_main_joao_ov', sessionId: 'session-main-corr2', memberId: joao.id, present: true, memberNameSnapshot: joao.fullName },
      { id: 'r_main_maria_ov', sessionId: 'session-main-corr2', memberId: maria.id, present: true, memberNameSnapshot: maria.fullName },
    ]);

    // Cria sessão do Grupo também com João e Maria
    const groupSession: AttendanceSession = {
      id: 'session-group-corr2',
      unitId: 'u1',
      groupId: 'g_olhos_dagua',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 15,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T11:00:00.000Z',
      updatedAt: '2026-09-20T11:00:00.000Z',
    };
    db.saveSession(groupSession, [
      { id: 'r_grp_joao_ov', sessionId: 'session-group-corr2', memberId: joao.id, present: true, memberNameSnapshot: joao.fullName },
      { id: 'r_grp_maria_ov', sessionId: 'session-group-corr2', memberId: maria.id, present: true, memberNameSnapshot: maria.fullName },
    ]);

    // 1. Ao avaliar a Ala: João é designado para o grupo, então a presença dele na Ala é sobreposta (atribuída ao grupo)
    const overlapFromMain = db.getAttendanceOverlapNotice(mainSession, [joao.id, maria.id]);
    assert.strictEqual(overlapFromMain.hasOverlap, true, 'Ala deve detectar sobreposição pois João é designado para o Grupo');
    assert.strictEqual(overlapFromMain.count, 1);
    assert.strictEqual(overlapFromMain.overlappingMembers[0].memberId, joao.id);
    assert.strictEqual(overlapFromMain.overlappingMembers[0].attributedMeetingName, "Grupo Olhos d'Água");

    // 2. Ao avaliar o Grupo: Maria não possui designação, então a presença dela no Grupo é sobreposta (atribuída à Ala)
    const overlapFromGroup = db.getAttendanceOverlapNotice(groupSession, [joao.id, maria.id]);
    assert.strictEqual(overlapFromGroup.hasOverlap, true, 'Grupo deve detectar sobreposição pois Maria tem prioridade na Ala');
    assert.strictEqual(overlapFromGroup.count, 1);
    assert.strictEqual(overlapFromGroup.overlappingMembers[0].memberId, maria.id);
  });

  it('Correção 4: Funções de data consideram groupId', () => {
    const testDate = '2026-09-20';
    // Cria sessão na data apenas para a Ala
    const mainSession: AttendanceSession = {
      id: 'session-main-corr4',
      unitId: 'u1',
      sessionDate: testDate,
      visitorsCount: 0,
      numericCount: 80,
      onlineCount: 0,
      status: 'completed',
      createdAt: '2026-09-20T10:00:00.000Z',
      updatedAt: '2026-09-20T10:00:00.000Z',
    };
    db.saveSession(mainSession, []);

    // Cria um outro grupo sem sessão nesta data
    const emptyGroupId = 'g_grupo_vazio_data';
    db.saveGroup({
      id: emptyGroupId,
      responsibleUnitId: 'u1',
      name: 'Grupo Vazio',
      dayOfWeek: 'Domingo',
      time: '09:00',
      location: 'Capela',
      status: 'active',
      createdAt: '2026-09-19T00:00:00.000Z',
      updatedAt: '2026-09-19T00:00:00.000Z',
    });

    const sundayDate = new Date('2026-09-20T12:00:00Z');
    // Para a Ala (sem groupId), 2026-09-20 já está ocupado
    const nextForAla = getNextAvailableSundayFromToday('u1', sundayDate);
    assert.notStrictEqual(nextForAla.toISOString().split('T')[0], '2026-09-20', 'Para a Ala, 2026-09-20 já está ocupado');

    // Para o grupo vazio, 2026-09-20 está livre!
    const nextForEmptyGroup = getNextAvailableSundayFromToday('u1', sundayDate, emptyGroupId);
    assert.strictEqual(nextForEmptyGroup.toISOString().split('T')[0], '2026-09-20', 'Para o grupo sem sessão, 2026-09-20 deve estar disponível');
  });
});
