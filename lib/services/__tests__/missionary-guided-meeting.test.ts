import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import {
  getGuidedMeetingData,
  saveGuidedMeeting,
  getMissionaryQualityMetrics,
  getPendingMissionaryActions,
} from '../missionary-guided-service';
import type { Member, Unit, User } from '../../types';

describe('Reunião Guiada de Coordenação Missionária — Lógica e Regras de Negócio', () => {
  const STAKE_ID = 'stake-test-guided';
  const UNIT_A_ID = 'unit-test-a';
  const UNIT_B_ID = 'unit-test-b';

  beforeEach(() => {
    // Inicializa banco de testes
    (db as any).data = {
      stakes: [
        { id: STAKE_ID, name: 'Estaca Teste', status: 'active', createdAt: '', updatedAt: '' },
      ],
      units: [
        { id: UNIT_A_ID, name: 'Ala Sol Nascente', active: true, stakeId: STAKE_ID },
        { id: UNIT_B_ID, name: 'Ala Alvorada', active: true, stakeId: STAKE_ID },
      ],
      users: [],
      groups: [],
      members: [],
      sessions: [],
      records: [],
      missionaryCoordinationMeetings: [],
      missionaryCoordinationStatuses: [],
      missionaryActions: [],
      unitCallings: [],
      unitProfiles: [
        {
          id: 'prof-a',
          unitId: UNIT_A_ID,
          leadership: [
            {
              id: 'group-mission',
              groupName: 'Obra Missionária',
              positions: [
                {
                  id: 'pos-loma',
                  title: 'Líder da Obra Missionária',
                  name: 'Irmão Carlos Silva',
                  phone: '31999998888',
                },
              ],
            },
          ],
          missionaryCoordination: {
            dayOfWeek: 'Domingo',
            time: '08:30',
            location: 'Sala 3 da Capela',
          },
        },
      ],
    } as any;
  });

  it('1. deve carregar corretamente amigos da igreja e membros recém-batizados ordenados por data', () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');

    // 1 amigo da igreja
    const friend: Member = {
      id: 'friend-1',
      unitId: UNIT_A_ID,
      fullName: 'Lucas Visitante',
      gender: 'M',
      isFriendOfChurch: true,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      friendInfo: {
        invitedByName: 'Família Pereira',
        beingTaughtByMissionaries: true,
      },
    };

    // 2 recém-batizados: um há 2 meses e outro há 8 meses
    const convertRecent: Member = {
      id: 'convert-recent',
      unitId: UNIT_A_ID,
      fullName: 'Mariana Batizada Recente',
      gender: 'F',
      baptismDate: `${y}-${m}-01`,
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    const convertOlder: Member = {
      id: 'convert-older',
      unitId: UNIT_A_ID,
      fullName: 'Bruno Batizado 8 Meses',
      gender: 'M',
      baptismDate: `${y - 1}-12-15`,
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    // 1 membro antigo (> 12 meses)
    const oldMember: Member = {
      id: 'old-member',
      unitId: UNIT_A_ID,
      fullName: 'Antônio Membro Veterano',
      gender: 'M',
      baptismDate: '2015-05-10',
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    (db as any).data.members = [friend, convertRecent, convertOlder, oldMember];

    const data = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);

    assert.strictEqual(data.unit.name, 'Ala Sol Nascente');
    assert.strictEqual(data.defaultTime, '08:30');
    assert.strictEqual(data.friends.length, 1);
    assert.strictEqual(data.friends[0].fullName, 'Lucas Visitante');

    assert.strictEqual(data.recentConverts.length, 2);
    // Ordenado do mais recente para o mais antigo
    assert.strictEqual(data.recentConverts[0].fullName, 'Mariana Batizada Recente');
    assert.strictEqual(data.recentConverts[1].fullName, 'Bruno Batizado 8 Meses');

    // Veterano não entra como recém-batizado
    assert.ok(!data.recentConverts.some(c => c.id === 'old-member'));

    // Participantes sugeridos devem incluir Líder da Obra Missionária do perfil
    assert.ok(data.suggestedParticipants.some(p => p.name === 'Irmão Carlos Silva'));
  });

  it('2. salvar como rascunho não deve marcar a semana como realizada', () => {
    const meeting = saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-05',
      time: '19:30',
      format: 'presencial',
      isDraft: true,
      participants: [{ name: 'Líder', present: true }],
      reviewedActions: [],
      discussions: [],
      newActions: [],
      generalTopics: {},
    });

    assert.strictEqual(meeting.isDraft, true);

    const statuses = db.getMissionaryCoordinationStatuses(STAKE_ID, 2026, 10);
    // Como foi rascunho, o status semanal não deve ter sido gravado como 'completed'
    assert.strictEqual(statuses.length, 0);
  });

  it('3. finalizar reunião deve salvar ações, atualizar semana como realizada e snapshot', () => {
    const meeting = saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-05', // 1ª semana do mês (dia 5 <= 7)
      time: '19:30',
      format: 'presencial',
      isDraft: false,
      participants: [{ name: 'Líder', present: true }],
      reviewedActions: [],
      discussions: [
        {
          personId: 'friend-1',
          personName: 'Lucas Visitante',
          category: 'amigo',
          answers: { presenca: 'Frequente na Sacramental' },
        },
      ],
      newActions: [
        {
          what: 'Entregar exemplar do Livro de Mórmon',
          who: 'Élderes',
          when: 'Até o próximo domingo',
          relatedPersonName: 'Lucas Visitante',
          status: 'planned',
        },
      ],
      generalTopics: {
        stakeSupportNeeded: 'sim',
        stakeSupportNeededDetail: 'Treinamento de integração para novos membros',
      },
    });

    assert.strictEqual(meeting.isDraft, false);
    assert.strictEqual(meeting.summarySnapshot?.totalDiscussed, 1);
    assert.strictEqual(meeting.summarySnapshot?.actionsPlanned, 1);

    // Semana 1 deve ter sido marcada como realizada
    const statusRecord = db.getMissionaryCoordinationStatus(STAKE_ID, UNIT_A_ID, 2026, 10);
    assert.ok(statusRecord);
    assert.strictEqual(statusRecord.week1, 'completed');

    // Ação deve ter sido persistida em missionaryActions
    const pending = getPendingMissionaryActions(STAKE_ID, UNIT_A_ID);
    assert.strictEqual(pending.length, 1);
    assert.strictEqual(pending[0].what, 'Entregar exemplar do Livro de Mórmon');
    assert.strictEqual(pending[0].who, 'Élderes');
  });

  it('4. ações pendentes da reunião 1 devem estar disponíveis para revisão na reunião 2', () => {
    // Reunião 1 cria uma ação
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-05',
      time: '19:30',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [
        {
          what: 'Visita com os missionários',
          who: 'Irmão Carlos Silva',
          when: 'Até domingo',
          status: 'planned',
        },
      ],
      generalTopics: {},
    });

    // Reunião 2 abre a mesma unidade
    const dataMeeting2 = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    assert.strictEqual(dataMeeting2.pendingActions.length, 1);
    assert.strictEqual(dataMeeting2.pendingActions[0].what, 'Visita com os missionários');

    const actionId = dataMeeting2.pendingActions[0].id;

    // Na Reunião 2, a ação é marcada como realizada com objetivo alcançado
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-12',
      time: '19:30',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [
        {
          actionId,
          status: 'completed',
          outcome: 'achieved',
          notes: 'Visita realizada com sucesso.',
        },
      ],
      discussions: [],
      newActions: [],
      generalTopics: {},
    });

    // Reunião 3 não deve mais ter ações pendentes
    const dataMeeting3 = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    assert.strictEqual(dataMeeting3.pendingActions.length, 0);

    // O registro da ação no banco deve constar como completed e outcome achieved
    const actionDb = db.getMissionaryAction(actionId);
    assert.strictEqual(actionDb?.status, 'completed');
    assert.strictEqual(actionDb?.outcome, 'achieved');
  });

  it('5. isolamento rígido entre unidades — ações de uma unidade não vazam para outra', () => {
    // Cria ação na Unidade A
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-05',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [{ what: 'Ação Ala Sol Nascente', who: 'Irmão A', when: 'Hoje', status: 'planned' }],
      generalTopics: {},
    });

    // Consulta ações na Unidade B
    const dataB = getGuidedMeetingData(STAKE_ID, UNIT_B_ID);
    assert.strictEqual(dataB.pendingActions.length, 0);
  });

  it('6. métricas de qualidade calculam ações planejadas, concluídas e necessidades de apoio', () => {
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-05',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [
        { what: 'Ação 1', who: 'Líder 1', when: 'Hoje', status: 'planned' },
        { what: 'Ação 2', who: 'Líder 2', when: 'Amanhã', status: 'completed', outcome: 'achieved' },
      ],
      generalTopics: {
        stakeSupportNeeded: 'sim',
        stakeSupportNeededDetail: 'Apoio com jovens',
      },
    });

    const metrics = getMissionaryQualityMetrics(STAKE_ID, 2026, 10);

    assert.strictEqual(metrics.totalPlannedActions, 2);
    assert.strictEqual(metrics.totalCompletedActions, 1);
    assert.strictEqual(metrics.totalPendingActions, 1);
    assert.strictEqual(metrics.achievedOutcomeCount, 1);
    assert.strictEqual(metrics.unitSupportNeeds.length, 1);
    assert.strictEqual(metrics.unitSupportNeeds[0].unitName, 'Ala Sol Nascente');
    assert.strictEqual(metrics.unitSupportNeeds[0].notes, 'Apoio com jovens');
  });
});
