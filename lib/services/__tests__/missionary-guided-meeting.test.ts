import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { format, subMonths } from 'date-fns';
import { db } from '../../storage';
import {
  getGuidedMeetingData,
  saveGuidedMeeting,
  discardGuidedMeetingDraft,
  getMissionaryQualityMetrics,
  getPendingMissionaryActions,
  resolveConcreteDueDate,
  formatBrazilianDate,
  formatMissionaryQuestionLabel,
  formatMissionaryActionStatusLabel,
  buildGuidedMeetingWhatsAppSummary,
  resolvePersonEligibility,
  resolveSuggestedResponsible,
  resolveEffectiveCovenantProgress,
  sortEligiblePeopleByPriority,
  getWardResponsibleDirectory,
  computeConvertMilestoneStats,
  formatCovenantMilestoneSummary,
  buildPersonMissionaryHistory,
  parseMultiSelectAnswer,
  toggleMultiSelectAnswer,
  countPersonSelectedActions,
  getContextualActionSuggestions,
  getOneTimeMilestoneLock,
  ONE_TIME_MILESTONE_COMPLETED_VALUES,
  removePersonHistoryItems,
  resolvePersonLanguage,
  getMemberFullMissionaryHistory,
} from '../missionary-guided-service';
import {
  getUserMissionaryPermissions,
  canUserEditUnitMissionaryCoordination,
  getMissionaryCoordinationMonthlyDashboard,
  getMissionaryHomeSummary,
  listMissionaryCoordinationMeetings,
  resolveStakeIdForUnit,
  isMissionaryDraftVisibleToUser,
} from '../stake-mission-coordination';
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
      baptismDate: format(subMonths(now, 8), 'yyyy-MM-dd'),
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

  it('7. sugestões contextuais de O quê e Como devem retornar opções inteligentes baseadas na necessidade', () => {
    const { getContextualActionSuggestions, getContextualHowSuggestions } = require('../missionary-guided-service');

    // Amizades
    const friendSuggestions = getContextualActionSuggestions('amizades', 'Carlos');
    assert.ok(friendSuggestions.length >= 3);
    assert.ok(friendSuggestions.some((s: string) => s.includes('acolhimento')));

    // Ministração
    const ministerSuggestions = getContextualActionSuggestions('ministracao', 'Maria');
    assert.ok(ministerSuggestions.some((s: string) => s.includes('presidência responsável')));

    // Apoio Estaca
    const stakeSuggestions = getContextualActionSuggestions('apoioEstaca');
    assert.ok(stakeSuggestions.some((s: string) => s.includes('sumo conselheiro')));

    // Como para conversa com presidência
    const howPresidency = getContextualHowSuggestions('Consultar presidência sobre ministração');
    assert.ok(howPresidency.includes('Alinhamento no conselho'));

    // Como para acolhimento
    const howWelcome = getContextualHowSuggestions('Acolhimento no próximo domingo');
    assert.ok(howWelcome.some((s: string) => s.includes('acolhimento') || s.includes('Recepção')));
  });

  it('8. deduplicação de membros que retornam — uma pessoa com múltiplos registros não deve duplicar na lista', () => {
    const now = new Date();
    // Membro com perfil de retorno
    const returningMember: Member = {
      id: 'returning-1',
      unitId: UNIT_A_ID,
      fullName: 'Sebastião Fernandes',
      gender: 'M',
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    // Simulando membros onde pode ocorrer duplicação cadastral
    (db as any).data.members = [returningMember, { ...returningMember }];

    // 4 sessões concluídas para caracterizar ausência recente (sem presença)
    (db as any).data.sessions = [
      { id: 's0', unitId: UNIT_A_ID, sessionDate: '2026-09-06', status: 'completed', rosterSnapshot: ['returning-1'], visitorsCount: 0 },
      { id: 's1', unitId: UNIT_A_ID, sessionDate: '2026-08-30', status: 'completed', rosterSnapshot: ['returning-1'], visitorsCount: 0 },
      { id: 's2', unitId: UNIT_A_ID, sessionDate: '2026-08-23', status: 'completed', rosterSnapshot: ['returning-1'], visitorsCount: 0 },
      { id: 's3', unitId: UNIT_A_ID, sessionDate: '2026-08-16', status: 'completed', rosterSnapshot: ['returning-1'], visitorsCount: 0 },
    ];
    (db as any).data.records = [];

    const data = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    // Deve haver exatamente 1 ocorrência de Sebastião Fernandes (deduplicado)
    const instances = data.returningMembers.filter(m => m.id === 'returning-1');
    assert.strictEqual(instances.length, 1);
  });

  it('9. ações com status não realizada ou não verificada permanecem como pendências para a próxima reunião', () => {
    // Reunião 1 cria uma ação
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
        {
          what: 'Tentar contato telefônico',
          who: 'Líder da Missão',
          when: 'Em 1 semana',
          status: 'planned',
        },
      ],
      generalTopics: {},
    });

    const dataMeeting2 = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    const actionId = dataMeeting2.pendingActions[0].id;

    // Na Reunião 2, a ação é marcada como 'unverified' (Não foi possível verificar)
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-12',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [
        {
          actionId,
          status: 'unverified',
          outcome: 'unassessed',
          notes: 'Líder não conseguiu contatar ainda.',
        },
      ],
      discussions: [],
      newActions: [],
      generalTopics: {},
    });

    // Reunião 3 DEVE manter essa ação como pendência ativa!
    const dataMeeting3 = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    assert.strictEqual(dataMeeting3.pendingActions.length, 1);
    assert.strictEqual(dataMeeting3.pendingActions[0].id, actionId);
    assert.strictEqual(dataMeeting3.pendingActions[0].status, 'unverified');
  });

  it('10. salvamento idempotente de rascunhos preserva IDs e não duplica ações nem reuniões', () => {
    // 1º Salvamento de rascunho
    const draft1 = saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-19',
      format: 'presencial',
      isDraft: true,
      participants: [{ name: 'Líder Missão', present: true }],
      reviewedActions: [],
      discussions: [],
      newActions: [
        {
          what: 'Convidar para devocional',
          who: 'Líder da Missão',
          when: 'Em 1 semana',
          status: 'planned',
        },
      ],
      generalTopics: {},
    });

    const meetingId = draft1.id;
    assert.ok(meetingId);
    const initialActions = (db as any).data.missionaryActions.filter(
      (a: any) => a.meetingId === meetingId
    );
    assert.strictEqual(initialActions.length, 1);
    const actionId = initialActions[0].id;
    assert.ok(actionId);

    // 2º Salvamento do MESMO rascunho (com o meetingId e o actionId preservados)
    const draft2 = saveGuidedMeeting({
      id: meetingId,
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-19',
      format: 'presencial',
      isDraft: true,
      participants: [{ name: 'Líder Missão', present: true }],
      reviewedActions: [],
      discussions: [],
      newActions: [
        {
          id: actionId,
          what: 'Convidar para devocional — atualizado',
          who: 'Líder da Missão',
          when: 'Em 1 semana',
          status: 'planned',
        },
      ],
      generalTopics: {},
    });

    assert.strictEqual(draft2.id, meetingId);

    // Deve continuar existindo exatamente 1 reunião e 1 ação (sem duplicação!)
    const meetings = (db as any).data.missionaryCoordinationMeetings.filter(
      (m: any) => m.id === meetingId
    );
    assert.strictEqual(meetings.length, 1);

    const updatedActions = (db as any).data.missionaryActions.filter(
      (a: any) => a.meetingId === meetingId
    );
    assert.strictEqual(updatedActions.length, 1);
    assert.strictEqual(updatedActions[0].id, actionId);
    assert.strictEqual(updatedActions[0].what, 'Convidar para devocional — atualizado');
  });

  it('11. descarte de rascunho remove a reunião e suas ações temporárias sem afetar reuniões anteriores', () => {
    // Reunião 1 legítima concluída
    const completedMeeting = saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-05',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [
        { what: 'Ação legítima Reunião 1', who: 'Élderes', when: 'Hoje', status: 'planned' },
      ],
      generalTopics: {},
    });

    // Rascunho da Reunião 2
    const draftMeeting = saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-12',
      format: 'presencial',
      isDraft: true,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [
        { what: 'Ação temporária rascunho', who: 'Soc. Socorro', when: 'Amanhã', status: 'planned' },
      ],
      generalTopics: {},
    });

    assert.ok(draftMeeting.id);

    // Descartar o rascunho
    const success = discardGuidedMeetingDraft(STAKE_ID, draftMeeting.id);
    assert.strictEqual(success, true);

    // O rascunho deve ter sido removido
    const draftInDb = (db as any).data.missionaryCoordinationMeetings.find(
      (m: any) => m.id === draftMeeting.id
    );
    assert.strictEqual(draftInDb, undefined);

    // A ação temporária associada deve ter sido removida
    const draftActionInDb = (db as any).data.missionaryActions.find(
      (a: any) => a.what === 'Ação temporária rascunho'
    );
    assert.strictEqual(draftActionInDb, undefined);

    // A reunião concluída e sua ação DEVEM permanecer intactas
    const completedInDb = (db as any).data.missionaryCoordinationMeetings.find(
      (m: any) => m.id === completedMeeting.id
    );
    assert.ok(completedInDb);

    const legitimateActionInDb = (db as any).data.missionaryActions.find(
      (a: any) => a.what === 'Ação legítima Reunião 1'
    );
    assert.ok(legitimateActionInDb);
  });

  it('12. resolve data concreta no formato ISO a partir de prazos relativos e formata em padrão brasileiro', () => {
    const meetingDate = '2026-10-15'; // Uma quinta-feira

    // 'Hoje'
    assert.strictEqual(resolveConcreteDueDate('Hoje', meetingDate).dueDate, '2026-10-15');

    // 'Amanhã'
    assert.strictEqual(resolveConcreteDueDate('Amanhã', meetingDate).dueDate, '2026-10-16');

    // 'Até o próximo domingo' -> domingo mais próximo após quinta 15/10 é 18/10
    assert.strictEqual(resolveConcreteDueDate('Até o próximo domingo', meetingDate).dueDate, '2026-10-18');

    // 'Em 1 semana' -> 15 + 7 = 22
    assert.strictEqual(resolveConcreteDueDate('Em 1 semana', meetingDate).dueDate, '2026-10-22');

    // 'Em 15 dias' -> 15 + 15 = 30
    assert.strictEqual(resolveConcreteDueDate('Em 15 dias', meetingDate).dueDate, '2026-10-30');

    // Formato brasileiro
    assert.strictEqual(formatBrazilianDate('2026-10-15'), '15/10/2026');
  });

  it('13. cálculo preciso de métricas de qualidade ignora ações canceladas e separa indicadores', () => {
    // Salva reunião com ações de status diversos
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
        { what: 'Ação 1', who: 'A', when: 'Hoje', status: 'completed', outcome: 'achieved' },
        { what: 'Ação 2', who: 'B', when: 'Hoje', status: 'in_progress' },
        { what: 'Ação 3', who: 'C', when: 'Hoje', status: 'cancelled' }, // Cancelada
      ],
      generalTopics: {},
    });

    const metrics = getMissionaryQualityMetrics(STAKE_ID, 2026, 10);

    // Cancelada NÃO conta como concluída nem pendente
    assert.strictEqual(metrics.totalCompletedActions, 1);
    assert.strictEqual(metrics.totalPendingActions, 1);
    assert.strictEqual(metrics.achievedOutcomeCount, 1);
  });

  it('14. controle de acesso seguro sem usuário autenticado em modo de produção', () => {
    const origEnv = process.env.NODE_ENV;
    try {
      (process.env as any).NODE_ENV = 'production';
      const perms = getUserMissionaryPermissions(null, STAKE_ID);

      // Em produção sem usuário, nenhum acesso deve ser concedido
      assert.strictEqual(perms.canViewAll, false);
      assert.strictEqual(perms.canEditAll, false);
      assert.strictEqual(perms.editableUnitIds.length, 0);
      assert.strictEqual(canUserEditUnitMissionaryCoordination(null, STAKE_ID, UNIT_A_ID), false);
    } finally {
      (process.env as any).NODE_ENV = origEnv;
    }
  });

  it('15. Manual Geral 23.4 — Bispo e secretários não são sugeridos como participantes obrigatórios e presença inicia desmarcada', () => {
    // Configura liderança com Bispo, Secretário e Líder da Missão
    (db as any).data.unitProfiles = [
      {
        id: 'prof-handbook',
        unitId: UNIT_A_ID,
        leadership: [
          {
            id: 'grp-bispado',
            groupName: 'Bispado',
            positions: [
              { id: 'pos-bispo', title: 'Bispo', name: 'Bispo Oliveira' },
              { id: 'pos-sec', title: 'Secretário da Ala', name: 'Irmão Secretário' },
            ],
          },
          {
            id: 'grp-missao',
            groupName: 'Obra Missionária',
            positions: [
              { id: 'pos-loma', title: 'Líder da Obra Missionária da Ala', name: 'Irmão Carlos Silva' },
            ],
          },
        ],
      },
    ];

    const data = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);

    // Bispo e Secretário NÃO devem aparecer na lista automática
    assert.ok(!data.suggestedParticipants.some(p => (p.callingTitle || '').includes('Bispo')));
    assert.ok(!data.suggestedParticipants.some(p => (p.callingTitle || '').includes('Secretário')));

    // Líder da Obra Missionária deve aparecer
    assert.ok(data.suggestedParticipants.some(p => (p.callingTitle || '').includes('Líder da Obra Missionária')));

    // Presença NÃO deve iniciar marcada automaticamente
    data.suggestedParticipants.forEach(p => {
      assert.strictEqual(p.present, false);
    });
  });

  it('16. Informações principais dos membros (idade, organização, chamado, família) resolvidas fidedignamente sem campos fictícios nem "Não informado"', () => {
    // Adiciona família
    (db as any).data.families = [
      {
        id: 'fam-1',
        unitId: UNIT_A_ID,
        name: 'Albuquerque',
        leaderMemberId: 'mem-recent-1',
        members: [
          { memberId: 'mem-recent-1', role: 'pai' },
          { memberId: 'mem-other-1', role: 'mae' },
        ],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ];

    // Adiciona chamado
    (db as any).data.unitCallings = [
      {
        id: 'cal-1',
        unitId: UNIT_A_ID,
        memberId: 'mem-recent-1',
        memberName: 'Novo Converso Albuquerque',
        title: 'Secretário do Quórum',
        organization: 'Quórum de Élderes',
        status: 'active',
      },
    ];

    // Adiciona membros
    (db as any).data.members = [
      {
        id: 'mem-recent-1',
        unitId: UNIT_A_ID,
        name: 'Novo Converso Albuquerque',
        fullName: 'Novo Converso Albuquerque',
        gender: 'M',
        birthDate: '1995-05-20',
        baptismDate: '2026-08-15',
        status: 'recente_converso',
        attendanceRecords: { '2026-10-18': true },
      },
      {
        id: 'mem-other-1',
        unitId: UNIT_A_ID,
        name: 'Esposa Albuquerque',
        fullName: 'Esposa Albuquerque',
        gender: 'F',
        status: 'ativo',
      },
      {
        id: 'mem-friend-1',
        unitId: UNIT_A_ID,
        name: 'Amigo Visitante',
        fullName: 'Amigo Visitante',
        gender: 'M',
        isFriendOfChurch: true,
        friendInfo: { invitedByName: 'Família Silva' },
      },
    ];

    const data = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    const convert = data.recentConverts.find(c => c.id === 'mem-recent-1');
    assert.ok(convert, 'Novo converso deve estar na lista');

    // Valida idade calculada
    assert.ok(convert.ageText, 'Idade deve existir');
    assert.ok(convert.ageText.includes('anos'), 'Deve conter "anos"');

    // Valida organização e chamado
    assert.ok(convert.organization, 'Organização deve existir');
    assert.strictEqual(convert.callings?.[0], 'Secretário do Quórum');

    // Valida família
    assert.ok(convert.familyInfo, 'Família deve existir');
    assert.strictEqual(convert.familyInfo?.familyName, 'Albuquerque');
    assert.ok(convert.familyInfo?.membersSummary?.includes('Esposa'));

    // Valida amigo da igreja
    const friend = data.friends.find(f => f.id === 'mem-friend-1');
    assert.ok(friend, 'Amigo deve estar na lista');
    assert.strictEqual(friend.friendInfo?.invitedByName, 'Família Silva');
    // Amigo sem família e sem chamado NÃO deve ter "Não informado"
    assert.strictEqual(friend.callings, undefined);
    assert.strictEqual(friend.familyInfo, undefined);
    assert.notStrictEqual(friend.organization, 'Não informado');
  });

  it('17. desmarcar opção selecionada deve remover a resposta da discussão e não marcar como discutido se vazia', () => {
    // Simula a lógica de alternar seleção (toggle)
    const personId = 'p1';
    let discussions: Record<string, any> = {};

    const toggleDiscussion = (key: string, value: string) => {
      const current = discussions[personId] || {
        personId,
        personName: 'Pessoa Teste',
        category: 'novo_membro',
        answers: {},
      };

      const isAlreadySelected = current.answers?.[key] === value;
      const updatedAnswers = { ...current.answers };

      if (isAlreadySelected || !value) {
        delete updatedAnswers[key];
      } else {
        updatedAnswers[key] = value;
      }

      const remainingKeys = Object.keys(updatedAnswers).filter(k => Boolean(updatedAnswers[k]?.trim()));
      if (remainingKeys.length === 0 && !current.notes?.trim()) {
        delete discussions[personId];
      } else {
        discussions[personId] = {
          ...current,
          answers: updatedAnswers,
        };
      }
    };

    // 1. Marca 'Fazendo amizades na ala'
    toggleDiscussion('amizades', 'Fazendo amizades na ala');
    assert.ok(discussions[personId]);
    assert.strictEqual(discussions[personId].answers['amizades'], 'Fazendo amizades na ala');

    // 2. Clica novamente na mesma opção -> deve desmarcar
    toggleDiscussion('amizades', 'Fazendo amizades na ala');
    assert.strictEqual(discussions[personId], undefined, 'Discussão deve ser removida quando todas as opções forem desmarcadas');

    // 3. Marca duas opções, desmarca uma -> a outra deve permanecer
    toggleDiscussion('amizades', 'Bem integrado e assíduo');
    toggleDiscussion('ministradores', 'Ministradores ativos em contato');
    assert.strictEqual((discussions as any)[personId]?.answers['amizades'], 'Bem integrado e assíduo');
    assert.strictEqual((discussions as any)[personId]?.answers['ministradores'], 'Ministradores ativos em contato');

    toggleDiscussion('amizades', 'Bem integrado e assíduo');
    assert.strictEqual((discussions as any)[personId]?.answers['amizades'], undefined);
    assert.strictEqual((discussions as any)[personId]?.answers['ministradores'], 'Ministradores ativos em contato');
  });

  it('18. saveGuidedMeeting em dias 29-31 (5ª semana) grava weekNumber = 5 e marca week5 como completed no painel', () => {
    const meeting = saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-09-29',
      time: '19:30',
      format: 'presencial',
      isDraft: false,
      participants: [{ name: 'Irmão Carlos Silva', present: true }],
      reviewedActions: [],
      discussions: [],
      newActions: [],
      generalTopics: {},
    });

    assert.strictEqual(meeting.weekNumber, 5);

    const statusRecord = db.getMissionaryCoordinationStatus(STAKE_ID, UNIT_A_ID, 2026, 9);
    assert.ok(statusRecord);
    assert.strictEqual(statusRecord.week5, 'completed');

    const dashboard = getMissionaryCoordinationMonthlyDashboard(STAKE_ID, 2026, 9);
    const unitRow = dashboard.units.find(u => u.unitId === UNIT_A_ID);
    assert.strictEqual(unitRow?.week5, 'completed');
  });

  it('19. Progresso no Caminho do Convênio: calcula sacramental recente, Sacerdócio, 2º ano, família parcialmente membro e último acompanhamento', () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const pad2 = (n: number) => String(n).padStart(2, '0');

    // Calcula data com ~15 meses atrás para 2º ano no Caminho do Convênio
    const d15 = new Date(now.getFullYear(), now.getMonth() - 15, 10);
    const secondYearBaptism = `${d15.getFullYear()}-${pad2(d15.getMonth() + 1)}-${pad2(d15.getDate())}`;

    (db as any).data.members = [
      {
        id: 'conv-1',
        unitId: UNIT_A_ID,
        fullName: 'João Converso 1º Ano',
        gender: 'M',
        baptismDate: `${y}-${m}-05`,
        hasAaronicPriesthood: true,
        aaronicPriesthoodDate: `${y}-${m}-20`,
        isFriendOfChurch: false,
        participatesInAttendance: true,
      },
      {
        id: 'conv-2y',
        unitId: UNIT_A_ID,
        fullName: 'Marta Segundo Ano',
        gender: 'F',
        baptismDate: secondYearBaptism,
        isFriendOfChurch: false,
        participatesInAttendance: true,
      },
      {
        id: 'friend-fam',
        unitId: UNIT_A_ID,
        fullName: 'Pedro Amigo Família Mista',
        gender: 'M',
        isFriendOfChurch: true,
        participatesInAttendance: false,
        friendInfo: { beingTaughtByMissionaries: true },
      },
      {
        id: 'baptized-fam',
        unitId: UNIT_A_ID,
        fullName: 'Ana Membro Família Mista',
        gender: 'F',
        baptismDate: '2018-04-10',
        isFriendOfChurch: false,
        participatesInAttendance: true,
      },
    ];

    (db as any).data.families = [
      {
        id: 'fam-mista-1',
        unitId: UNIT_A_ID,
        name: 'Ferreira',
        leaderMemberId: 'baptized-fam',
        members: [
          { memberId: 'baptized-fam', role: 'mae' },
          { memberId: 'friend-fam', role: 'pai' },
        ],
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ];

    (db as any).data.sessions = [
      { id: 'sess-1', unitId: UNIT_A_ID, sessionDate: '2026-10-18', status: 'completed', rosterSnapshot: ['conv-1', 'baptized-fam'], visitorsCount: 0 },
      { id: 'sess-2', unitId: UNIT_A_ID, sessionDate: '2026-10-11', status: 'completed', rosterSnapshot: ['conv-1', 'baptized-fam'], visitorsCount: 0 },
    ];
    (db as any).data.records = [
      { sessionId: 'sess-1', memberId: 'conv-1', present: true },
      { sessionId: 'sess-2', memberId: 'conv-1', present: false },
    ];

    // Última reunião finalizada com discussão sobre João Converso
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-18',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [
        {
          personId: 'conv-1',
          personName: 'João Converso 1º Ano',
          category: 'novo_membro',
          answers: { amizades: 'Fazendo amizades na ala' },
          notes: 'Gostou muito da aula do quórum.',
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    const data = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);

    // 1º ano mantém apenas < 12 meses
    const conv1 = data.recentConverts.find(c => c.id === 'conv-1');
    assert.ok(conv1);
    assert.strictEqual(conv1.hasAaronicPriesthood, true);
    assert.strictEqual(conv1.recentSacramentWindow, 2);
    assert.strictEqual(conv1.recentSacramentCount, 1);
    assert.strictEqual(conv1.lastDiscussionSummary?.answers.amizades, 'Fazendo amizades na ala');
    assert.strictEqual(conv1.lastDiscussionSummary?.notes, 'Gostou muito da aula do quórum.');
    assert.ok(!data.recentConverts.some(c => c.id === 'conv-2y'));

    // 2º ano separado em secondYearConverts
    assert.strictEqual(data.secondYearConverts.length, 1);
    assert.strictEqual(data.secondYearConverts[0].id, 'conv-2y');

    // Família parcialmente membro detectada em ambos
    const friendFam = data.friends.find(f => f.id === 'friend-fam');
    assert.strictEqual(friendFam?.isPartMemberFamily, true);
    const baptizedFam = data.returningMembers.find(r => r.id === 'baptized-fam');
    assert.ok(baptizedFam);
    assert.strictEqual(baptizedFam.isPartMemberFamily, true);
  });

  it('20. helpers de formatação, WhatsApp sem dados privados e filtro de participantes conforme Manual Geral 23.4', () => {
    assert.strictEqual(formatMissionaryQuestionLabel('licoes_pos_batismo'), 'Lições pós-batismo');
    assert.strictEqual(formatMissionaryActionStatusLabel('in_progress'), 'Em andamento');
    assert.strictEqual(formatMissionaryActionStatusLabel('not_completed'), 'Não realizada');

    const waText = buildGuidedMeetingWhatsAppSummary({
      unitName: 'Ala Barreiro',
      date: '2026-10-18',
      time: '19:30',
      presentCount: 5,
      newActions: [
        {
          what: 'Acompanhar lição com Pedro',
          who: 'Irmão Silva',
          when: 'Até domingo',
          relatedPersonName: 'Pedro',
        },
      ],
      wardCouncilDetail: 'Escalar família anfitriã',
    });

    assert.ok(waText.includes('Ala Barreiro'));
    assert.ok(waText.includes('18/10/2026'));
    assert.ok(waText.includes('Acompanhar lição com Pedro'));
    assert.ok(waText.includes('Escalar família anfitriã'));

    // Verifica exclusão de professores e cargos musicais em suggestedParticipants
    (db as any).data.unitCallings = [
      {
        id: 'c-music',
        unitId: UNIT_A_ID,
        organization: 'Primária',
        title: 'Regente de Música da Primária',
        memberName: 'Irmã Regente',
      },
      {
        id: 'c-pres',
        unitId: UNIT_A_ID,
        organization: 'Sociedade de Socorro',
        title: '1ª Conselheira da Sociedade de Socorro',
        memberName: 'Irmã Conselheira',
      },
    ];

    const data = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    assert.ok(!data.suggestedParticipants.some(p => p.name === 'Irmã Regente'));
    assert.ok(data.suggestedParticipants.some(p => p.name === 'Irmã Conselheira'));
  });

  it('21. auditoria estática MD3/WCAG e regras nos componentes e páginas de Coordenação Missionária', () => {
    const repoRoot = path.resolve(__dirname, '../../..');
    const filesToCheck = [
      'app/(app)/estaca/sumo/coordenacao-missionaria/page.tsx',
      'app/(app)/estaca/sumo/coordenacao-missionaria/reuniao/page.tsx',
      'app/(app)/estaca/sumo/coordenacao-missionaria/reuniao/[id]/page.tsx',
      'app/(app)/estaca/sumo/coordenacao-missionaria/guia/page.tsx',
      'app/(app)/estaca/sumo/coordenacao-missionaria/guia/editar/page.tsx',
      'app/(app)/unidade/membros/missao/page.tsx',
      'app/(app)/unidade/membros/missao/reuniao/page.tsx',
      'app/(app)/unidade/membros/missao/reuniao/[id]/page.tsx',
      'components/members/MemberSubnav.tsx',
      'components/stake/missionary/missionary-planning-quality-card.tsx',
      'components/stake/missionary/missionary-guided-meeting-view.tsx',
      'components/stake/missionary/missionary-meeting-detail-view.tsx',
      ...fs
        .readdirSync(path.join(repoRoot, 'components/stake/missionary/guided-meeting'))
        .filter(f => f.endsWith('.tsx'))
        .map(f => path.join('components/stake/missionary/guided-meeting', f)),
    ];

    const md3StrictFiles = [
      'app/(app)/estaca/sumo/coordenacao-missionaria/page.tsx',
      'app/(app)/estaca/sumo/coordenacao-missionaria/reuniao/page.tsx',
      'app/(app)/estaca/sumo/coordenacao-missionaria/reuniao/[id]/page.tsx',
      'app/(app)/unidade/membros/missao/page.tsx',
      'app/(app)/unidade/membros/missao/reuniao/page.tsx',
      'app/(app)/unidade/membros/missao/reuniao/[id]/page.tsx',
      'components/members/MemberSubnav.tsx',
      'components/stake/missionary/missionary-planning-quality-card.tsx',
      'components/stake/missionary/missionary-guided-meeting-view.tsx',
      'components/stake/missionary/missionary-meeting-detail-view.tsx',
      ...fs
        .readdirSync(path.join(repoRoot, 'components/stake/missionary/guided-meeting'))
        .filter(f => f.endsWith('.tsx'))
        .map(f => path.join('components/stake/missionary/guided-meeting', f)),
    ];

    for (const relPath of filesToCheck) {
      const content = fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
      assert.ok(!/\bdark:/.test(content), `${relPath} não deve conter classes dark:*`);
      assert.ok(!content.includes('temple_hindu'), `${relPath} não deve usar ícone temple_hindu`);
      assert.ok(!/\b(?:window\.)?confirm\s*\(/.test(content), `${relPath} não deve usar confirm() nativo`);
      assert.ok(!/\bpastoral\b/i.test(content), `${relPath} não deve usar o termo pastoral`);
    }

    for (const relPath of md3StrictFiles) {
      const content = fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
      assert.ok(!/\b(?:bg|text)-(?:emerald|rose|amber)-/.test(content), `${relPath} não deve usar cores fixas emerald/rose/amber`);
      assert.ok(!/\btext-\[(?:9|10|11)px\]/.test(content), `${relPath} não deve usar fontes < 12px`);
      assert.ok(!/<Link[\s\S]{0,200}<PrimaryButton/.test(content), `${relPath} não deve aninhar PrimaryButton dentro de Link`);
    }

    const themeAdaptiveFiles = [
      'app/(app)/unidade/membros/missao/page.tsx',
      'app/(app)/unidade/membros/missao/reuniao/page.tsx',
      'app/(app)/unidade/membros/missao/reuniao/[id]/page.tsx',
      'components/stake/missionary/missionary-planning-quality-card.tsx',
      'components/stake/missionary/missionary-guided-meeting-view.tsx',
      'components/stake/missionary/missionary-meeting-detail-view.tsx',
      ...fs
        .readdirSync(path.join(repoRoot, 'components/stake/missionary/guided-meeting'))
        .filter(f => f.endsWith('.tsx'))
        .map(f => path.join('components/stake/missionary/guided-meeting', f)),
    ];

    for (const relPath of themeAdaptiveFiles) {
      const content = fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
      assert.ok(
        !/(?:bg|text|border|ring)-management|text-on-management/.test(content),
        `${relPath} não deve fixar tokens management (use tokens primary adaptativos ao tema)`
      );
      assert.ok(
        !/\b(?:bg-info-container|border-info-border|text-on-info-container)\b/.test(content),
        `${relPath} não deve fixar info-container/info-border azul da Estaca (use primary-container/primary)`
      );
      if (relPath.startsWith('components/stake/missionary/guided-meeting')) {
        assert.ok(
          !/max-h-\[(?:70|75)vh\][^\n"']*overflow-y-auto/.test(content),
          `${relPath} não deve criar barra de rolagem interna dupla dentro de modal/sheet`
        );
      }
    }

    const addFriendSrc = fs.readFileSync(
      path.join(repoRoot, 'components/stake/missionary/guided-meeting/add-friend-dialog.tsx'),
      'utf8'
    );
    assert.ok(!addFriendSrc.includes("value: 'adulto'"));
    assert.ok(!addFriendSrc.includes("value: 'jovem_adulto'"));
    assert.ok(addFriendSrc.includes("value: '18-30'"));

    const bottomSheetSrc = fs.readFileSync(
      path.join(repoRoot, 'components/design-system/sheets/AppBottomSheet.tsx'),
      'utf8'
    );
    assert.ok(
      !/history\.back\s*\(/.test(bottomSheetSrc),
      'AppBottomSheet não deve chamar history.back() ao fechar manualmente para não sair da página atual'
    );
    assert.ok(bottomSheetSrc.includes('hasActiveBottomSheet'));
    assert.ok(bottomSheetSrc.includes('popstate'));
    assert.ok(bottomSheetSrc.includes("'Escape'"));

    const guidedViewSrc = fs.readFileSync(
      path.join(repoRoot, 'components/stake/missionary/missionary-guided-meeting-view.tsx'),
      'utf8'
    );
    assert.ok(guidedViewSrc.includes('hasActiveBottomSheet()'));
  });

  it('22. elegibilidade doutrinária por idade e sexo (8-10, 11 no ano dos 12, 18+)', () => {
    const refDate = new Date(2026, 5, 15); // 15/06/2026

    // Criança de 9 anos (2017): não elegível a templo nem sacerdócio
    const child9 = resolvePersonEligibility(
      { gender: 'M', birthYear: 2017, birthMonth: 3, birthDay: 10 },
      refDate
    );
    assert.strictEqual(child9.ageGroup, 'child');
    assert.strictEqual(child9.eligibleForTempleBaptistry, false);
    assert.strictEqual(child9.eligibleForAaronicPriesthood, false);
    assert.strictEqual(child9.eligibleForMelchizedekPriesthood, false);

    // Rapaz nascido em dez/2014 (11 anos em jun/2026, completa 12 em 2026): elegível a batismo vicário e Aarônico, não Melquisedeque
    const boyTurning12 = resolvePersonEligibility(
      { gender: 'M', birthYear: 2014, birthMonth: 12, birthDay: 20 },
      refDate
    );
    assert.strictEqual(boyTurning12.ageGroup, 'youth');
    assert.strictEqual(boyTurning12.eligibleForTempleBaptistry, true);
    assert.strictEqual(boyTurning12.eligibleForAaronicPriesthood, true);
    assert.strictEqual(boyTurning12.eligibleForMelchizedekPriesthood, false);

    // Homem adulto 25 anos: elegível a templo, Aarônico e Melquisedeque
    const adultMan = resolvePersonEligibility(
      { gender: 'M', birthYear: 2001, birthMonth: 1, birthDay: 10 },
      refDate
    );
    assert.strictEqual(adultMan.ageGroup, 'adult');
    assert.strictEqual(adultMan.eligibleForTempleBaptistry, true);
    assert.strictEqual(adultMan.eligibleForAaronicPriesthood, true);
    assert.strictEqual(adultMan.eligibleForMelchizedekPriesthood, true);

    // Irmã adulta: elegível a templo, não a sacerdócio
    const adultWoman = resolvePersonEligibility(
      { gender: 'F', ageRange: '31-45' },
      refDate
    );
    assert.strictEqual(adultWoman.ageGroup, 'adult');
    assert.strictEqual(adultWoman.eligibleForTempleBaptistry, true);
    assert.strictEqual(adultWoman.eligibleForAaronicPriesthood, false);
    assert.strictEqual(adultWoman.eligibleForMelchizedekPriesthood, false);
  });

  it('23. marcos persistentes não são alterados em rascunho e persistem + sincronizam Sacerdócio Aarônico ao finalizar', () => {
    const now = new Date();
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const convertMember: Member = {
      id: 'conv-persist',
      unitId: UNIT_A_ID,
      fullName: 'Daniel Recém Batizado',
      gender: 'M',
      birthYear: 1995,
      baptismDate: tenDaysAgo,
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    (db as any).data.members = [convertMember];

    // 1. Salvar como RASCUNHO não altera Member nem hasAaronicPriesthood
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: now.toISOString().slice(0, 10),
      format: 'presencial',
      isDraft: true,
      participants: [],
      reviewedActions: [],
      discussions: [
        {
          personId: 'conv-persist',
          personName: 'Daniel Recém Batizado',
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            churchAccount: 'ativa',
            aaronicPriesthoodStatus: 'ordenado',
          },
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    const memberAfterDraft = db.getMemberForUnit('conv-persist', UNIT_A_ID);
    assert.strictEqual(memberAfterDraft?.covenantProgress, undefined);
    assert.strictEqual(memberAfterDraft?.hasAaronicPriesthood, undefined);

    // 2. Finalizar reunião persiste covenantProgress e sincroniza hasAaronicPriesthood
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: now.toISOString().slice(0, 10),
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [
        {
          personId: 'conv-persist',
          personName: 'Daniel Recém Batizado',
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            churchAccount: 'ativa',
            familySearchAccount: 'conectada',
            templeRecommendStatus: 'emitida',
            aaronicPriesthoodStatus: 'ordenado',
            ministeringStatus: 'em_contato',
            ministeringNames: 'Irmão Paulo e Irmão Lucas',
          },
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    const memberAfterFinalize = db.getMemberForUnit('conv-persist', UNIT_A_ID);
    assert.strictEqual(memberAfterFinalize?.hasAaronicPriesthood, true);
    assert.strictEqual(memberAfterFinalize?.covenantProgress?.churchAccount, 'ativa');
    assert.strictEqual(memberAfterFinalize?.covenantProgress?.ministeringNames, 'Irmão Paulo e Irmão Lucas');

    // Na próxima reunião, os marcos vêm preenchidos automaticamente (não zeram)
    const nextData = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    const reloadedConvert = nextData.recentConverts.find(c => c.id === 'conv-persist');
    assert.ok(reloadedConvert);
    assert.strictEqual(reloadedConvert.isFirst15Days, true);
    assert.strictEqual(reloadedConvert.covenantProgress?.churchAccount, 'ativa');
    assert.strictEqual(reloadedConvert.covenantProgress?.templeRecommendStatus, 'emitida');

    const stats = computeConvertMilestoneStats(reloadedConvert);
    assert.strictEqual(stats.completedCount, 5);

    const summary = formatCovenantMilestoneSummary(reloadedConvert.covenantProgress);
    assert.ok(summary.some(s => s.key === 'aaronicPriesthoodStatus' && s.isCompleted));
  });

  it('24. getMissionaryHomeSummary ignora rascunhos para não marcar unidade como realizada prematuramente', () => {
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-11-10',
      format: 'presencial',
      isDraft: true,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [],
      generalTopics: {},
    });

    const summary = getMissionaryHomeSummary(STAKE_ID, 2026, 11);
    const rowA = summary.rows.find(r => r.unitId === UNIT_A_ID);
    assert.ok(rowA);
    assert.strictEqual(rowA.status, 'not_informed');
  });

  it('25. desmarcar marco persistente já salvo limpa o cadastro e sincroniza Sacerdócio Aarônico', () => {
    const now = new Date();
    const recentDate = now.toISOString().slice(0, 10);

    const member: Member = {
      id: 'conv-clear',
      unitId: UNIT_A_ID,
      fullName: 'Marcos Teste Limpeza',
      gender: 'M',
      birthYear: 1998,
      baptismDate: recentDate,
      hasAaronicPriesthood: true,
      covenantProgress: {
        churchAccount: 'ativa',
        aaronicPriesthoodStatus: 'ordenado',
      },
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    (db as any).data.members = [member];

    // Preview na UI com marcador '' remove imediatamente
    const preview = resolveEffectiveCovenantProgress(member.covenantProgress, {
      churchAccount: '',
      aaronicPriesthoodStatus: '',
    });
    assert.strictEqual(preview.churchAccount, undefined);
    assert.strictEqual(preview.aaronicPriesthoodStatus, undefined);

    // Ao finalizar com patch de limpeza '', remove do Member e limpa hasAaronicPriesthood
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: recentDate,
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [
        {
          personId: 'conv-clear',
          personName: 'Marcos Teste Limpeza',
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            churchAccount: '',
            aaronicPriesthoodStatus: '',
          },
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    const updated = db.getMemberForUnit('conv-clear', UNIT_A_ID);
    assert.strictEqual(updated?.covenantProgress?.churchAccount, undefined);
    assert.strictEqual(updated?.covenantProgress?.aaronicPriesthoodStatus, undefined);
    assert.strictEqual(updated?.hasAaronicPriesthood, false);
  });

  it('26. separação por gênero e faixa etária + elegibilidade de Seminário (14–18) e Instituto (18–35)', () => {
    const refDate = new Date(2026, 5, 15);

    // Rapaz 15 anos (Seminário sim, Instituto não, Rapazes)
    const boy15 = resolvePersonEligibility({ gender: 'M', birthYear: 2011, birthMonth: 2, birthDay: 10 }, refDate);
    assert.strictEqual(boy15.eligibleForSeminary, true);
    assert.strictEqual(boy15.eligibleForInstitute, false);
    assert.strictEqual(
      resolveSuggestedResponsible({ gender: 'M', ageGroup: boy15.ageGroup }, 'fellowship'),
      'Liderança dos Rapazes / Quórum do Sacerdócio Aarônico'
    );

    // Moça 16 anos (Seminário sim, Moças)
    const girl16 = resolvePersonEligibility({ gender: 'F', birthYear: 2010, birthMonth: 4, birthDay: 5 }, refDate);
    assert.strictEqual(girl16.eligibleForSeminary, true);
    assert.strictEqual(
      resolveSuggestedResponsible({ gender: 'F', ageGroup: girl16.ageGroup }, 'ministering'),
      'Presidência das Moças'
    );

    // Mulher adulta 24 anos (Instituto sim, Seminário não, Investidura -> Sociedade de Socorro)
    const woman24 = resolvePersonEligibility({ gender: 'F', birthYear: 2002, birthMonth: 1, birthDay: 10 }, refDate);
    assert.strictEqual(woman24.eligibleForSeminary, false);
    assert.strictEqual(woman24.eligibleForInstitute, true);
    assert.strictEqual(
      resolveSuggestedResponsible({ gender: 'F', ageGroup: woman24.ageGroup }, 'endowment'),
      'Presidência da Sociedade de Socorro'
    );

    // Adulto 42 anos (nem Seminário nem Instituto)
    const adult42 = resolvePersonEligibility({ gender: 'M', birthYear: 1984, birthMonth: 3, birthDay: 20 }, refDate);
    assert.strictEqual(adult42.eligibleForSeminary, false);
    assert.strictEqual(adult42.eligibleForInstitute, false);
  });

  it('27. prioridade para ações Não realizadas, persistência de edição na Revisão e fila de Resultados a Verificar', () => {
    const now = new Date();
    const dStr = now.toISOString().slice(0, 10);

    const first = saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: dStr,
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [
        {
          what: 'Visitar Ana',
          who: 'Líder Antigo',
          when: 'Hoje',
          relatedPersonId: 'p-ana',
          relatedPersonName: 'Ana',
          relatedCategory: 'amigo',
          status: 'planned',
        },
        {
          what: 'Confirmar resultado de Pedro',
          who: 'Bispo',
          when: 'Hoje',
          relatedPersonId: 'p-pedro',
          relatedPersonName: 'Pedro',
          relatedCategory: 'amigo',
          status: 'completed',
          outcome: 'unassessed',
        },
      ],
      generalTopics: {},
    });

    const actAna = first.newActionItemIds![0];
    const actPedro = first.newActionItemIds![1];

    // getGuidedMeetingData deve trazer tanto a pendente quanto a completed/unassessed para revisão
    const loaded = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    assert.ok(loaded.pendingActions.some(a => a.id === actAna));
    assert.ok(loaded.pendingActions.some(a => a.id === actPedro));
    assert.strictEqual(loaded.lastMeetingSummary?.resultsToVerifyCount, 1);

    // Editar responsável e marcar como not_completed na revisão persiste sem duplicar
    const second = saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: dStr,
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [
        {
          actionId: actAna,
          status: 'not_completed',
          who: 'Irmã Clara Souza',
          whoId: 'mem-clara',
          when: 'Até o próximo domingo',
        },
      ],
      discussions: [],
      newActions: [],
      generalTopics: {},
    });

    const reloadedAction = db.getMissionaryAction(actAna);
    assert.strictEqual(reloadedAction?.who, 'Irmã Clara Souza');
    assert.strictEqual(reloadedAction?.whoId, 'mem-clara');
    assert.strictEqual(reloadedAction?.status, 'not_completed');
    assert.ok((second.summarySnapshot?.pendingActionsCount || 0) >= 1);

    // Pessoas com not_completed sobem para o topo em sortEligiblePeopleByPriority
    const sorted = sortEligiblePeopleByPriority(
      [
        { id: 'p-bruno', fullName: 'Bruno', category: 'amigo' as const },
        { id: 'p-ana', fullName: 'Ana', category: 'amigo' as const },
      ],
      {
        'p-ana': [reloadedAction!],
      }
    );
    assert.strictEqual(sorted[0].id, 'p-ana');
  });

  it('28. diretório pesquisável de responsáveis (chamados + membros) e filtro mensal em getMissionaryQualityMetrics', () => {
    (db as any).data.members = [
      {
        id: 'm-joao',
        unitId: UNIT_A_ID,
        fullName: 'João Mendes',
        gender: 'M',
        participatesInAttendance: true,
        isFriendOfChurch: false,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'f-amigo',
        unitId: UNIT_A_ID,
        fullName: 'Visitante Externo',
        gender: 'M',
        participatesInAttendance: false,
        isFriendOfChurch: true,
        createdAt: '',
        updatedAt: '',
      },
    ];
    (db as any).data.unitCallings = [
      {
        id: 'call-ss',
        unitId: UNIT_A_ID,
        organization: 'Sociedade de Socorro',
        title: 'Presidente da Sociedade de Socorro',
        memberName: 'Maria Oliveira',
      },
    ];

    const dir = getWardResponsibleDirectory(UNIT_A_ID);
    assert.ok(dir.callings.some(c => c.memberName === 'Maria Oliveira'));
    assert.ok(dir.members.some(m => m.id === 'm-joao'));
    assert.ok(!dir.members.some(m => m.id === 'f-amigo'));

    // Reunião em Outubro e outra em Novembro — métricas de Novembro não somam Outubro
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-10-05',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [{ what: 'Ação Outubro', who: 'A', when: 'Hoje', status: 'completed', outcome: 'achieved' }],
      generalTopics: {},
    });
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-11-08',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [{ what: 'Ação Novembro', who: 'B', when: 'Hoje', status: 'planned' }],
      generalTopics: {},
    });

    const novMetrics = getMissionaryQualityMetrics(STAKE_ID, 2026, 11);
    assert.strictEqual(novMetrics.totalPlannedActions, 1);
    assert.strictEqual(novMetrics.totalCompletedActions, 0);
    assert.strictEqual(novMetrics.totalPendingActions, 1);
  });

  it('29. getMissionaryQualityMetrics distingue avaliadas vs a avaliar, estoque vivo de pendências e ordenação por prioridade', () => {
    // Reunião na Ala A em Novembro com 1 alcançada, 1 a avaliar, 1 não realizada e 1 em aberto
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-11-08',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [
        { what: 'Meta A1', who: 'A', when: 'Hoje', status: 'completed', outcome: 'achieved' },
        { what: 'Meta A2', who: 'B', when: 'Hoje', status: 'completed', outcome: 'unassessed' },
        { what: 'Meta A3', who: 'C', when: 'Hoje', status: 'not_completed' },
        { what: 'Meta A4', who: 'D', when: 'Hoje', status: 'planned' },
      ],
      generalTopics: {},
    });

    // Rascunho na Ala B em Dezembro (não deve contar no estoque vivo nem como reunião finalizada)
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_B_ID,
      date: '2026-12-06',
      format: 'presencial',
      isDraft: true,
      participants: [],
      reviewedActions: [],
      discussions: [],
      newActions: [{ what: 'Rascunho B', who: 'E', when: 'Hoje', status: 'planned' }],
      generalTopics: {},
    });

    // Em Novembro: apenas Ala A reuniu (1 de 2 unidades)
    const nov = getMissionaryQualityMetrics(STAKE_ID, 2026, 11);
    assert.strictEqual(nov.activeUnitsCount, 1);
    assert.strictEqual(nov.totalUnitsCount, 2);
    assert.strictEqual(nov.totalMeetingsMonth, 1);
    assert.strictEqual(nov.totalCompletedActions, 2);
    assert.strictEqual(nov.evaluatedOutcomeCount, 1); // Exclui unassessed!
    assert.strictEqual(nov.unassessedOutcomeCount, 1);
    assert.strictEqual(nov.achievedOutcomeCount, 1);
    assert.strictEqual(nov.activePendingActionsTotal, 2);
    assert.strictEqual(nov.overdueNotCompletedCount, 1);
    // Ala B (sem reuniões em Nov) deve vir antes da Ala A em unitSummaries
    assert.strictEqual(nov.unitSummaries[0].unitId, UNIT_B_ID);

    // Em Dezembro (sem atas finalizadas): estoque vivo de Novembro continua visível (não zera falsamente!)
    const dec = getMissionaryQualityMetrics(STAKE_ID, 2026, 12);
    assert.strictEqual(dec.totalMeetingsMonth, 0);
    assert.strictEqual(dec.totalPlannedActions, 0);
    assert.strictEqual(dec.activePendingActionsTotal, 2);
    assert.strictEqual(dec.overdueNotCompletedCount, 1);
  });

  it('30. usuário da base Unidade lança reunião e sincroniza com a Estaca mantendo isolamento de unidade', () => {
    const unitUserA: User = {
      id: 'user-unidade-a',
      username: 'lider.missao.a',
      role: 'unidade',
      unitId: UNIT_A_ID,
      stakeId: STAKE_ID,
    };

    const stakeUser: User = {
      id: 'usr_estaca',
      username: 'estaca',
      role: 'estaca',
      stakeId: STAKE_ID,
    };

    assert.strictEqual(resolveStakeIdForUnit(UNIT_A_ID, unitUserA), STAKE_ID);

    // Qualidade na base Unidade deve restringir-se à Ala A (1 unidade)
    const unitQualityBefore = getMissionaryQualityMetrics(STAKE_ID, 2026, 12, unitUserA);
    assert.strictEqual(unitQualityBefore.totalUnitsCount, 1);
    assert.strictEqual(unitQualityBefore.unitSummaries.length, 1);
    assert.strictEqual(unitQualityBefore.unitSummaries[0].unitId, UNIT_A_ID);

    // Usuário da Ala A NÃO pode lançar reunião para a Ala B
    assert.throws(() => {
      saveGuidedMeeting(
        {
          stakeId: STAKE_ID,
          unitId: UNIT_B_ID,
          date: '2026-12-06',
          format: 'presencial',
          isDraft: false,
          participants: [],
          reviewedActions: [],
          discussions: [],
          newActions: [],
          generalTopics: {},
        },
        unitUserA
      );
    }, /permissão/i);

    // Usuário da Ala A finaliza reunião da própria unidade
    const saved = saveGuidedMeeting(
      {
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        date: '2026-12-06',
        format: 'presencial',
        isDraft: false,
        participants: [{ callingTitle: 'Líder de Missão da Ala', name: 'Carlos', present: true }],
        reviewedActions: [],
        discussions: [],
        newActions: [
          {
            what: 'Acompanhar visita ao amigo João',
            who: 'Irmão Carlos',
            when: 'Esta semana',
            status: 'planned',
          },
        ],
        generalTopics: {},
        notes: 'Lançado diretamente pela ala',
      },
      unitUserA
    );

    assert.strictEqual(saved.isDraft, false);
    assert.strictEqual(saved.createdByUserId, 'user-unidade-a');

    // Sincronização imediata na Estaca: controle mensal, histórico e qualidade
    const stakeDashboard = getMissionaryCoordinationMonthlyDashboard(STAKE_ID, 2026, 12, stakeUser);
    assert.strictEqual(stakeDashboard.totalCompleted, 1);
    const stakeMeetings = listMissionaryCoordinationMeetings(STAKE_ID, stakeUser);
    assert.ok(stakeMeetings.some(m => m.id === saved.id && !m.isDraft));
    const stakeQuality = getMissionaryQualityMetrics(STAKE_ID, 2026, 12, stakeUser);
    assert.strictEqual(stakeQuality.totalUnitsCount, 2);
    assert.strictEqual(stakeQuality.activeUnitsCount, 1);
    assert.strictEqual(stakeQuality.totalMeetingsMonth, 1);
    assert.strictEqual(stakeQuality.totalPlannedActions, 1);
  });

  it('31. rascunhos são privados por conta e rascunhos conflitantes da mesma data são removidos ao finalizar', () => {
    const accountA: User = {
      id: 'user-ala-1',
      username: 'lider.a1',
      role: 'unidade',
      unitId: UNIT_A_ID,
      stakeId: STAKE_ID,
    };

    const accountB: User = {
      id: 'user-ala-2',
      username: 'lider.a2',
      role: 'unidade',
      unitId: UNIT_A_ID,
      stakeId: STAKE_ID,
    };

    // Conta A inicia dois rascunhos: um em 2026-12-06 e outro em 2026-12-13
    const draftSameDate = saveGuidedMeeting(
      {
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        date: '2026-12-06',
        format: 'presencial',
        isDraft: true,
        participants: [{ callingTitle: 'Líder de Missão da Ala', name: 'Conta A', present: true }],
        reviewedActions: [],
        discussions: [],
        newActions: [{ what: 'Ação rascunho conflitante', who: 'A', when: 'Hoje', status: 'planned' }],
        generalTopics: {},
      },
      accountA
    );

    const draftOtherDate = saveGuidedMeeting(
      {
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        date: '2026-12-13',
        format: 'presencial',
        isDraft: true,
        participants: [{ callingTitle: 'Líder de Missão da Ala', name: 'Conta A', present: true }],
        reviewedActions: [],
        discussions: [],
        newActions: [{ what: 'Ação rascunho outra data', who: 'A', when: 'Hoje', status: 'planned' }],
        generalTopics: {},
      },
      accountA
    );

    // Privacidade: apenas Conta A enxerga os próprios rascunhos; Conta B não vê nem recebe ações temporárias
    assert.strictEqual(isMissionaryDraftVisibleToUser(draftSameDate, accountA), true);
    assert.strictEqual(isMissionaryDraftVisibleToUser(draftSameDate, accountB), false);

    const listForA = listMissionaryCoordinationMeetings(STAKE_ID, accountA);
    const listForB = listMissionaryCoordinationMeetings(STAKE_ID, accountB);
    assert.strictEqual(listForA.filter(m => m.isDraft).length, 2);
    assert.strictEqual(listForB.filter(m => m.isDraft).length, 0);

    const guidedForB = getGuidedMeetingData(STAKE_ID, UNIT_A_ID, undefined, accountB);
    assert.strictEqual(guidedForB.existingDraft, null);
    assert.strictEqual(
      guidedForB.pendingActions.some(a => a.what === 'Ação rascunho conflitante'),
      false
    );

    // Conta B não pode editar nem descartar rascunho de Conta A
    assert.throws(() => {
      discardGuidedMeetingDraft(STAKE_ID, draftSameDate.id, accountB);
    }, /Apenas a conta que iniciou/i);

    // Conta B inicia próprio rascunho na data 2026-12-06 e depois finaliza nessa mesma data
    const draftB = saveGuidedMeeting(
      {
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        date: '2026-12-06',
        format: 'online',
        isDraft: true,
        participants: [{ callingTitle: 'Bispo', name: 'Conta B', present: true }],
        reviewedActions: [],
        discussions: [],
        newActions: [],
        generalTopics: {},
      },
      accountB
    );
    assert.strictEqual(
      listMissionaryCoordinationMeetings(STAKE_ID, accountB).filter(m => m.isDraft).length,
      1
    );

    const finalizedB = saveGuidedMeeting(
      {
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        meetingId: draftB.id,
        date: '2026-12-06',
        format: 'online',
        isDraft: false,
        participants: [{ callingTitle: 'Bispo', name: 'Conta B', present: true }],
        reviewedActions: [],
        discussions: [],
        newActions: [{ what: 'Ação definitiva B', who: 'B', when: 'Hoje', status: 'planned' }],
        generalTopics: {},
      },
      accountB
    );
    assert.strictEqual(finalizedB.isDraft, false);

    // Rascunho conflitante de Conta A em 2026-12-06 + sua ação temporária devem ter sido apagados!
    const allMeetingsRaw = (db as any).data.missionaryCoordinationMeetings as Array<{ id: string }>;
    const allActionsRaw = (db as any).data.missionaryActions as Array<{ what: string; isDraft?: boolean }>;
    assert.strictEqual(allMeetingsRaw.some(m => m.id === draftSameDate.id), false);
    assert.strictEqual(allActionsRaw.some(a => a.what === 'Ação rascunho conflitante'), false);

    // Rascunho de Conta A em OUTRA data (2026-12-13) deve continuar preservado
    assert.strictEqual(allMeetingsRaw.some(m => m.id === draftOtherDate.id), true);

    // Dashboard e qualidade mostram apenas a reunião finalizada sem duplicações
    const dashboard = getMissionaryCoordinationMonthlyDashboard(STAKE_ID, 2026, 12, accountA);
    assert.strictEqual(dashboard.totalCompleted, 1);
  });

  it('32. buildPersonMissionaryHistory separa tópicos por estágio e oculta itens pós-batismo somente após 12 meses', () => {
    const sharedProgress = {
      postBaptismLessonsStatus: 'concluidas' as const,
      churchAccount: 'ativa' as const,
      familySearchAccount: 'conectada' as const,
      templeRecommendStatus: 'emitida' as const,
      ministeringStatus: 'em_contato' as const,
      ministeringNames: 'Irmão Lucas e Irmão Marcos',
      wardFriends: [
        { memberId: 'm-1', name: 'Vinícius Lopes' },
        { memberId: 'm-2', name: 'Pedro Henrique' },
      ],
      coordinationNotes: 'Prefere contato no fim da tarde',
      coordinationNotesUpdatedAt: '2026-11-20',
    };

    const previousMeetings = [
      {
        id: 'meet-hist-1',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        date: '2026-11-20',
        month: 11,
        weekNumber: 3,
        format: 'presencial' as const,
        participants: [],
        createdBy: 'lider',
        createdAt: '2026-11-20T19:00:00Z',
        updatedAt: '2026-11-20T20:00:00Z',
        generalTopics: {},
        discussions: [
          {
            personId: 'p-test',
            personName: 'Teste Histórico',
            category: 'retornando' as const,
            answers: {
              licoes_pos_batismo: 'Concluídas',
              acolhimento: 'Amizades ativas na ala',
            },
            notes: 'Anotação de reunião anterior',
          },
        ],
      },
    ];

    const finalizedActions = [
      {
        id: 'act-obs',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        topicKey: 'licoes',
        what: 'Acompanhar lições pós-batismo com os missionários',
        who: 'Missionários',
        when: '10/11/2026',
        relatedPersonId: 'p-test',
        status: 'completed' as const,
        outcome: 'achieved' as const,
        createdAt: '2026-11-05T10:00:00Z',
        updatedAt: '2026-11-10T10:00:00Z',
        completedAt: '2026-11-10T10:00:00Z',
      },
      {
        id: 'act-visit',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        topicKey: 'acolhimento',
        what: 'Visita de amizade no lar',
        who: 'Vinícius Lopes',
        how: 'Visita presencial no lar',
        when: '18/11/2026',
        relatedPersonId: 'p-test',
        status: 'completed' as const,
        outcome: 'achieved' as const,
        createdAt: '2026-11-12T10:00:00Z',
        updatedAt: '2026-11-18T10:00:00Z',
        completedAt: '2026-11-18T10:00:00Z',
      },
      {
        id: 'act-planned-ignored',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        topicKey: 'convites',
        what: 'Ação apenas planejada (não realizada ainda)',
        who: 'Pedro Henrique',
        when: 'Próximo domingo',
        relatedPersonId: 'p-test',
        status: 'planned' as const,
        createdAt: '2026-11-21T10:00:00Z',
        updatedAt: '2026-11-21T10:00:00Z',
      },
    ];

    // Caso A: Membro ainda com < 12 meses de batismo, mesmo em acompanhamento de retorno, preserva lições e conta da Igreja
    const recentLessActiveHist = buildPersonMissionaryHistory({
      personId: 'p-test',
      category: 'retornando',
      monthsSinceBaptism: 7,
      covenantProgress: sharedProgress,
      previousMeetings,
      allFinalizedActions: finalizedActions,
    });
    assert.strictEqual(recentLessActiveHist.stage, 'recem_converso');
    assert.strictEqual(recentLessActiveHist.archivedObsoleteCount, 0);
    assert.ok(recentLessActiveHist.topics.some(t => t.key === 'licoes'));
    assert.ok(recentLessActiveHist.topics.some(t => t.key === 'templo'));

    // Caso B: Após > 12 meses de batismo como menos ativo, oculta lições pós-batismo/conta inicial, mas preserva amizades, ministração, visitas e observações
    const longTermHist = buildPersonMissionaryHistory({
      personId: 'p-test',
      category: 'retornando',
      monthsSinceBaptism: 18,
      covenantProgress: sharedProgress,
      previousMeetings,
      allFinalizedActions: finalizedActions,
    });
    assert.strictEqual(longTermHist.stage, 'membro_retornando');
    assert.ok(longTermHist.archivedObsoleteCount > 0);
    assert.strictEqual(longTermHist.topics.some(t => t.key === 'licoes'), false);
    assert.strictEqual(longTermHist.topics.some(t => t.key === 'templo'), false);
    const allLabels = longTermHist.topics.flatMap(t => t.items.map(i => i.label));
    assert.ok(allLabels.some(l => l.includes('Amizade na Igreja: Vinícius Lopes, Pedro Henrique')));
    assert.ok(allLabels.some(l => l.includes('Ministração')));
    assert.ok(allLabels.some(l => l.includes('Recomendação para o Templo')));
    assert.ok(allLabels.some(l => l.includes('Visita de amizade no lar')));
    assert.ok(allLabels.some(l => l.includes('Prefere contato no fim da tarde')));
    // Ação apenas planejada não deve entrar no histórico de realizadas
    assert.strictEqual(allLabels.some(l => l.includes('Ação apenas planejada')), false);

    // Caso C: Amigo da Igreja agrupa por tópicos específicos de amigo
    const friendHist = buildPersonMissionaryHistory({
      personId: 'p-friend',
      category: 'amigo',
      covenantProgress: {
        wardFriends: [{ name: 'Vinícius Lopes' }],
      },
      previousMeetings: [
        {
          ...previousMeetings[0],
          id: 'meet-friend-1',
          discussions: [
            {
              personId: 'p-friend',
              personName: 'Amigo Teste',
              category: 'amigo',
              answers: { licoes_membro: 'Em andamento' },
            },
          ],
        },
      ],
      allFinalizedActions: [],
    });
    assert.strictEqual(friendHist.stage, 'amigo');
    assert.ok(friendHist.topics.some(t => t.key === 'amizades'));
    assert.ok(friendHist.topics.some(t => t.key === 'ensino'));
  });

  it('33. salva Amizade na Igreja (multi-membros) e Observação persistente entre reuniões guiadas', () => {
    const returningMember: Member = {
      id: 'mem-ret-persist',
      unitId: UNIT_A_ID,
      fullName: 'Carlos Alberto Retorno',
      gender: 'M',
      birthDate: '1988-05-10',
      baptismDate: '2021-03-10', // > 12 meses de batismo
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };
    const friendA: Member = {
      id: 'mem-friend-vinicius',
      unitId: UNIT_A_ID,
      fullName: 'Vinícius Lopes',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };
    const friendB: Member = {
      id: 'mem-friend-pedro',
      unitId: UNIT_A_ID,
      fullName: 'Pedro Henrique',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };
    (db as any).data.members = [returningMember, friendA, friendB];

    // Reunião 1: vincula amizades na ala e salva observação persistente
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-12-06',
      format: 'presencial',
      isDraft: false,
      participants: [{ callingTitle: 'Líder de Missão', name: 'Dirigente', present: true }],
      reviewedActions: [],
      discussions: [
        {
          personId: returningMember.id,
          personName: returningMember.fullName,
          category: 'retornando',
          answers: { acolhimento: 'Amizades ativas na ala' },
          covenantProgressPatch: {
            wardFriends: [
              { memberId: friendA.id, name: 'Vinícius Lopes' },
              { memberId: friendB.id, name: 'Pedro Henrique' },
            ],
            ministeringStatus: 'em_contato',
          },
          notes: 'Prefere visitas aos sábados pela manhã',
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    const savedMem = db.getMember(returningMember.id)!;
    assert.strictEqual(savedMem.covenantProgress?.wardFriends?.length, 2);
    assert.strictEqual(savedMem.covenantProgress?.coordinationNotes, 'Prefere visitas aos sábados pela manhã');
    assert.strictEqual(savedMem.covenantProgress?.coordinationNotesUpdatedAt, '2026-12-06');

    const formatted = formatCovenantMilestoneSummary(savedMem.covenantProgress);
    const friendSummary = formatted.find(f => f.key === 'wardFriends');
    assert.strictEqual(friendSummary?.label, 'Amizade na Igreja');
    assert.strictEqual(friendSummary?.valueLabel, 'Vinícius Lopes, Pedro Henrique');

    // Reunião 2: dados reaparecem na abertura e no histórico resumido do membro
    // Força retorno na lista de análise adicionando presença recente isolada no membro
    (db as any).data.sessions = [
      { id: 's1', unitId: UNIT_A_ID, sessionDate: '2026-11-08', status: 'completed', rosterSnapshot: [returningMember.id], visitorsCount: 0 },
      { id: 's2', unitId: UNIT_A_ID, sessionDate: '2026-11-15', status: 'completed', rosterSnapshot: [returningMember.id], visitorsCount: 0 },
      { id: 's3', unitId: UNIT_A_ID, sessionDate: '2026-11-22', status: 'completed', rosterSnapshot: [returningMember.id], visitorsCount: 0 },
      { id: 's4', unitId: UNIT_A_ID, sessionDate: '2026-11-29', status: 'completed', rosterSnapshot: [returningMember.id], visitorsCount: 0 },
    ];
    (db as any).data.records = [];

    const dataNext = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    const loadedRet = dataNext.returningMembers.find(m => m.id === returningMember.id)!;
    assert.ok(loadedRet);
    assert.strictEqual(loadedRet.covenantProgress?.coordinationNotes, 'Prefere visitas aos sábados pela manhã');
    assert.strictEqual(loadedRet.personHistory?.wardFriends.map(f => f.name).join(', '), 'Vinícius Lopes, Pedro Henrique');

    // Reunião 2 limpa explicitamente observação e amizades -> remove do cadastro
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-12-13',
      format: 'presencial',
      isDraft: false,
      participants: [{ callingTitle: 'Líder de Missão', name: 'Dirigente', present: true }],
      reviewedActions: [],
      discussions: [
        {
          personId: returningMember.id,
          personName: returningMember.fullName,
          category: 'retornando',
          answers: {},
          covenantProgressPatch: { wardFriends: null },
          notes: '',
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    const clearedMem = db.getMember(returningMember.id)!;
    assert.strictEqual(clearedMem.covenantProgress?.wardFriends, undefined);
    assert.strictEqual(clearedMem.covenantProgress?.coordinationNotes, undefined);
  });

  it('34. múltipla seleção segura, exclusões mútuas e contagem de seleções por pessoa', () => {
    const exclusiveGroups = [['Frequente na Sacramental', 'Participa ocasionalmente', 'Não tem comparecido']];

    let val = toggleMultiSelectAnswer('', 'Participa ocasionalmente', { exclusiveGroups });
    assert.strictEqual(val, 'Participa ocasionalmente');

    // Adiciona necessidade prática sem perder o status
    val = toggleMultiSelectAnswer(val, 'Precisa de carona / transporte', { exclusiveGroups });
    assert.deepStrictEqual(parseMultiSelectAnswer(val), [
      'Participa ocasionalmente',
      'Precisa de carona / transporte',
    ]);

    // Troca o status dentro do grupo exclusivo preservando carona
    val = toggleMultiSelectAnswer(val, 'Não tem comparecido', { exclusiveGroups });
    assert.deepStrictEqual(parseMultiSelectAnswer(val), [
      'Precisa de carona / transporte',
      'Não tem comparecido',
    ]);

    // Desmarca uma opção clicando novamente
    val = toggleMultiSelectAnswer(val, 'Não tem comparecido', { exclusiveGroups });
    assert.deepStrictEqual(parseMultiSelectAnswer(val), ['Precisa de carona / transporte']);

    // Opção exclusiva limpa outras seleções
    let convites = toggleMultiSelectAnswer('', 'Convidar para Reunião Sacramental', {
      exclusiveOptions: ['Sem convite no momento'],
    });
    convites = toggleMultiSelectAnswer(convites, 'Convidar para atividade social da ala', {
      exclusiveOptions: ['Sem convite no momento'],
    });
    assert.strictEqual(parseMultiSelectAnswer(convites).length, 2);
    convites = toggleMultiSelectAnswer(convites, 'Sem convite no momento', {
      exclusiveOptions: ['Sem convite no momento'],
    });
    assert.strictEqual(convites, 'Sem convite no momento');

    // Contagem de ações/opções marcadas no card minimizado
    const counts = countPersonSelectedActions(
      {
        personId: 'p1',
        personName: 'José Silva',
        category: 'amigo',
        answers: {
          presenca: 'Não tem comparecido · Precisa de carona / transporte',
          convites: 'Convidar para Reunião Sacramental',
        },
        covenantProgressPatch: {
          seminaryStatus: 'convidar',
          ministeringNames: 'Irmão João',
          coordinationNotes: 'Observação teste',
        },
      },
      2
    );
    assert.strictEqual(counts.selectedTopicsCount, 4);
    assert.strictEqual(counts.createdActionsCount, 2);
    assert.strictEqual(counts.totalCount, 6);
  });

  it('35. todos os tópicos possuem sugestões contextuais completas e Etapa 6 foi renumerada (sem pontos 1 e 2)', () => {
    const topicKeys = [
      'amizades',
      'integracao',
      'acolhimento',
      'ministracao',
      'licoes',
      'conta_igreja',
      'dizimo',
      'familysearch',
      'recomendacao_templo',
      'first_temple_trip',
      'investidura',
      'sacerdocio_aaronico',
      'sacerdocio_melquisedeque',
      'participacao',
      'convites',
      'nutricao_espiritual',
      'contato',
      'apoio_missionario',
      'servico',
      'seminario',
      'instituto',
      'batismo_preparacao',
      'duvidas_desafios',
      'visitas',
      'jovens',
      'conselho_ala',
      'estaca',
    ];

    for (const key of topicKeys) {
      const withName = getContextualActionSuggestions(key, 'José Silva', {
        gender: 'M',
        ageGroup: 'adult',
      });
      const withoutName = getContextualActionSuggestions(key);
      assert.ok(withName.length >= 4, `Esperava >= 4 sugestões com nome para ${key}, obteve ${withName.length}`);
      assert.ok(withoutName.length >= 4, `Esperava >= 4 sugestões sem nome para ${key}, obteve ${withoutName.length}`);
      for (const s of [...withName, ...withoutName]) {
        assert.ok(!s.includes('{nome}'), `Placeholder {nome} não substituído em ${key}: ${s}`);
        assert.ok(s.trim().length > 0, `Sugestão vazia em ${key}`);
        assert.ok(
          !/\((?:a|as|os)\)|família anfitriã|atividade social/i.test(s),
          `Termo inadequado encontrado em ${key}: ${s}`
        );
      }
    }

    const generalTopicsSrc = fs.readFileSync(
      path.join(process.cwd(), 'components/stake/missionary/guided-meeting/missionary-general-topics-section.tsx'),
      'utf8'
    );
    assert.ok(!generalTopicsSrc.includes('progressReportUpdated'), 'Ponto 1 (progressReportUpdated) deve ter sido removido');
    assert.ok(!generalTopicsSrc.includes('newReferrals'), 'Ponto 2 (newReferrals) deve ter sido removido');
    assert.ok(generalTopicsSrc.includes("id: 'visiting'"), 'Visitação e Convites deve permanecer');
    assert.ok(generalTopicsSrc.includes('number: 1'), 'Visitação e Convites deve iniciar em 1');
  });

  it('36. etapas realizadas uma única vez ficam bloqueadas com data nas reuniões futuras enquanto etapas contínuas permanecem editáveis', () => {
    const now = new Date();
    const recentIso = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 5))
      .toISOString()
      .slice(0, 10);

    const conv: Member = {
      id: 'conv-lock',
      unitId: UNIT_A_ID,
      fullName: 'Rafael Recém Batizado',
      gender: 'M',
      birthYear: 1995,
      baptismDate: recentIso,
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    const legacyConv: Member = {
      id: 'conv-legacy',
      unitId: UNIT_A_ID,
      fullName: 'Helena Legado',
      gender: 'F',
      birthYear: 1992,
      baptismDate: recentIso,
      covenantProgress: {
        churchAccount: 'ativa', // sem milestoneCompletedAt explícito
      },
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    const aaronicMember: Member = {
      id: 'conv-aaronic',
      unitId: UNIT_A_ID,
      fullName: 'Thiago Sacerdócio',
      gender: 'M',
      birthYear: 1999,
      baptismDate: recentIso,
      hasAaronicPriesthood: true,
      aaronicPriesthoodDate: '2026-10-18',
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    (db as any).data.members = [conv, legacyConv, aaronicMember];

    // 1. Rascunho NÃO deve travar nem persistir milestoneCompletedAt
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-11-01',
      format: 'presencial',
      isDraft: true,
      participants: [],
      reviewedActions: [],
      discussions: [
        {
          personId: 'conv-lock',
          personName: conv.fullName,
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            churchAccount: 'ativa',
          },
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    assert.strictEqual(
      getOneTimeMilestoneLock(db.getMember('conv-lock')?.covenantProgress, 'churchAccount').isLocked,
      false
    );

    // 2. Finalizar reunião 1 grava milestoneCompletedAt APENAS para os 8 marcos únicos concluídos
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-11-08',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [
        {
          personId: 'conv-lock',
          personName: conv.fullName,
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            postBaptismLessonsStatus: 'concluidas',
            churchAccount: 'ativa',
            tithingOrientationStatus: 'orientado',
            familySearchAccount: 'conectada',
            ordinanceCardStatus: 'pronto',
            firstTempleTripStatus: 'realizada',
            endowmentStatus: 'investidura_realizada',
            aaronicPriesthoodStatus: 'ordenado',
            melchizedekPriesthoodStatus: 'ordenado_elder',
            // Contínuos/renováveis:
            templeRecommendStatus: 'emitida',
            ministeringStatus: 'em_contato',
            callingProgressStatus: 'chamado_ativo',
            seminaryStatus: 'frequentando',
            instituteStatus: 'frequentando',
          },
        },
        {
          personId: 'conv-legacy',
          personName: legacyConv.fullName,
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            churchAccount: 'ativa',
          },
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    const saved = db.getMember('conv-lock')?.covenantProgress;
    assert.ok(saved);

    // Todos os 9 marcos únicos bloqueados com a data 2026-11-08
    const oneTimeKeys = Object.keys(ONE_TIME_MILESTONE_COMPLETED_VALUES) as Array<
      keyof typeof ONE_TIME_MILESTONE_COMPLETED_VALUES
    >;
    assert.strictEqual(oneTimeKeys.length, 9);
    for (const key of oneTimeKeys) {
      const lock = getOneTimeMilestoneLock(saved, key);
      assert.strictEqual(lock.isLocked, true, `Esperava ${key} bloqueado`);
      assert.strictEqual(lock.completedDate, '2026-11-08', `Data esperada para ${key}`);
    }

    // Todos os 5 marcos contínuos/renováveis permanecem desbloqueados
    const continuousKeys = [
      'templeRecommendStatus',
      'ministeringStatus',
      'callingProgressStatus',
      'seminaryStatus',
      'instituteStatus',
    ] as const;
    for (const key of continuousKeys) {
      const lock = getOneTimeMilestoneLock(saved, key);
      assert.strictEqual(lock.isLocked, false, `Marco contínuo ${key} não pode bloquear`);
      assert.strictEqual(
        (saved.milestoneCompletedAt as any)?.[key],
        undefined,
        `milestoneCompletedAt não deve registrar ${key}`
      );
    }

    // Estado intermediário (ex.: precisa_ajuda) não bloqueia
    assert.strictEqual(
      getOneTimeMilestoneLock({ churchAccount: 'precisa_ajuda' }, 'churchAccount').isLocked,
      false
    );

    // 3. Reunião 2 posterior NÃO sobrescreve a data original de conclusão
    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-12-06',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [
        {
          personId: 'conv-lock',
          personName: conv.fullName,
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            churchAccount: 'ativa',
          },
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    assert.strictEqual(
      getOneTimeMilestoneLock(db.getMember('conv-lock')?.covenantProgress, 'churchAccount').completedDate,
      '2026-11-08'
    );

    // 4. Backfill histórico para registro legado e hidratação com aaronicPriesthoodDate
    delete (db.getMember('conv-legacy')!.covenantProgress as any).milestoneCompletedAt;
    const loaded = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);

    const legacyLoaded = loaded.recentConverts.find(c => c.id === 'conv-legacy');
    const legacyLock = getOneTimeMilestoneLock(legacyLoaded?.covenantProgress, 'churchAccount');
    assert.strictEqual(legacyLock.isLocked, true);
    assert.strictEqual(legacyLock.completedDate, '2026-11-08');

    const aaronicLoaded = loaded.recentConverts.find(c => c.id === 'conv-aaronic');
    const aaronicLock = getOneTimeMilestoneLock(
      aaronicLoaded?.covenantProgress,
      'aaronicPriesthoodStatus'
    );
    assert.strictEqual(aaronicLock.isLocked, true);
    assert.strictEqual(aaronicLock.completedDate, '2026-10-18');
  });

  it('37. removePersonHistoryItems retira itens errôneos do histórico, desbloqueia marcos únicos e valida permissão', () => {
    const now = new Date();
    const recentIso = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 5))
      .toISOString()
      .slice(0, 10);

    const convert: Member = {
      id: 'conv-hist-fix',
      unitId: UNIT_A_ID,
      fullName: 'Lucas Correção',
      gender: 'M',
      birthYear: 1996,
      baptismDate: recentIso,
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    const wardFriend: Member = {
      id: 'friend-ref-1',
      unitId: UNIT_A_ID,
      fullName: 'Pedro Henrique',
      gender: 'M',
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    (db as any).data.members = [convert, wardFriend];

    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-11-15',
      format: 'presencial',
      isDraft: false,
      participants: [{ callingTitle: 'Líder de Missão', name: 'Dirigente', present: true }],
      reviewedActions: [],
      discussions: [
        {
          personId: convert.id,
          personName: convert.fullName,
          category: 'novo_membro',
          answers: {
            amizades: 'Bem integrado e assíduo',
          },
          notes: 'Observação marcada por engano',
          covenantProgressPatch: {
            churchAccount: 'ativa',
            aaronicPriesthoodStatus: 'ordenado',
            wardFriends: [{ memberId: wardFriend.id, name: wardFriend.fullName }],
          },
        },
      ],
      newActions: [
        {
          what: 'Visita inicial marcada por engano',
          who: 'Líder da Missão',
          when: 'Domingo',
          relatedPersonId: convert.id,
          relatedPersonName: convert.fullName,
          relatedCategory: 'novo_membro',
          status: 'completed',
          outcome: 'achieved',
          completedAt: '2026-11-15',
        },
      ],
      generalTopics: {},
    });

    const loadedBefore = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    const personBefore = loadedBefore.recentConverts.find(c => c.id === convert.id)!;
    assert.ok(personBefore.personHistory);
    assert.strictEqual(getOneTimeMilestoneLock(personBefore.covenantProgress, 'churchAccount').isLocked, true);
    assert.strictEqual(
      getOneTimeMilestoneLock(personBefore.covenantProgress, 'aaronicPriesthoodStatus').isLocked,
      true
    );

    const allItemsBefore = personBefore.personHistory.topics.flatMap(t => t.items);
    const itemChurchAcc = allItemsBefore.find(i => i.sourceRef?.milestoneField === 'churchAccount')!;
    const itemAaronic = allItemsBefore.find(
      i => i.sourceRef?.milestoneField === 'aaronicPriesthoodStatus'
    )!;
    const itemFriends = allItemsBefore.find(i => i.sourceRef?.isWardFriends)!;
    const itemNote = allItemsBefore.find(i => i.sourceRef?.isSavedNote)!;
    const itemAction = allItemsBefore.find(i => Boolean(i.sourceRef?.actionId))!;
    const itemDiscussion = allItemsBefore.find(i => i.sourceRef?.questionKey === 'amizades')!;

    assert.ok(itemChurchAcc && itemAaronic && itemFriends && itemNote && itemAction && itemDiscussion);

    // Usuário sem permissão na unidade A (ex.: líder de unidade B) não pode alterar
    const otherUnitUser: User = {
      id: 'u-b',
      username: 'liderb',
      role: 'unidade',
      stakeId: STAKE_ID,
      unitId: UNIT_B_ID,
    };
    assert.throws(() => {
      removePersonHistoryItems({
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        personId: convert.id,
        items: [itemChurchAcc],
        user: otherUnitUser,
      });
    }, /permissão/);

    // Usuário autorizado remove todos os itens errôneos
    const removeResult = removePersonHistoryItems({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      personId: convert.id,
      items: [itemChurchAcc, itemAaronic, itemFriends, itemNote, itemAction, itemDiscussion],
    });

    assert.strictEqual(removeResult.removedCount, 6);
    assert.ok(removeResult.removedMilestoneFields.includes('churchAccount'));
    assert.ok(removeResult.removedMilestoneFields.includes('aaronicPriesthoodStatus'));
    assert.strictEqual(removeResult.removedWardFriends, true);
    assert.strictEqual(removeResult.removedSavedNote, true);

    const loadedAfter = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    const personAfter = loadedAfter.recentConverts.find(c => c.id === convert.id)!;
    const dbMemberAfter = db.getMember(convert.id)!;

    assert.strictEqual(getOneTimeMilestoneLock(personAfter.covenantProgress, 'churchAccount').isLocked, false);
    assert.strictEqual(
      getOneTimeMilestoneLock(personAfter.covenantProgress, 'aaronicPriesthoodStatus').isLocked,
      false
    );
    assert.strictEqual(dbMemberAfter.hasAaronicPriesthood, false);
    assert.strictEqual(dbMemberAfter.covenantProgress?.wardFriends, undefined);
    assert.strictEqual(dbMemberAfter.covenantProgress?.coordinationNotes, undefined);
    assert.strictEqual(db.getMissionaryActions(STAKE_ID, UNIT_A_ID).length, 0);
    assert.strictEqual(personAfter.personHistory?.totalItemsCount, 0);
  });

  it('38. linguagem natural por gênero/idade, dízimo, designação oferecida e auditoria estática de termos', () => {
    const adultWoman = resolvePersonLanguage({ gender: 'F', ageGroup: 'adult' });
    assert.strictEqual(adultWoman.ministeringTitle, 'Duplas de Ministradoras e Ministradores');
    assert.strictEqual(adultWoman.organizationLabel, 'Sociedade de Socorro');
    assert.strictEqual(adultWoman.friendTitle, 'Amiga da Igreja');

    const adultMan = resolvePersonLanguage({ gender: 'M', ageGroup: 'adult' });
    assert.strictEqual(adultMan.ministeringTitle, 'Dupla de Ministradores');
    assert.strictEqual(adultMan.organizationLabel, 'Quórum de Élderes');
    assert.strictEqual(adultMan.friendTitle, 'Amigo da Igreja');

    const youthGirl = resolvePersonLanguage({ gender: 'F', ageGroup: 'youth' });
    assert.strictEqual(youthGirl.organizationLabel, 'Moças');
    assert.strictEqual(youthGirl.youthPeerPhrase, 'uma moça da ala');

    const youthBoy = resolvePersonLanguage({ gender: 'M', ageGroup: 'youth' });
    assert.strictEqual(youthBoy.organizationLabel, 'Rapazes');
    assert.strictEqual(youthBoy.youthPeerPhrase, 'um rapaz da ala');

    const child = resolvePersonLanguage({ gender: 'M', ageGroup: 'child' });
    assert.strictEqual(child.organizationLabel, 'Primária');

    // Sugestões adaptadas por gênero no bottom sheet
    const femaleMinSug = getContextualActionSuggestions('ministracao', 'Ana Silva', {
      gender: 'F',
      ageGroup: 'adult',
    });
    assert.ok(femaleMinSug.some(s => s.includes('Ministradoras e uma dupla de Ministradores')));

    const maleMinSug = getContextualActionSuggestions('ministracao', 'Carlos Silva', {
      gender: 'M',
      ageGroup: 'adult',
    });
    assert.ok(maleMinSug.some(s => s.includes('dupla de Ministradores para Carlos')));
    assert.ok(!maleMinSug.some(s => s.includes('Ministradoras')));

    // Persistência de Dízimo (1x) + Designação oferecida com detalhe + remoção limpa
    const now = new Date();
    const recentIso = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 5))
      .toISOString()
      .slice(0, 10);

    const convert: Member = {
      id: 'conv-terms',
      unitId: UNIT_A_ID,
      fullName: 'Beatriz Oliveira',
      gender: 'F',
      birthYear: 1994,
      baptismDate: recentIso,
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    (db as any).data.members = [convert];

    saveGuidedMeeting({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      date: '2026-12-06',
      format: 'presencial',
      isDraft: false,
      participants: [],
      reviewedActions: [],
      discussions: [
        {
          personId: convert.id,
          personName: convert.fullName,
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            tithingOrientationStatus: 'orientado',
            callingProgressStatus: 'atribuicao_pontual',
            callingAssignmentDetail: 'Oração de encerramento na Sacramental',
          },
        },
      ],
      newActions: [],
      generalTopics: {},
    });

    const loaded = getGuidedMeetingData(STAKE_ID, UNIT_A_ID);
    const beatriz = loaded.recentConverts.find(c => c.id === convert.id)!;
    assert.strictEqual(
      getOneTimeMilestoneLock(beatriz.covenantProgress, 'tithingOrientationStatus').isLocked,
      true
    );
    assert.strictEqual(
      getOneTimeMilestoneLock(beatriz.covenantProgress, 'tithingOrientationStatus').completedDate,
      '2026-12-06'
    );

    const histItems = beatriz.personHistory!.topics.flatMap(t => t.items);
    const callingItem = histItems.find(i => i.sourceRef?.milestoneField === 'callingProgressStatus')!;
    const tithingItem = histItems.find(i => i.sourceRef?.milestoneField === 'tithingOrientationStatus')!;
    assert.ok(callingItem.label.includes('Designação oferecida'));
    assert.ok(callingItem.detail?.includes('Oração de encerramento na Sacramental'));
    assert.ok(tithingItem);

    // Remover designação oferecida também limpa o detalhe; remover dízimo desbloqueia
    removePersonHistoryItems({
      stakeId: STAKE_ID,
      unitId: UNIT_A_ID,
      personId: convert.id,
      items: [callingItem, tithingItem],
    });
    const afterRemove = db.getMember(convert.id)!;
    assert.strictEqual(afterRemove.covenantProgress?.tithingOrientationStatus, undefined);
    assert.strictEqual(afterRemove.covenantProgress?.callingProgressStatus, undefined);
    assert.strictEqual(afterRemove.covenantProgress?.callingAssignmentDetail, undefined);

    // Auditoria estática dos componentes guided-meeting/*.tsx contra termos com (a)/(as)/(os) e rótulos antigos
    const guidedDir = path.join(process.cwd(), 'components/stake/missionary/guided-meeting');
    for (const fileName of fs.readdirSync(guidedDir)) {
      if (!fileName.endsWith('.tsx')) continue;
      const src = fs.readFileSync(path.join(guidedDir, fileName), 'utf8');
      assert.ok(
        !/(?:ministrador(?:es)?|professor|coordenador|convidado|adicionado|amigo|um)\((?:a|as|os)\)/i.test(
          src
        ),
        `${fileName} não deve conter termos com (a), (as) ou (os)`
      );
      assert.ok(
        !src.includes("'Convidar para atividade social da ala'") &&
          !src.includes('Dupla de Ministradores(as)') &&
          !src.includes('Atribuição pontual dada'),
        `${fileName} não deve exibir rótulos antigos na interface`
      );
    }
  });

  it('39. resumo de WhatsApp exibe apenas pontos marcados na reunião, frases curtas, designações sem prazo/local e alinha por categoria', () => {
    const text = buildGuidedMeetingWhatsAppSummary({
      unitName: 'Ala Barreiro',
      date: '2026-12-14',
      time: '19:30',
      presentCount: 6,
      eligiblePeople: [
        {
          id: 'friend-pedro',
          fullName: 'Pedro Cardoso da Silva',
          category: 'amigo',
          gender: 'M',
          ageText: '25 anos',
          recentSacramentCount: 0,
          recentSacramentWindow: 4,
          friendInfo: {
            beingTaughtByMissionaries: true,
            targetBaptismDate: '2026-12-19',
          },
        },
        {
          id: 'friend-untouched',
          fullName: 'Marcos Sem Abordagem',
          category: 'amigo',
          gender: 'M',
          ageText: '30 anos',
        },
        {
          id: 'conv-lucas',
          fullName: 'Lucas Rodrigues',
          category: 'novo_membro',
          gender: 'M',
          ageText: '27 anos',
          durationText: '1 mês de membro',
        },
        {
          id: 'conv-camila',
          fullName: 'Camila Souza',
          category: 'novo_membro',
          gender: 'F',
          ageText: '15 anos',
          durationText: '2 meses de membro',
        },
        {
          id: 'ret-ana',
          fullName: 'Ana Paula Costa',
          category: 'retornando',
          gender: 'F',
          ageText: '34 anos',
        },
      ],
      discussions: [
        {
          personId: 'friend-pedro',
          personName: 'Pedro Cardoso da Silva',
          category: 'amigo',
          answers: {
            amizades: 'Designar família para acompanhar',
            presenca: 'Precisa de carona / transporte',
            licoes_membro: 'Escalar membro para a próxima lição',
            convites: 'Sem convite no momento', // não acionável -> omitido
          },
          notes: 'Nota privada do Pedro que NÃO deve aparecer no WhatsApp',
        },
        {
          personId: 'conv-lucas',
          personName: 'Lucas Rodrigues',
          category: 'novo_membro',
          answers: {},
          covenantProgressPatch: {
            ministeringStatus: 'designada_sem_contato',
            ministeringNames: 'Amilton e Felipe',
            postBaptismLessonsStatus: 'concluidas',
            churchAccount: 'ativa',
            aaronicPriesthoodStatus: 'aguardando_entrevista',
          },
        },
        {
          personId: 'conv-camila',
          personName: 'Camila Souza',
          category: 'novo_membro',
          answers: {
            amizades: 'Precisa de apoio e acolhimento',
          },
          covenantProgressPatch: {
            churchAccount: 'ativa',
            templeRecommendStatus: 'entrevista_agendada',
            ordinanceCardStatus: 'pronto',
            callingProgressStatus: 'atribuicao_pontual',
            callingAssignmentDetail: 'Oração na Sacramental',
            seminaryStatus: 'nao_se_aplica', // omitido
          },
        },
        {
          personId: 'ret-ana',
          personName: 'Ana Paula Costa',
          category: 'retornando',
          answers: {
            convites: 'Apoiar estudo do Vem, e Segue-Me no lar',
          },
        },
      ],
      newActions: [
        {
          what: 'Oferecer carona no domingo para Pedro Cardoso da Silva',
          who: 'Amilton',
          when: 'Até o próximo domingo',
          topicKey: 'participacao',
          relatedPersonId: 'friend-pedro',
          relatedPersonName: 'Pedro Cardoso da Silva',
          relatedCategory: 'amigo',
        },
        {
          what: 'Acompanhar lição missionária com Pedro Cardoso da Silva',
          who: 'Wallace',
          when: 'Em 1 semana',
          topicKey: 'licoes',
          relatedPersonId: 'friend-pedro',
          relatedPersonName: 'Pedro Cardoso da Silva',
          relatedCategory: 'amigo',
        },
      ],
      generalTopics: {
        visitingOpportunities: 'nao',
        wardCouncilMatters: 'sim',
        wardCouncilMattersDetail: 'Solicitar ao Bispo para levar a necessidade do Pedro para o Conselho',
        stakeSupportNeeded: 'sim',
        stakeSupportNeededDetail: 'Solicitar que a presidência da estaca organize uma atividade de história da família.',
      },
      generalNotes: 'Analisar a possibilidade de providenciar mais missionários de ala.',
    });

    // Cabeçalho sem hora, local ou participantes
    assert.ok(text.includes('*COORDENAÇÃO MISSIONÁRIA — Ala Barreiro · 14/12/2026*'));
    assert.ok(!text.includes('19:30'));
    assert.ok(!text.includes('participante'));
    assert.ok(!text.includes('Até o próximo domingo'));
    assert.ok(!text.includes('Em 1 semana'));
    assert.ok(!text.includes('Nota privada do Pedro'));
    assert.ok(!text.includes('Marcos Sem Abordagem'));
    assert.ok(!text.includes('Sem convite no momento'));
    assert.ok(!text.includes('nao_se_aplica'));

    // Categorias e conteúdo conciso
    assert.ok(text.includes('*AMIGOS DA IGREJA*'));
    assert.ok(text.includes('*Pedro Cardoso da Silva* — 25 anos'));
    assert.ok(text.includes('• Sacramental: 0/4'));
    assert.ok(text.includes('• Sendo ensinado pelos missionários'));
    assert.ok(text.includes('• Meta batismal: 19/12/2026'));
    assert.ok(text.includes('• Amizades: Designar família para acompanhar'));
    assert.ok(text.includes('• Reuniões: Precisa de carona — Amilton'));
    assert.ok(text.includes('• Ensino: Membro na próxima lição — Wallace'));

    assert.ok(text.includes('*RECÉM-CONVERSOS*'));
    assert.ok(text.includes('*Lucas Rodrigues* — 1 mês de membro · 27 anos'));
    assert.ok(text.includes('• Ministradores: Dupla designada — Amilton e Felipe'));
    assert.ok(text.includes('• Ensino: 4 lições pós-batismo concluídas'));
    assert.ok(text.includes('• THF: Conta da Igreja ativa'));
    assert.ok(text.includes('• Sacerdócio Aarônico: Aguardando entrevista'));

    assert.ok(text.includes('*Camila Souza* — 2 meses de membro · 15 anos'));
    assert.ok(
      text.includes('• THF: Conta da Igreja ativa, Recomendação com entrevista agendada, Cartão emitido')
    );
    assert.ok(text.includes('• Chamado: Designação oferecida (Oração na Sacramental)'));

    assert.ok(text.includes('*MEMBROS RETORNANDO*'));
    assert.ok(text.includes('*Ana Paula Costa* — 34 anos'));
    assert.ok(text.includes('• Convites: Vem, e Segue-Me no lar'));

    assert.ok(text.includes('*ALINHAMENTOS*'));
    assert.ok(
      text.includes('*Conselho da Ala* — Solicitar ao Bispo para levar a necessidade do Pedro para o Conselho')
    );
    assert.ok(text.includes('*Apoio da Estaca* — Solicitar que a presidência da estaca'));
    assert.ok(!text.includes('*Visitação e Convites*'));

    assert.ok(text.includes('*ANOTAÇÕES GERAIS*'));
    assert.ok(text.includes('Analisar a possibilidade de providenciar mais missionários de ala.'));
  });

  it('40. getMemberFullMissionaryHistory preserva toda a jornada desde Amigo da Igreja sem espaços ou tópicos vazios', () => {
    const now = new Date();
    const past14Months = new Date(now.getFullYear(), now.getMonth() - 14, 10)
      .toISOString()
      .slice(0, 10);

    const fullMember: Member = {
      id: 'mem-full-journey',
      unitId: UNIT_A_ID,
      fullName: 'Marcos Pereira',
      gender: 'M',
      birthYear: 1990,
      baptismDate: past14Months,
      isFriendOfChurch: false,
      participatesInAttendance: true,
      friendInfo: {
        invitedByName: 'Irmão Carlos',
        howMet: 'Indicação de membro',
        targetBaptismDate: past14Months,
      },
      covenantProgress: {
        postBaptismLessonsStatus: 'concluidas',
        churchAccount: 'ativa',
        tithingOrientationStatus: 'orientado',
        familySearchAccount: 'conectada',
        ordinanceCardStatus: 'pronto',
        firstTempleTripStatus: 'realizada',
        templeRecommendStatus: 'emitida',
        callingProgressStatus: 'atribuicao_pontual',
        callingAssignmentDetail: 'Discurso na reunião sacramental',
        seminaryStatus: 'nao_se_aplica',
        wardFriends: [{ memberId: 'mem-friend-ref', name: 'Vinícius Lopes' }],
        coordinationNotes: 'Aprecia visitas no sábado pela manhã',
        coordinationNotesUpdatedAt: '2026-10-20',
      },
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    const emptyMember: Member = {
      id: 'mem-no-history',
      unitId: UNIT_A_ID,
      fullName: 'Sandra Sem Registros',
      gender: 'F',
      birthYear: 1988,
      isFriendOfChurch: false,
      participatesInAttendance: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    (db as any).data.members = [fullMember, emptyMember];
    (db as any).data.missionaryCoordinationMeetings = [
      {
        id: 'meet-friend-phase',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        unitName: 'Ala Sol Nascente',
        date: '2025-05-10',
        format: 'presencial',
        isDraft: false,
        participants: [],
        reviewedActions: [],
        discussions: [
          {
            personId: fullMember.id,
            personName: fullMember.fullName,
            category: 'amigo',
            answers: {
              ensino: 'Sendo ensinado com apoio de membro',
              batismo_preparacao: 'Entrevista batismal agendada',
              convites: 'Sem convite no momento',
            },
            notes: 'Visitou a capela pela primeira vez com os missionários',
          },
        ],
        createdAt: '2025-05-10T10:00:00Z',
        updatedAt: '2025-05-10T10:00:00Z',
      },
      {
        id: 'meet-convert-phase',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        unitName: 'Ala Sol Nascente',
        date: '2025-09-14',
        format: 'presencial',
        isDraft: false,
        participants: [],
        reviewedActions: [],
        discussions: [
          {
            personId: fullMember.id,
            personName: fullMember.fullName,
            category: 'novo_membro',
            answers: {
              licoes_pos_batismo: 'Concluiu as 4 lições com dupla da ala',
            },
            covenantProgressPatch: {
              postBaptismLessonsStatus: 'concluidas',
              churchAccount: 'ativa',
              tithingOrientationStatus: 'orientado',
              familySearchAccount: 'conectada',
              ordinanceCardStatus: 'pronto',
              firstTempleTripStatus: 'realizada',
            },
          },
        ],
        createdAt: '2025-09-14T10:00:00Z',
        updatedAt: '2025-09-14T10:00:00Z',
      },
      {
        id: 'meet-draft-ignored',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        unitName: 'Ala Sol Nascente',
        date: '2026-12-01',
        format: 'presencial',
        isDraft: true,
        participants: [],
        reviewedActions: [],
        discussions: [
          {
            personId: fullMember.id,
            personName: fullMember.fullName,
            category: 'retornando',
            answers: {
              participacao: 'Item apenas de rascunho que não deve aparecer',
            },
            notes: 'Nota de rascunho que não deve aparecer',
          },
        ],
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ];

    (db as any).data.missionaryActions = [
      {
        id: 'act-lessons-done',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        meetingId: 'meet-convert-phase',
        what: 'Concluir lições pós-batismo com o novo membro',
        who: 'Irmão Mateus',
        when: 'Setembro/2025',
        topicKey: 'licoes_pos_batismo',
        relatedPersonId: fullMember.id,
        relatedPersonName: fullMember.fullName,
        status: 'completed',
        outcome: 'achieved',
        completedAt: '2025-09-20T12:00:00Z',
        createdAt: '2025-09-14T10:00:00Z',
        updatedAt: '2025-09-20T12:00:00Z',
      },
      {
        id: 'act-friend-done',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        meetingId: 'meet-convert-phase',
        what: 'Apresentar famílias amigas da ala',
        who: 'Irmão João',
        when: 'Setembro/2025',
        topicKey: 'amizades',
        relatedPersonId: fullMember.id,
        relatedPersonName: fullMember.fullName,
        status: 'completed',
        completedAt: '2025-09-21T12:00:00Z',
        createdAt: '2025-09-14T10:00:00Z',
        updatedAt: '2025-09-21T12:00:00Z',
      },
      {
        id: 'act-draft-ignored',
        stakeId: STAKE_ID,
        unitId: UNIT_A_ID,
        meetingId: 'meet-draft-ignored',
        what: 'Ação de rascunho não finalizada',
        who: 'Outro líder',
        when: 'Dezembro/2026',
        topicKey: 'amizades',
        relatedPersonId: fullMember.id,
        relatedPersonName: fullMember.fullName,
        status: 'completed',
        completedAt: '2026-12-01T10:00:00Z',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ];

    const fullHistory = getMemberFullMissionaryHistory(fullMember, UNIT_A_ID);

    assert.strictEqual(fullHistory.archivedObsoleteCount, 0);
    assert.ok(fullHistory.totalItemsCount > 0);
    assert.ok(fullHistory.topics.every(t => t.items.length > 0));

    const topicKeysFound = fullHistory.topics.map(t => t.key);
    assert.ok(topicKeysFound.includes('ensino'), 'Deve incluir histórico da fase Amigo da Igreja');
    assert.ok(topicKeysFound.includes('amizades'), 'Deve incluir amizades na ala');
    assert.ok(topicKeysFound.includes('licoes'), 'Deve incluir lições pós-batismo mesmo > 12 meses');
    assert.ok(topicKeysFound.includes('templo'), 'Deve incluir conta, dízimo, FamilySearch e templo');
    assert.ok(topicKeysFound.includes('convenio_servico'), 'Deve incluir serviço/chamado');
    assert.ok(topicKeysFound.includes('observacoes'), 'Deve incluir observações');
    assert.ok(!topicKeysFound.includes('ministracao'), 'Não deve incluir tópicos sem registros');

    const ensinoText = fullHistory.topics
      .find(t => t.key === 'ensino')!
      .items.map(i => i.label)
      .join(' | ');
    assert.ok(ensinoText.includes('Convidado por: Irmão Carlos'));
    assert.ok(ensinoText.includes('Como conheceu a Igreja: Indicação de membro'));
    assert.ok(ensinoText.includes('Meta batismal:'));
    assert.ok(ensinoText.includes('Sendo ensinado com apoio de membro'));

    const temploItems = fullHistory.topics.find(t => t.key === 'templo')!.items;
    const churchAccItem = temploItems.find(i => i.label.includes('Conta da Igreja'));
    assert.strictEqual(churchAccItem?.date, '2025-09-14');

    const allLabelsAndDetails = fullHistory.topics
      .flatMap(t => t.items)
      .map(i => `${i.label} ${i.detail || ''}`)
      .join(' | ');
    assert.ok(allLabelsAndDetails.includes('Discurso na reunião sacramental'));
    assert.ok(allLabelsAndDetails.includes('Vinícius Lopes'));
    assert.ok(allLabelsAndDetails.includes('Aprecia visitas no sábado pela manhã'));
    assert.ok(allLabelsAndDetails.includes('Visitou a capela pela primeira vez com os missionários'));
    assert.ok(!allLabelsAndDetails.includes('Sem convite no momento'));
    assert.ok(!allLabelsAndDetails.includes('Não se aplica'));
    assert.ok(!allLabelsAndDetails.includes('Item apenas de rascunho'));
    assert.ok(!allLabelsAndDetails.includes('Nota de rascunho'));
    assert.ok(!allLabelsAndDetails.includes('Ação de rascunho'));

    const emptyHistory = getMemberFullMissionaryHistory(emptyMember, UNIT_A_ID);
    assert.strictEqual(emptyHistory.totalItemsCount, 0);
    assert.strictEqual(emptyHistory.topics.length, 0);
  });
});



