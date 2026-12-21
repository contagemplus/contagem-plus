import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import {
  getWeekDateRanges,
  getWeekNumberForDate,
  getSundayForWeek,
  getMissionaryCoordinationMonthlyDashboard,
} from '../stake-mission-coordination';
import {
  getStakeCouncilMeetingOverview,
} from '../stake-council';
import { getStakeSumoHomeOverview } from '../stake-sumo-home';
import { OFFICIAL_STAKE_CALLING_TEMPLATES } from '../stake-leadership-callings';
import type { StakeCouncilMeeting, MissionaryCoordinationMeeting, Stake, Unit } from '../../types';

describe('Otimizações do Conselho da Estaca e Atas do Sumo Conselho', () => {
  const STAKE_ID = 'stake-test-opt';
  const UNIT_1_ID = 'unit-test-opt-1';
  const UNIT_2_ID = 'unit-test-opt-2';

  beforeEach(() => {
    db.resetDemoData();

    const stake: Stake = {
      id: STAKE_ID,
      name: 'Estaca Teste Otimizações',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveStake(stake);

    const unit1: Unit = {
      id: UNIT_1_ID,
      stakeId: STAKE_ID,
      name: 'Ala Central',
      active: true,
    };
    const unit2: Unit = {
      id: UNIT_2_ID,
      stakeId: STAKE_ID,
      name: 'Ala Jardim',
      active: true,
    };
    db.saveUnit(unit1);
    db.saveUnit(unit2);
  });

  describe('1. Coordenação Missionária — Períodos Mensais (4 ou 5)', () => {
    it('deve calcular dinamicamente os períodos internos do mês sem datas externas', () => {
      // Fevereiro de 2026 (28 dias) -> exatamente 4 períodos
      const feb2026 = getWeekDateRanges(2026, 2);
      assert.equal(feb2026.length, 4, 'Fevereiro 2026 deve ter 4 períodos');
      assert.equal(feb2026[0].startDay, 1);
      assert.equal(feb2026[0].endDay, 7);
      assert.equal(feb2026[3].startDay, 22);
      assert.equal(feb2026[3].endDay, 28);

      // Março de 2026 (31 dias) -> 5 períodos (dia 29 ao 31)
      const mar2026 = getWeekDateRanges(2026, 3);
      assert.equal(mar2026.length, 5, 'Março 2026 deve ter 5 períodos');
      assert.equal(mar2026[4].startDay, 29);
      assert.equal(mar2026[4].endDay, 31);

      // Agosto de 2026 (31 dias) -> 5 períodos (dia 29 ao 31) sem datas externas
      const aug2026 = getWeekDateRanges(2026, 8);
      assert.equal(aug2026.length, 5, 'Agosto 2026 deve ter 5 períodos');
      assert.equal(aug2026[0].startDay, 1);
      assert.equal(aug2026[0].endDay, 7);
      assert.equal(aug2026[4].startDay, 29);
      assert.equal(aug2026[4].endDay, 31);
    });

    it('deve identificar período correto para qualquer data dentro do mês', () => {
      // 15 de março de 2026 está no período 3 (15 a 21)
      const weekNum = getWeekNumberForDate('2026-03-15', 2026, 3);
      assert.equal(weekNum, 3);

      const sundayStr = getSundayForWeek(2026, 3, 3);
      assert.equal(sundayStr, '2026-03-15');
    });

    it('deve detectar conflito quando unidade marcada como não realizada já tem reunião lançada', () => {
      // Adiciona uma reunião realizada na semana 2 de março de 2026 para a Ala Central
      const existingMeeting: MissionaryCoordinationMeeting = {
        id: 'meeting-conf-1',
        stakeId: STAKE_ID,
        unitId: UNIT_1_ID,
        date: '2026-03-08',
        weekNumber: 2,
        month: 3,
        format: 'presencial',
        createdAt: '2026-03-08T10:00:00Z',
        updatedAt: '2026-03-08T10:00:00Z',
      };
      db.saveMissionaryCoordinationMeeting(existingMeeting);

      // Marca manualmente o status como 'not_completed' na semana 2
      db.saveMissionaryCoordinationStatus({
        id: `status-${UNIT_1_ID}-2026-03`,
        stakeId: STAKE_ID,
        unitId: UNIT_1_ID,
        year: 2026,
        month: 3,
        week1: 'not_informed',
        week2: 'not_completed', // Conflito proposital: marcada como não realizada mas existe reunião
        week3: 'not_informed',
        week4: 'not_informed',
        updatedAt: '2026-03-09T00:00:00Z',
      });

      const dashboard = getMissionaryCoordinationMonthlyDashboard(STAKE_ID, 2026, 3);
      assert.ok(dashboard.conflicts.length > 0, 'Deve registrar conflito');
      const conflict = dashboard.conflicts[0];
      assert.equal(conflict.unitId, UNIT_1_ID);
      assert.equal(conflict.weekNumber, 2);
      assert.equal(conflict.meetingId, 'meeting-conf-1');
      assert.ok(conflict.unitName.includes('Ala Central'));
    });

    it('deve fornecer primeira e última semana do mês para resumo compacto no card inicial', () => {
      const mar2026 = getMissionaryCoordinationMonthlyDashboard(STAKE_ID, 2026, 3);
      assert.ok(mar2026.weeks.length >= 4);
      const firstWeek = mar2026.weeks[0];
      const lastWeek = mar2026.weeks[mar2026.weeks.length - 1];

      assert.equal(firstWeek.weekNumber, 1);
      assert.ok(firstWeek.compactLabel.includes(' a '));
      assert.equal(lastWeek.weekNumber, mar2026.weeks.length);
      assert.ok(lastWeek.compactLabel.includes(' a '));
    });
  });

  describe('2. Reuniões do Sumo Conselho — Segregação e Próxima Reunião Efetiva', () => {
    it('deve segregar reuniões agendadas passadas em pastScheduledMeetings e não exibi-las como próxima reunião', () => {
      // 1 reunião agendada no passado (2020)
      const pastScheduled: StakeCouncilMeeting = {
        id: 'meeting-past-sched',
        stakeId: STAKE_ID,
        date: '2020-01-12',
        time: '06:30',
        meetingFormat: 'in_person',
        location: 'Sede da Estaca',
        status: 'scheduled',
        createdAt: '2020-01-01T00:00:00Z',
        updatedAt: '2020-01-01T00:00:00Z',
      };

      // 1 reunião agendada no futuro distante (2035)
      const futureScheduled: StakeCouncilMeeting = {
        id: 'meeting-future-sched',
        stakeId: STAKE_ID,
        date: '2035-05-20',
        time: '07:00',
        meetingFormat: 'in_person',
        location: 'Sede da Estaca',
        status: 'scheduled',
        firstPrayer: 'Irmão Pedro Souza',
        closingPrayer: 'Irmã Maria Lima',
        minuteTopics: [{ id: 't1', title: 'Reorganização das alas' }],
        callingsReleased: [
          { id: 'rel1', type: 'unit', personName: 'Irmão João', callingName: 'Conselheiro', targetUnitNames: ['Ala Central'] },
        ],
        callingsSustained: [
          { id: 'sus1', type: 'unit', personName: 'Irmão Marcos', callingName: 'Sumo Conselheiro', targetUnitNames: ['Ala Central'] },
        ],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      };

      db.saveStakeCouncilMeeting(pastScheduled);
      db.saveStakeCouncilMeeting(futureScheduled);

      const overview = getStakeCouncilMeetingOverview(STAKE_ID);
      assert.equal(overview.nextMeeting?.id, 'meeting-future-sched', 'Próxima reunião deve ser a do futuro');
      assert.equal(overview.upcomingMeetings.length, 1);
      assert.equal(overview.pastScheduledMeetings?.length, 1);
      assert.equal(overview.pastScheduledMeetings?.[0]?.id, 'meeting-past-sched');
    });

    it('Home do Sumo deve extrair orações, desobrigações, apoios e assuntos da próxima reunião sem placeholders nulos', () => {
      const futureMeeting: StakeCouncilMeeting = {
        id: 'meeting-future-card',
        stakeId: STAKE_ID,
        date: '2035-10-15',
        time: '06:30',
        meetingFormat: 'online',
        onlineUrl: 'https://meet.google.com/test-stake-meet',
        status: 'scheduled',
        firstPrayer: 'Irmão Carlos Eduardo',
        closingPrayer: 'Irmão Mateus Silva',
        minuteTopics: [
          { id: 't1', title: 'Treinamento de Liderança' },
          { id: 't2', title: 'Metas Missionárias 2036' },
        ],
        callingsReleased: [
          { id: 'r1', type: 'unit', personName: 'Irmã Ana', callingName: 'Secretária', targetUnitNames: [] },
        ],
        callingsSustained: [
          { id: 's1', type: 'unit', personName: 'Irmão Bruno', callingName: 'Presidente dos Rapazes', targetUnitNames: [] },
          { id: 's2', type: 'unit', personName: 'Irmã Clara', callingName: 'Presidente da Sociedade de Socorro', targetUnitNames: [] },
        ],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      };
      db.saveStakeCouncilMeeting(futureMeeting);

      const homeOverview = getStakeSumoHomeOverview(STAKE_ID);
      const nextMeeting = homeOverview.smartCards.nextMeeting;
      assert.ok(nextMeeting, 'Deve existir próxima reunião');
      assert.equal(nextMeeting.firstPrayer, 'Irmão Carlos Eduardo');
      assert.equal(nextMeeting.closingPrayer, 'Irmão Mateus Silva');
      assert.equal(nextMeeting.callingsReleased?.length, 1);
      assert.equal(nextMeeting.callingsSustained?.length, 2);
      assert.deepEqual(nextMeeting.agendaTopics, ['Treinamento de Liderança', 'Metas Missionárias 2036']);

      // Deduplicação dos cards de navegação: nenhum card pode ter ID repetido
      const cardIds = homeOverview.navigationCards.map((c) => c.id);
      const uniqueCardIds = new Set(cardIds);
      assert.equal(cardIds.length, uniqueCardIds.size, 'Cards de navegação não devem ter duplicatas');
    });
  });

  describe('3. Autocomplete de Chamados', () => {
    it('deve conter templates oficiais de liderança da estaca sem mutação no banco', () => {
      assert.ok(OFFICIAL_STAKE_CALLING_TEMPLATES.length >= 10);
      const topics = OFFICIAL_STAKE_CALLING_TEMPLATES.map((t) => t.topic);
      assert.ok(topics.includes('Patriarca'));
      assert.ok(topics.includes('Sociedade de Socorro'));
      assert.ok(topics.includes('Rapazes da Estaca'));
      assert.ok(topics.includes('Auditoria'));
    });
  });
});
