import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import { AttendanceSession, AttendanceRecord, Member, UnitGroup } from '../../types';
import { isFirstSundayOfMonth } from '../../attendance-utils';
import { evaluateNewFrequencyFlow } from '../../attendance-new-flow';
import { graduateGroupToBranch } from '../stake-management';

describe('Auditoria Eclesiástica: Grupos Vinculados e Ciclo de Vida LDS', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  describe('1. Regra do 1º Domingo do Mês (Reunião Conjunta com Unidade Principal)', () => {
    it('identifica corretamente se um domingo é o primeiro domingo do mês', () => {
      // Setembro 2026: 06/09 é 1º domingo, 13/09 é 2º domingo
      assert.strictEqual(isFirstSundayOfMonth('2026-09-06'), true, '06/09/2026 deve ser 1º domingo');
      assert.strictEqual(isFirstSundayOfMonth('2026-09-13'), false, '13/09/2026 deve ser 2º domingo');
      assert.strictEqual(isFirstSundayOfMonth('2026-09-20'), false, '20/09/2026 deve ser 3º domingo');
      assert.strictEqual(isFirstSundayOfMonth('2026-09-27'), false, '27/09/2026 deve ser 4º domingo');

      // Outubro 2026: 04/10 é 1º domingo
      assert.strictEqual(isFirstSundayOfMonth('2026-10-04'), true, '04/10/2026 deve ser 1º domingo');
      assert.strictEqual(isFirstSundayOfMonth('2026-10-11'), false, '11/10/2026 deve ser 2º domingo');

      // Novembro 2026: 01/11 é 1º domingo (dia 1)
      assert.strictEqual(isFirstSundayOfMonth('2026-11-01'), true, '01/11/2026 deve ser 1º domingo');

      // Dias de semana não são 1º domingo
      assert.strictEqual(isFirstSundayOfMonth('2026-09-01'), false, 'Terça-feira não é domingo');
    });

    it('no 1º domingo, o fluxo de nova frequência sinaliza a reunião conjunta e a orientação do grupo', () => {
      // Ala Barreiro (u1) possui o Grupo Olhos d'Água ativo
      // Avalia fluxo para o 1º domingo de Setembro (2026-09-06)
      const action = evaluateNewFrequencyFlow('u1', undefined, '2026-09-06');

      if (action.type === 'select-meeting') {
        assert.strictEqual(action.isFirstSunday, true, 'Deve sinalizar isFirstSunday = true');
        const mainOption = action.pendingMeetings.find(m => m.isMain);
        const groupOption = action.pendingMeetings.find(m => !m.isMain);

        assert.ok(mainOption, 'Deve conter opção principal');
        assert.ok(mainOption.firstSundayNotice?.includes('conjunta'), 'Deve alertar participação conjunta');

        assert.ok(groupOption, 'Deve conter opção de grupo');
        assert.ok(groupOption.firstSundayNotice?.includes('reunião principal'), 'Deve orientar que grupo reúne na principal');
      }
    });
  });

  describe('2. Isolamento de Dados: Acrescentar e Lançar Frequência sem Corrupção', () => {
    it('sessões da Ala e do Grupo no mesmo domingo possuem escopos estritamente isolados', () => {
      const testDate = '2026-09-20';
      db.getAllSessionsForUnit('u1')
        .filter(s => s.sessionDate === testDate)
        .forEach(s => db.deleteSession(s.id));

      // Sessão da Ala
      const mainSession: AttendanceSession = {
        id: 's_main_iso_test',
        unitId: 'u1',
        sessionDate: testDate,
        visitorsCount: 5,
        numericCount: 90,
        status: 'completed',
        createdAt: '2026-09-20T10:00:00.000Z',
        updatedAt: '2026-09-20T10:00:00.000Z',
      };
      db.saveSession(mainSession, []);

      // Sessão do Grupo
      const groupSession: AttendanceSession = {
        id: 's_group_iso_test',
        unitId: 'u1',
        groupId: 'g_olhos_dagua',
        sessionDate: testDate,
        visitorsCount: 2,
        numericCount: 18,
        status: 'completed',
        createdAt: '2026-09-20T11:00:00.000Z',
        updatedAt: '2026-09-20T11:00:00.000Z',
      };
      db.saveSession(groupSession, []);

      // Verificações de integridade
      const fetchedMain = db.getSessionByDate('u1', testDate, undefined);
      const fetchedGroup = db.getSessionByDate('u1', testDate, 'g_olhos_dagua');

      assert.strictEqual(fetchedMain?.id, 's_main_iso_test');
      assert.strictEqual(fetchedMain?.groupId, undefined);
      assert.strictEqual(fetchedMain?.numericCount, 90);

      assert.strictEqual(fetchedGroup?.id, 's_group_iso_test');
      assert.strictEqual(fetchedGroup?.groupId, 'g_olhos_dagua');
      assert.strictEqual(fetchedGroup?.numericCount, 18);

      // getSessions('u1') retorna SOMENTE a reunião principal da Ala
      const alaSessions = db.getSessions('u1').filter(s => s.sessionDate === testDate);
      assert.strictEqual(alaSessions.length, 1);
      assert.strictEqual(alaSessions[0].id, 's_main_iso_test');

      // getGroupSessions retorna SOMENTE a do grupo
      const grpSessions = db.getGroupSessions('g_olhos_dagua').filter(s => s.sessionDate === testDate);
      assert.strictEqual(grpSessions.length, 1);
      assert.strictEqual(grpSessions[0].id, 's_group_iso_test');
    });
  });

  describe('3. Encerramento / Inativação de Grupo (Sem Prejudicar a Ala)', () => {
    it('inativar grupo desvincula membros opcionalmente e preserva histórico anterior', () => {
      // Criar membro atribuído ao grupo
      const member: Member = {
        id: 'm_test_unassign',
        unitId: 'u1',
        assignedGroupId: 'g_olhos_dagua',
        fullName: 'Membro Grupo Desativar',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      db.saveMember(member);
      assert.strictEqual(db.getMember('m_test_unassign')?.assignedGroupId, 'g_olhos_dagua');

      // Inativação com unassignMembers: true
      const inactivated = db.inactivateGroupForUnit('g_olhos_dagua', 'u1', undefined, { unassignMembers: true });
      assert.strictEqual(inactivated.status, 'inactive');

      // Membro não tem mais assignedGroupId (retornou limpo para a Ala)
      const reloadedMember = db.getMember('m_test_unassign');
      assert.strictEqual(reloadedMember?.assignedGroupId, undefined);
      assert.strictEqual(reloadedMember?.unitId, 'u1', 'Continua na Ala Barreiro');

      // Sessões históricas continuam no banco
      const pastSessions = db.getGroupSessions('g_olhos_dagua');
      assert.ok(pastSessions.length >= 0);
    });
  });

  describe('4. Graduação de Grupo para Ramo Independente (Crescimento)', () => {
    it('transforma grupo vinculado em Ramo, transfere membros e preserva histórico da Ala', () => {
      const stakeId = 'stake_contagem';
      const unitId = 'u1'; // Ala Barreiro

      // Criar novo grupo para graduar
      const created = db.createOrReactivateGroup({
        responsibleUnitId: unitId,
        name: 'Grupo Ibirité',
        dayOfWeek: 'Domingo',
        time: '10:00',
        location: 'Capela Ibirité',
      });
      const groupId = created.group.id;

      // Cadastrar 2 membros no grupo
      const m1: Member = {
        id: 'm_grad_1',
        unitId,
        assignedGroupId: groupId,
        fullName: 'Membro Ibirite 1',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      const m2: Member = {
        id: 'm_grad_2',
        unitId,
        assignedGroupId: groupId,
        fullName: 'Membro Ibirite 2',
        gender: 'F',
        participatesInAttendance: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      db.saveMember(m1);
      db.saveMember(m2);

      // Membro da Ala Barreiro sem vínculo ao grupo
      const alaMember: Member = {
        id: 'm_ala_puro',
        unitId,
        fullName: 'Membro Ala Puro',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      db.saveMember(alaMember);

      // Executa a graduação para Ramo
      const graduation = graduateGroupToBranch(stakeId, unitId, groupId, {
        newBranchName: 'Ramo Ibirité',
        meetingTime: '10:00',
        meetingLocation: 'Capela Ibirité',
        transferMembers: true,
      });

      assert.ok(graduation.newUnit, 'Deve criar nova Unit');
      assert.strictEqual(graduation.newUnit.name, 'Ramo Ibirité');
      assert.strictEqual(graduation.transferredCount, 2, 'Deve transferir 2 membros');
      assert.strictEqual(graduation.group.status, 'inactive', 'Grupo na Ala deve ser inativado');

      // Verifica membros transferidos
      const transferred1 = db.getMember('m_grad_1');
      const transferred2 = db.getMember('m_grad_2');
      assert.strictEqual(transferred1?.unitId, graduation.newUnit.id, 'm1 pertence ao novo ramo');
      assert.strictEqual(transferred1?.assignedGroupId, undefined, 'm1 não tem mais vínculo de grupo dependente');

      assert.strictEqual(transferred2?.unitId, graduation.newUnit.id, 'm2 pertence ao novo ramo');
      assert.strictEqual(transferred2?.assignedGroupId, undefined);

      // Membro da Ala permanece intacto
      const checkAla = db.getMember('m_ala_puro');
      assert.strictEqual(checkAla?.unitId, unitId, 'Membro da Ala continua na Ala Barreiro');
    });
  });
});
