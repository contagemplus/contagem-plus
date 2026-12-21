import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  getStakeHomeSummary,
  getStakeHomeOperationalInsights,
  getStakeLeadershipBirthdays,
  getStakeUnitAttendanceOverview,
  getStakeUnitProfileOverview,
  resolveTargetSunday,
  formatSundayDateDisplay,
  evaluateUnitSessionLaunchStatus,
  calculateStakeTotalParticipationForDate,
  calculateStakeParticipationBreakdownForDate,
  evaluateStakeSundayCompletionNotification,
  getStakeSundayNotificationStorageKey,
} from '../stake-home';
import type { AttendanceRecord, AttendanceSession, Member, Unit, UnitGroup } from '../../types';

describe('Início da Estaca - Serviços e Indicadores Agregados', () => {
  beforeEach(() => {
    // Restaura o banco de dados demo para isolamento entre testes
    (db as any).data = undefined;
    (db as any).memoryData = null;
  });

  it('1. página sem dados: retorna estrutura segura quando estaca não possui unidades ou sessões', () => {
    const emptyStakeId = 'stake_nova_sem_dados';
    
    // Mock store sem unidades cadastradas
    const mockStore = {
      getStake: (id: string) => (id === emptyStakeId ? { id, name: 'Estaca Teste Vazia', status: 'active' as const, createdAt: '', updatedAt: '' } : undefined),
      getUnitsByStake: () => [],
      getAllSessionsForUnit: () => [],
      getConsolidatedAttendanceForDate: () => ({
        date: '2026-09-20',
        unitId: 'u_none',
        sessions: [],
        completedSessions: [],
        members: {},
        uniquePresentMemberIds: [],
        totalNominalPresent: 0,
        totalVisitors: 0,
        totalOnline: 0,
        totalPhysicalPresent: 0,
        totalParticipation: 0,
        breakdown: { mainMeeting: { count: 0 }, groups: {} },
      }),
    };

    const summary = getStakeHomeSummary(emptyStakeId, { referenceDate: '2026-09-20' }, mockStore as any);

    assert.equal(summary.stakeId, emptyStakeId);
    assert.equal(summary.stakeName, 'Estaca Teste Vazia');
    assert.equal(summary.units.length, 0);
    assert.equal(summary.launchedUnitsCount, 0);
    assert.equal(summary.totalUnitsCount, 0);
    assert.equal(summary.participation.currentTotal, 0);
    assert.equal(summary.participation.previousTotal, 0);
    assert.equal(summary.participation.difference, 0);
    assert.equal(summary.participation.differenceText, '0 pessoas');
    assert.equal(summary.participation.trend, 'neutral');
    assert.equal(summary.futureModules.length, 4);
  });

  it('2. unidades carregadas corretamente: lista apenas unidades da estaca vinculada em ordem alfabética', () => {
    const summary = getStakeHomeSummary(CONTAGEM_STAKE_ID, { referenceDate: '2026-09-20' });

    assert.ok(summary.units.length > 0, 'Deve conter unidades vinculadas à Estaca Contagem');

    // Verifica ordenação alfabética
    const unitNames = summary.units.map(u => u.unitName);
    const sortedNames = [...unitNames].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    assert.deepEqual(unitNames, sortedNames, 'A lista de unidades deve estar rigorosamente em ordem alfabética');

    // Confirma que todas as unidades pertencem à Estaca Contagem
    for (const item of summary.units) {
      const u = db.getUnit(item.unitId);
      assert.equal(u?.stakeId, CONTAGEM_STAKE_ID);
    }
  });

  it('3. grupos vinculados NÃO aparecem como unidades independentes na lista', () => {
    // Ala Barreiro possui o Grupo Olhos d'Água vinculado
    const barreiroGroups = db.getGroupsForUnit('u1');
    assert.ok(barreiroGroups.some(g => g.name === "Grupo Olhos d'Água"), 'Grupo Olhos d\'Água deve existir na base');

    const summary = getStakeHomeSummary(CONTAGEM_STAKE_ID, { referenceDate: '2026-09-20' });

    // Verifica se "Grupo Olhos d'Água" vazou na lista de unidades
    const hasGroupInUnitsList = summary.units.some(
      u => u.unitName.includes("Olhos d'Água") || u.unitId === 'g_olhos_dagua'
    );
    assert.equal(hasGroupInUnitsList, false, 'Grupos vinculados NUNCA devem aparecer como unidades na lista');

    // Mas a unidade responsável (Ala Barreiro) deve estar presente
    const hasBarreiro = summary.units.some(u => u.unitName === 'Ala Barreiro' && u.unitId === 'u1');
    assert.equal(hasBarreiro, true, 'A unidade responsável Ala Barreiro deve estar presente');
  });

  it('4. frequência da unidade aparece corretamente com estado Lançado ou Pendente', () => {
    const targetDate = '2026-09-20';

    // Cria cenário controlado com duas unidades
    const unitA: Unit = { id: 'u_lancada', name: 'Ala Alpha', active: true, stakeId: 'stake_status_test' };
    const unitB: Unit = { id: 'u_pendente', name: 'Ala Beta', active: true, stakeId: 'stake_status_test' };
    const unitC: Unit = { id: 'u_sem_sacramento', name: 'Ala Gama', active: true, stakeId: 'stake_status_test' };

    const sessionA: AttendanceSession = {
      id: 's_alpha_completed',
      unitId: 'u_lancada',
      sessionDate: targetDate,
      status: 'completed',
      visitorsCount: 5,
      createdAt: '',
      updatedAt: '',
    };

    const sessionC: AttendanceSession = {
      id: 's_gama_no_meeting',
      unitId: 'u_sem_sacramento',
      sessionDate: targetDate,
      status: 'no_meeting',
      noSacrament: true,
      visitorsCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const mockStore = {
      getStake: () => ({ id: 'stake_status_test', name: 'Estaca Teste', status: 'active' as const, createdAt: '', updatedAt: '' }),
      getUnitsByStake: () => [unitA, unitB, unitC],
      getAllSessionsForUnit: (uId: string) => {
        if (uId === 'u_lancada') return [sessionA];
        if (uId === 'u_sem_sacramento') return [sessionC];
        return []; // unitB sem sessão para targetDate
      },
      getConsolidatedAttendanceForDate: (unitId: string) => ({
        date: targetDate,
        unitId,
        sessions: [],
        completedSessions: [],
        members: {},
        uniquePresentMemberIds: [],
        totalNominalPresent: 0,
        totalVisitors: 0,
        totalOnline: 0,
        totalPhysicalPresent: 0,
        totalParticipation: 0,
        breakdown: { mainMeeting: { count: 0 }, groups: {} },
      }),
    };

    const summary = getStakeHomeSummary('stake_status_test', { referenceDate: targetDate }, mockStore as any);

    const statusA = summary.units.find(u => u.unitId === 'u_lancada');
    assert.equal(statusA?.status, 'lancado', 'Unidade com sessão concluída deve ter estado "lancado"');

    const statusB = summary.units.find(u => u.unitId === 'u_pendente');
    assert.equal(statusB?.status, 'pendente', 'Unidade sem sessão para a data deve ter estado "pendente"');

    const statusC = summary.units.find(u => u.unitId === 'u_sem_sacramento');
    assert.equal(statusC?.status, 'lancado', 'Unidade com registro de sem reunião sacramental deve ter estado "lancado"');
    assert.equal(statusC?.hasSacrament, false);
  });

  it('5. consolidação não duplica membros: deduplica presenças de membros em múltiplas reuniões dominicais', () => {
    const testStakeId = 'stake_dedup_test';
    const targetDate = '2026-09-20';

    const unit: Unit = { id: 'u_dedup', name: 'Ala Barreiro Teste', active: true, stakeId: testStakeId };

    // Simulando resultado consolidado da unidade onde 1 membro participou da reunião sacramental e do grupo
    const mockStore = {
      getStake: () => ({ id: testStakeId, name: 'Estaca Teste', status: 'active' as const, createdAt: '', updatedAt: '' }),
      getUnitsByStake: () => [unit],
      getAllSessionsForUnit: () => [
        { id: 's_main', unitId: 'u_dedup', sessionDate: targetDate, status: 'completed' as const },
        { id: 's_group', unitId: 'u_dedup', groupId: 'g_1', sessionDate: targetDate, status: 'completed' as const },
      ],
      getConsolidatedAttendanceForDate: () => ({
        date: targetDate,
        unitId: 'u_dedup',
        sessions: [],
        completedSessions: [],
        members: {},
        // Membro m1 apareceu em ambas as atas, mas o resultado consolidado deduplica para apenas uma presença
        uniquePresentMemberIds: ['m1', 'm2', 'm3'],
        totalNominalPresent: 3,
        totalVisitors: 2,
        totalOnline: 1,
        totalPhysicalPresent: 5,
        totalParticipation: 6, // 3 membros únicos + 2 visitantes + 1 online = 6
        breakdown: { mainMeeting: { count: 3 }, groups: { g_1: { count: 1 } } },
      }),
    };

    const summary = getStakeHomeSummary(testStakeId, { referenceDate: targetDate }, mockStore as any);

    // Deve resultar exatamente em 6 participantes (3 membros únicos, 2 visitantes, 1 online), sem duplicar m1
    assert.equal(summary.participation.currentTotal, 6);
  });

  it('6. frequência e membros permanecem intactos: chamadas sucessivas do resumo não alteram o banco', () => {
    const initialMembers = JSON.stringify(db.getMembers('u1'));
    const initialSessions = JSON.stringify(db.getAllSessions());
    const initialGroups = JSON.stringify(db.getGroupsForUnit('u1'));

    // Executa a consulta várias vezes
    getStakeHomeSummary(CONTAGEM_STAKE_ID);
    getStakeHomeSummary(CONTAGEM_STAKE_ID, { referenceDate: '2026-09-20' });
    getStakeHomeSummary(CONTAGEM_STAKE_ID, { referenceDate: '2026-09-13' });

    const afterMembers = JSON.stringify(db.getMembers('u1'));
    const afterSessions = JSON.stringify(db.getAllSessions());
    const afterGroups = JSON.stringify(db.getGroupsForUnit('u1'));

    assert.equal(initialMembers, afterMembers, 'Lista de membros não pode sofrer mutação');
    assert.equal(initialSessions, afterSessions, 'Sessões de frequência não podem sofrer mutação');
    assert.equal(initialGroups, afterGroups, 'Grupos vinculados não podem sofrer mutação');
  });

  it('7. cálculo de diferença e tendência entre último domingo e domingo anterior', () => {
    const testStakeId = 'stake_diff_test';
    const targetDate = '2026-09-20';
    const prevDate = '2026-09-13';

    const unit: Unit = { id: 'u_diff', name: 'Ala Central', active: true, stakeId: testStakeId };

    const mockStore = {
      getStake: () => ({ id: testStakeId, name: 'Estaca Contagem', status: 'active' as const, createdAt: '', updatedAt: '' }),
      getUnitsByStake: () => [unit],
      getAllSessionsForUnit: () => [],
      getConsolidatedAttendanceForDate: (_unitId: string, date: string) => {
        if (date === targetDate) {
          return {
            date,
            unitId: 'u_diff',
            sessions: [],
            completedSessions: [],
            members: {},
            uniquePresentMemberIds: ['m1', 'm2'],
            totalNominalPresent: 2,
            totalVisitors: 840,
            totalOnline: 0,
            totalPhysicalPresent: 842,
            totalParticipation: 842,
            breakdown: { mainMeeting: { count: 842 }, groups: {} },
          };
        }
        // prevDate: 807 pessoas
        return {
          date,
          unitId: 'u_diff',
          sessions: [],
          completedSessions: [],
          members: {},
          uniquePresentMemberIds: ['m1'],
          totalNominalPresent: 1,
          totalVisitors: 806,
          totalOnline: 0,
          totalPhysicalPresent: 807,
          totalParticipation: 807,
          breakdown: { mainMeeting: { count: 807 }, groups: {} },
        };
      },
    };

    const summary = getStakeHomeSummary(testStakeId, { referenceDate: targetDate }, mockStore as any);

    assert.equal(summary.participation.currentTotal, 842);
    assert.equal(summary.participation.previousTotal, 807);
    assert.equal(summary.participation.difference, 35);
    assert.equal(summary.participation.differenceText, '+35 pessoas');
    assert.equal(summary.participation.trend, 'up');
  });

  it('8. formatação de datas institucionais', () => {
    assert.equal(formatSundayDateDisplay('2026-09-20'), '20/09/2026');
    assert.equal(formatSundayDateDisplay('2026-09-13'), '13/09/2026');
    assert.equal(formatSundayDateDisplay(''), '');
  });

  describe('Visão Administrativa de Frequência da Unidade (getStakeUnitAttendanceOverview)', () => {
    it('1. unidade sem frequência: retorna estrutura segura com latestAttendance nulo e histórico vazio', () => {
      const emptyUnit: Unit = {
        id: 'u_sem_freq',
        name: 'Ala Nova Esperança',
        active: true,
        stakeId: CONTAGEM_STAKE_ID,
      };

      const mockStore = {
        getStake: () => ({ id: CONTAGEM_STAKE_ID, name: 'Estaca Contagem', status: 'active' as const, createdAt: '', updatedAt: '' }),
        getUnit: (id: string) => (id === 'u_sem_freq' ? emptyUnit : undefined),
        getUnitsByStake: () => [emptyUnit],
        getUnitProfile: () => undefined,
        getGroup: () => undefined,
        getGroupsForUnit: () => [],
        getAllSessionsForUnit: () => [],
        getConsolidatedAttendanceForDate: () => ({
          date: '2026-09-20',
          unitId: 'u_sem_freq',
          sessions: [],
          completedSessions: [],
          members: {},
          uniquePresentMemberIds: [],
          totalNominalPresent: 0,
          totalVisitors: 0,
          totalOnline: 0,
          totalPhysicalPresent: 0,
          totalParticipation: 0,
          breakdown: { mainMeeting: { count: 0 }, groups: {} },
        }),
      };

      const overview = getStakeUnitAttendanceOverview('u_sem_freq', { stakeId: CONTAGEM_STAKE_ID }, mockStore as any);

      assert.equal(overview.unit.id, 'u_sem_freq');
      assert.equal(overview.unit.name, 'Ala Nova Esperança');
      assert.equal(overview.unit.type, 'ala');
      assert.equal(overview.unit.typeLabel, 'Ala');
      assert.equal(overview.latestAttendance, null);
      assert.deepEqual(overview.history, []);
      assert.deepEqual(overview.groups, []);
      assert.equal(overview.futureActions.length, 3);
    });

    it('2. unidade com frequência: retorna último domingo e histórico recente com contagens consolidadas', () => {
      const overview = getStakeUnitAttendanceOverview('u1', { stakeId: CONTAGEM_STAKE_ID });

      assert.equal(overview.unit.id, 'u1');
      assert.equal(overview.unit.name, 'Ala Barreiro');
      assert.equal(overview.unit.type, 'ala');
      assert.ok(overview.unit.address.includes('Barreiro'), 'Endereço deve conter Barreiro');
      assert.ok(overview.unit.sacramentTime.includes('10:00'), 'Horário deve ser às 10:00');
      assert.ok(overview.unit.leadership, 'Liderança deve estar disponível');
      assert.equal(overview.unit.leadership?.leaderTitle, 'Bispo');
      assert.equal(overview.unit.leadership?.leaderName, 'Samuel Vilchez Gonçalves');

      assert.ok(overview.latestAttendance, 'Deve possuir último lançamento');
      assert.equal(overview.latestAttendance?.status, 'lancado');
      assert.equal(overview.latestAttendance?.statusLabel, 'Lançado');
      assert.ok(overview.latestAttendance!.consolidatedPresentCount > 0);
      assert.ok(overview.latestAttendance!.totalParticipation >= overview.latestAttendance!.consolidatedPresentCount);

      // Histórico
      assert.ok(overview.history.length > 0, 'Histórico deve conter itens');
      for (const item of overview.history) {
        assert.ok(item.date, 'Item de histórico deve ter data');
        assert.ok(item.dateDisplay, 'Item de histórico deve ter data formatada');
        assert.ok(['lancado', 'nao_houve_reuniao'].includes(item.status));
      }
    });

    it('3. unidade com grupo vinculado: apresenta grupos vinculados como extensão com horário e local', () => {
      const overview = getStakeUnitAttendanceOverview('u1', { stakeId: CONTAGEM_STAKE_ID });

      assert.ok(overview.groups.length > 0, 'Ala Barreiro deve conter grupos vinculados');
      const olhosDagua = overview.groups.find(g => g.name === "Grupo Olhos d'Água");
      assert.ok(olhosDagua, 'Deve listar o Grupo Olhos d\'Água');
      assert.equal(olhosDagua?.time, '18:00');
      assert.ok(olhosDagua?.dayOfWeek, 'Domingo');
      assert.ok(olhosDagua?.location, 'Local deve estar informado');
    });

    it('4. grupo vinculado NÃO pode ser acessado como unidade', () => {
      assert.throws(
        () => {
          getStakeUnitAttendanceOverview('g_olhos_dagua', { stakeId: CONTAGEM_STAKE_ID });
        },
        {
          name: 'Error',
          message: 'Grupos vinculados são extensões da unidade e não podem ser acessados como unidade independente.',
        }
      );
    });

    it('5. consolidação sem duplicidade: membro presente na Ala e no Grupo conta apenas uma vez', () => {
      const testUnit: Unit = { id: 'u_dedup_test', name: 'Ala Teste Dedup', active: true, stakeId: CONTAGEM_STAKE_ID };
      const date = '2026-09-20';

      const mockStore = {
        getStake: () => ({ id: CONTAGEM_STAKE_ID, name: 'Estaca Contagem', status: 'active' as const, createdAt: '', updatedAt: '' }),
        getUnit: () => testUnit,
        getUnitsByStake: () => [testUnit],
        getUnitProfile: () => undefined,
        getGroup: () => undefined,
        getGroupsForUnit: () => [],
        getAllSessionsForUnit: () => [
          { id: 's_main', unitId: 'u_dedup_test', sessionDate: date, status: 'completed' as const },
          { id: 's_grp', unitId: 'u_dedup_test', groupId: 'g_test', sessionDate: date, status: 'completed' as const },
        ],
        getConsolidatedAttendanceForDate: () => ({
          date,
          unitId: 'u_dedup_test',
          sessions: [],
          completedSessions: [],
          members: {},
          uniquePresentMemberIds: ['membro_unico_1', 'membro_unico_2'],
          totalNominalPresent: 2, // Deduplicado! Mesmo presente nas duas atas, conta apenas 2
          totalVisitors: 5,
          totalOnline: 3,
          totalPhysicalPresent: 7,
          totalParticipation: 10,
          breakdown: { mainMeeting: { count: 2 }, groups: { g_test: { count: 1 } } },
        }),
      };

      const overview = getStakeUnitAttendanceOverview('u_dedup_test', { stakeId: CONTAGEM_STAKE_ID }, mockStore as any);

      assert.ok(overview.latestAttendance);
      assert.equal(overview.latestAttendance.consolidatedPresentCount, 2, 'Membros deduplicados devem contar apenas 2');
      assert.equal(overview.latestAttendance.visitorsCount, 5);
      assert.equal(overview.latestAttendance.onlineCount, 3);
      assert.equal(overview.latestAttendance.totalParticipation, 10);
    });

    it('6. isolamento por stakeId: impede o carregamento de unidades de outra Estaca', () => {
      // Ala Barreiro (u1) pertence a CONTAGEM_STAKE_ID
      assert.throws(
        () => {
          getStakeUnitAttendanceOverview('u1', { stakeId: 'estaca_estrangeira_bh_leste' });
        },
        {
          name: 'Error',
          message: 'Unidade não pertence à Estaca especificada.',
        }
      );

      // Unidade inexistente
      assert.throws(
        () => {
          getStakeUnitAttendanceOverview('u_fantasma', { stakeId: CONTAGEM_STAKE_ID });
        },
        {
          name: 'Error',
          message: 'Unidade não encontrada.',
        }
      );
    });

    it('7. membros e registros de frequência permanecem intactos', () => {
      const membersBefore = JSON.stringify(db.getMembers('u1'));
      const sessionsBefore = JSON.stringify(db.getAllSessions());
      const groupsBefore = JSON.stringify(db.getGroupsForUnit('u1'));

      getStakeUnitAttendanceOverview('u1', { stakeId: CONTAGEM_STAKE_ID });
      getStakeUnitAttendanceOverview('u1', { stakeId: CONTAGEM_STAKE_ID });

      const membersAfter = JSON.stringify(db.getMembers('u1'));
      const sessionsAfter = JSON.stringify(db.getAllSessions());
      const groupsAfter = JSON.stringify(db.getGroupsForUnit('u1'));

      assert.equal(membersBefore, membersAfter, 'Membros devem permanecer inalterados');
      assert.equal(sessionsBefore, sessionsAfter, 'Sessões de frequência devem permanecer inalteradas');
      assert.equal(groupsBefore, groupsAfter, 'Grupos vinculados devem permanecer inalterados');
    });
  });

  describe('Visão Administrativa de Perfil da Unidade (getStakeUnitProfileOverview)', () => {
    it('1. unidade com perfil completo: retorna dados institucionais, liderança, mapa e links cadastrados', () => {
      const overview = getStakeUnitProfileOverview('u1', { stakeId: CONTAGEM_STAKE_ID });

      // Unidade
      assert.equal(overview.unit.id, 'u1');
      assert.equal(overview.unit.name, 'Ala Barreiro');
      assert.equal(overview.unit.type, 'ala');
      assert.equal(overview.unit.typeLabel, 'Ala');

      // Perfil
      assert.ok(overview.profile, 'Perfil deve existir');
      assert.match(overview.profile.address, /Barreiro/);
      assert.ok(overview.profile.mapUrl, 'URL do mapa deve existir');
      assert.match(overview.profile.mapUrl, /maps/);
      assert.equal(overview.profile.sacramentMeeting.dayOfWeek, 'Domingo');
      assert.equal(overview.profile.sacramentMeeting.time, '10:00');

      // Links cadastrados (somente os cadastrados devem aparecer)
      const linkTypes = overview.profile.contactLinks.map(l => l.type);
      assert.ok(linkTypes.includes('instagram'), 'Instagram deve constar nos links cadastrados');
      assert.ok(linkTypes.includes('calendar'), 'Calendário deve constar nos links cadastrados');
      assert.ok(linkTypes.includes('zoom'), 'Zoom da reunião online deve constar nos links');

      // Liderança principal
      assert.ok(overview.leadership.leader, 'Líder principal (Bispo) deve existir');
      assert.match(overview.leadership.leader.title, /Bispo/);
      assert.match(overview.leadership.leader.name, /Samuel Vilchez Gonçalves/);

      assert.ok(overview.leadership.firstCounselor, '1º Conselheiro deve existir');
      assert.match(overview.leadership.firstCounselor.title, /Primeiro Conselheiro/);
      assert.match(overview.leadership.firstCounselor.name, /Glayson Silva Soares/);

      assert.ok(overview.leadership.secondCounselor, '2º Conselheiro deve existir');
      assert.match(overview.leadership.secondCounselor.title, /Segundo Conselheiro/);
      assert.match(overview.leadership.secondCounselor.name, /Vicente Lopes Xavier/);

      // Chamados administrativos (secretarias)
      assert.ok(overview.leadership.administrativeCallings.length > 0, 'Secretarias devem constar em chamados administrativos');
      const secretary = overview.leadership.administrativeCallings.find(c => c.title.includes('Secretário'));
      assert.ok(secretary, 'Secretário da ala deve constar');

      // Grupos vinculados como extensão da unidade
      assert.ok(overview.groups.length > 0, 'Ala Barreiro possui grupo vinculado');
      const grupoOlhos = overview.groups.find(g => g.name.includes("Olhos d'Água"));
      assert.ok(grupoOlhos, 'Grupo Olhos dágua deve ser retornado');
      assert.equal(grupoOlhos.time, '18:00');
    });

    it('2. unidade sem dados opcionais: retorna estrutura segura sem quebras', () => {
      const mockStore = {
        getGroup: () => undefined,
        getUnit: (id: string) => (id === 'u_minimal' ? {
          id: 'u_minimal',
          name: 'Ala Simples',
          stakeId: CONTAGEM_STAKE_ID,
          active: true,
        } : undefined),
        getUnitProfile: () => undefined,
        getGroupsForUnit: () => [],
      };

      const overview = getStakeUnitProfileOverview('u_minimal', { stakeId: CONTAGEM_STAKE_ID }, mockStore as any);

      assert.equal(overview.unit.id, 'u_minimal');
      assert.equal(overview.unit.name, 'Ala Simples');
      assert.equal(overview.unit.type, 'ala');
      assert.equal(overview.profile, null);
      assert.equal(overview.leadership.leader, null);
      assert.equal(overview.leadership.firstCounselor, null);
      assert.equal(overview.leadership.secondCounselor, null);
      assert.deepEqual(overview.leadership.administrativeCallings, []);
      assert.deepEqual(overview.groups, []);
    });

    it('3. grupo vinculado exibido corretamente como extensão da unidade', () => {
      const overview = getStakeUnitProfileOverview('u1', { stakeId: CONTAGEM_STAKE_ID });
      assert.ok(overview.groups.length > 0);
      const grp = overview.groups[0];
      assert.ok(grp.name);
      assert.ok(grp.time);
      assert.ok(grp.location);
    });

    it('4. grupo vinculado NÃO pode ser acessado como unidade', () => {
      assert.throws(
        () => {
          getStakeUnitProfileOverview('g_olhos_dagua', { stakeId: CONTAGEM_STAKE_ID });
        },
        {
          name: 'Error',
          message: 'Grupos vinculados são extensões da unidade e não podem ser acessados como unidade independente.',
        }
      );
    });

    it('5. isolamento por stakeId: bloqueia unidade de outra estaca ou inexistente', () => {
      // Unidade de outra estaca
      assert.throws(
        () => {
          getStakeUnitProfileOverview('u1', { stakeId: 'estaca_estrangeira_bh_norte' });
        },
        {
          name: 'Error',
          message: 'Unidade não pertence à Estaca especificada.',
        }
      );

      // Unidade inexistente
      assert.throws(
        () => {
          getStakeUnitProfileOverview('u_inexistente', { stakeId: CONTAGEM_STAKE_ID });
        },
        {
          name: 'Error',
          message: 'Unidade não encontrada.',
        }
      );
    });

    it('6. dados de membros e frequência permanecem intactos ao consultar perfil', () => {
      const membersBefore = JSON.stringify(db.getMembers('u1'));
      const sessionsBefore = JSON.stringify(db.getAllSessions());
      const groupsBefore = JSON.stringify(db.getGroupsForUnit('u1'));

      getStakeUnitProfileOverview('u1', { stakeId: CONTAGEM_STAKE_ID });
      getStakeUnitProfileOverview('u1', { stakeId: CONTAGEM_STAKE_ID });

      const membersAfter = JSON.stringify(db.getMembers('u1'));
      const sessionsAfter = JSON.stringify(db.getAllSessions());
      const groupsAfter = JSON.stringify(db.getGroupsForUnit('u1'));

      assert.equal(membersBefore, membersAfter, 'Membros devem permanecer inalterados');
      assert.equal(sessionsBefore, sessionsAfter, 'Sessões de frequência devem permanecer inalteradas');
      assert.equal(groupsBefore, groupsAfter, 'Grupos vinculados devem permanecer inalterados');
    });
  });

  describe('Novos indicadores consolidados da Home da Estaca', () => {
    it('1. cada unidade no summary traz seu totalParticipation individual do domingo', () => {
      const summary = getStakeHomeSummary(CONTAGEM_STAKE_ID, { referenceDate: '2026-09-20' });
      assert.ok(summary.units.length > 0);
      for (const u of summary.units) {
        assert.equal(typeof u.totalParticipation, 'number');
        assert.ok(u.totalParticipation >= 0);
      }
    });

    it('2. getStakeHomeOperationalInsights agrega ata do Sumo Conselho, alertas numéricos sem nomes, radar e agenda', () => {
      const insights = getStakeHomeOperationalInsights(CONTAGEM_STAKE_ID, {
        referenceDate: '2026-09-20',
      });

      assert.ok(insights.pendingSummary);
      assert.ok(Array.isArray(insights.pendingSummary.pendingUnitsLastSunday));
      assert.ok(Array.isArray(insights.pendingSummary.unitsWithRecentBacklog));

      // Alertas de acompanhamento (totais não nominais com detalhamento por unidade)
      assert.ok(insights.attendanceAlerts.noRecentPresence.totalCount >= 0);
      assert.ok(Array.isArray(insights.attendanceAlerts.noRecentPresence.byUnit));
      assert.ok(insights.attendanceAlerts.dropRecent.totalCount >= 0);
      assert.ok(insights.attendanceAlerts.returnedRecent.totalCount >= 0);

      // Radar de intervenção
      assert.ok(insights.interventionRadar.newMemberRetention.totalBaptized >= 0);
      assert.ok(insights.interventionRadar.aaronicPriesthood.totalMen >= 0);
      assert.ok(insights.interventionRadar.unitCallings.totalCallings >= 0);
      assert.ok(insights.interventionRadar.missionaryCoordination.totalUnitsCount > 0);

      // Agenda / eventos
      assert.ok(Array.isArray(insights.upcomingEvents.unitConferences));

      // Ata do Conselho do Sumo pode estar presente se houver reunião cadastrada na base demo
      if (insights.councilMeeting) {
        assert.ok(insights.councilMeeting.id);
        assert.ok(insights.councilMeeting.displayDate);
      }
    });

    it('3. notificação de conclusão dominical dispara SOMENTE aos domingos, para líderes da Estaca, quando TODAS as alas lançam', () => {
      const sunday = '2026-09-20';
      const monday = '2026-09-21';
      const stakeLeader = { id: 'u_pres', username: 'danilo.silva', role: 'estaca' as const };
      const unitLeader = { id: 'u_bispo', username: 'lucas.pereira', role: 'unidade' as const };

      const units: Unit[] = [
        { id: 'u_a', name: 'Ala Alpha', active: true, stakeId: 'stake_notif_test' },
        { id: 'u_b', name: 'Ala Beta', active: true, stakeId: 'stake_notif_test' },
      ];

      let launchedBeta = false;

      const store = {
        getStake: () => ({ id: 'stake_notif_test', name: 'Estaca Teste', status: 'active' as const, createdAt: '', updatedAt: '' }),
        getUnitsByStake: () => units,
        getAllSessionsForUnit: (unitId: string) => {
          if (unitId === 'u_a') {
            return [{ id: 's_a', unitId: 'u_a', sessionDate: sunday, status: 'completed' as const, createdAt: '' }];
          }
          if (unitId === 'u_b' && launchedBeta) {
            return [{ id: 's_b', unitId: 'u_b', sessionDate: sunday, status: 'completed' as const, createdAt: '' }];
          }
          return [];
        },
        getConsolidatedAttendanceForDate: (unitId: string, date: string) => {
          const count =
            date === sunday
              ? unitId === 'u_a'
                ? 110
                : launchedBeta
                  ? 95
                  : 0
              : 0;
          return {
            date,
            unitId,
            sessions: [],
            completedSessions: [],
            members: {},
            uniquePresentMemberIds: [],
            totalNominalPresent: 0,
            totalVisitors: count,
            totalOnline: 0,
            totalPhysicalPresent: count,
            totalParticipation: count,
            breakdown: { mainMeeting: { count }, groups: {} },
          };
        },
      };

      // 1) Domingo com apenas 1 de 2 alas lançada -> auto-preenche parcial, sem notificar ainda
      const partialSummary = getStakeHomeSummary('stake_notif_test', { referenceDate: sunday }, store as any);
      assert.equal(partialSummary.launchedUnitsCount, 1);
      assert.equal(partialSummary.participation.currentTotal, 110);

      const pendingEval = evaluateStakeSundayCompletionNotification(
        'stake_notif_test',
        { user: stakeLeader, referenceDate: sunday },
        store as any
      );
      assert.equal(pendingEval.shouldNotify, false);
      assert.equal(pendingEval.reason, 'pending_units');

      // 2) Segunda ala lança -> todas as alas lançadas no domingo -> notifica líder da Estaca com o total
      launchedBeta = true;
      const fullSummary = getStakeHomeSummary('stake_notif_test', { referenceDate: sunday }, store as any);
      assert.equal(fullSummary.launchedUnitsCount, 2);
      assert.equal(fullSummary.participation.currentTotal, 205);

      const readyEval = evaluateStakeSundayCompletionNotification(
        'stake_notif_test',
        { user: stakeLeader, referenceDate: sunday },
        store as any
      );
      assert.equal(readyEval.shouldNotify, true);
      assert.equal(readyEval.reason, 'ready');
      assert.equal(readyEval.totalParticipation, 205);
      assert.match(readyEval.message, /205/);
      assert.match(readyEval.message, /2 unidades/);

      // 3) Segunda-feira (dia não-domingo) -> NÃO notifica mesmo com todas lançadas
      const mondayEval = evaluateStakeSundayCompletionNotification(
        'stake_notif_test',
        { user: stakeLeader, referenceDate: monday },
        store as any
      );
      assert.equal(mondayEval.shouldNotify, false);
      assert.equal(mondayEval.reason, 'not_sunday');

      // 4) Usuário de unidade no domingo -> NÃO notifica
      const nonStakeEval = evaluateStakeSundayCompletionNotification(
        'stake_notif_test',
        { user: unitLeader, referenceDate: sunday },
        store as any
      );
      assert.equal(nonStakeEval.shouldNotify, false);
      assert.equal(nonStakeEval.reason, 'not_stake_leader');

      // Chave de deduplicação por líder + domingo
      const key = getStakeSundayNotificationStorageKey('stake_notif_test', 'Danilo.Silva', sunday);
      assert.equal(key, 'contagem_stake_sunday_notified_stake_notif_test_danilo.silva_2026-09-20');
    });

    it('4. evaluateUnitSessionLaunchStatus não marca sessão in_progress ou not_recorded como lançada e resumo inclui composição e mesma base', () => {
      const targetDate = '2026-09-20';
      const prevDate = '2026-09-13';

      const inProgressSession: AttendanceSession = {
        id: 's_draft',
        unitId: 'u_draft',
        sessionDate: targetDate,
        status: 'in_progress' as AttendanceSession['status'],
        visitorsCount: 0,
        createdAt: '2026-09-20T10:00:00Z',
        updatedAt: '2026-09-20T10:00:00Z',
      };
      const evalDraft = evaluateUnitSessionLaunchStatus([inProgressSession], 'u_draft', targetDate);
      assert.equal(evalDraft.status, 'pendente');

      const notRecordedSession: AttendanceSession = {
        id: 's_nr',
        unitId: 'u_draft',
        sessionDate: targetDate,
        status: 'not_recorded',
        visitorsCount: 0,
        createdAt: '2026-09-20T10:00:00Z',
        updatedAt: '2026-09-20T10:00:00Z',
      };
      assert.equal(evaluateUnitSessionLaunchStatus([notRecordedSession], 'u_draft', targetDate).status, 'pendente');

      const unit1: Unit = { id: 'u_1', name: 'Ala 1', active: true, stakeId: 'stake_partial' };
      const unit2: Unit = { id: 'u_2', name: 'Ala 2', active: true, stakeId: 'stake_partial' };

      const store = {
        getStake: () => ({ id: 'stake_partial', name: 'Estaca Parcial', status: 'active' as const, createdAt: '', updatedAt: '' }),
        getUnitsByStake: () => [unit1, unit2],
        getAllSessionsForUnit: (unitId: string) =>
          unitId === 'u_1'
            ? [{ id: 's_1', unitId: 'u_1', sessionDate: targetDate, status: 'completed' as const }]
            : [inProgressSession],
        getConsolidatedAttendanceForDate: (unitId: string, date: string) => {
          if (date === targetDate && unitId === 'u_1') {
            return {
              date,
              unitId,
              sessions: [],
              completedSessions: [],
              members: {},
              uniquePresentMemberIds: ['m1', 'm2', 'm3'],
              totalNominalPresent: 3,
              totalVisitors: 4,
              totalOnline: 2,
              totalPhysicalPresent: 7,
              totalParticipation: 9,
              breakdown: { mainMeeting: { count: 9 }, groups: {} },
            };
          }
          if (date === prevDate) {
            return {
              date,
              unitId,
              sessions: [],
              completedSessions: [],
              members: {},
              uniquePresentMemberIds: unitId === 'u_1' ? ['m1', 'm2'] : ['m9'],
              totalNominalPresent: unitId === 'u_1' ? 2 : 1,
              totalVisitors: unitId === 'u_1' ? 5 : 49,
              totalOnline: 0,
              totalPhysicalPresent: unitId === 'u_1' ? 7 : 50,
              totalParticipation: unitId === 'u_1' ? 7 : 50,
              breakdown: { mainMeeting: { count: unitId === 'u_1' ? 7 : 50 }, groups: {} },
            };
          }
          return {
            date,
            unitId,
            sessions: [],
            completedSessions: [],
            members: {},
            uniquePresentMemberIds: [],
            totalNominalPresent: 0,
            totalVisitors: 0,
            totalOnline: 0,
            totalPhysicalPresent: 0,
            totalParticipation: 0,
            breakdown: { mainMeeting: { count: 0 }, groups: {} },
          };
        },
      };

      const summary = getStakeHomeSummary('stake_partial', { referenceDate: targetDate }, store as any);
      assert.equal(summary.participation.membersCount, 3);
      assert.equal(summary.participation.visitorsCount, 4);
      assert.equal(summary.participation.onlineCount, 2);
      assert.equal(summary.participation.isPartialComparison, true);
      assert.equal(summary.participation.sameBasePreviousTotal, 7);
      assert.equal(summary.participation.sameBaseDifference, 2);
      assert.equal(summary.participation.sameBaseDifferenceText, '+2 pessoas');
      assert.equal(summary.participation.sameBaseTrend, 'up');
      assert.equal(summary.participation.recentSundays?.length, 4);
    });

    it('5. getStakeLeadershipBirthdays retorna exclusivamente chamados da Estaca, Bispados e Presidência de Quórum ordenados por proximidade', () => {
      const refDate = '2026-10-10';
      const stake = {
        id: 'stake_bday_test',
        name: 'Estaca Aniversários Teste',
        status: 'active' as const,
        createdAt: '',
        updatedAt: '',
      };
      db.saveStake(stake);

      const unit: Unit = {
        id: 'u_bday_1',
        name: 'Ala Horizonte',
        active: true,
        stakeId: stake.id,
      };
      db.saveUnit(unit);

      const makeMember = (
        id: string,
        fullName: string,
        birthDay: number,
        birthMonth: number,
        gender: 'M' | 'F' = 'M'
      ): Member => ({
        id,
        unitId: unit.id,
        fullName,
        gender,
        birthDay,
        birthMonth,
        birthYear: 1985,
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      });

      // 1. Chamado na Estaca -> aniversário Amanhã (11/10)
      const estacaLeader = makeMember('m_est_1', 'Líder da Estaca', 11, 10, 'F');
      // 2. Bispado -> aniversário Hoje (10/10)
      const bispoMember = makeMember('m_bisp_1', 'Bispo da Ala', 10, 10, 'M');
      // 3. Presidência de Quórum de Élderes -> aniversário em 15/10
      const quorumMember = makeMember('m_quor_1', 'Conselheiro do Quórum', 15, 10, 'M');
      // 4. Secretário de Bispado (NÃO deve aparecer)
      const secretarioMember = makeMember('m_sec_1', 'Secretário da Ala', 10, 10, 'M');
      // 5. Presidente da Primária / Professor (NÃO deve aparecer)
      const primariaMember = makeMember('m_prim_1', 'Presidente Primária', 10, 10, 'F');
      // 6. Membro comum sem chamado (NÃO deve aparecer)
      const regularMember = makeMember('m_comum_1', 'Membro Sem Chamado', 10, 10, 'M');

      for (const m of [
        estacaLeader,
        bispoMember,
        quorumMember,
        secretarioMember,
        primariaMember,
        regularMember,
      ]) {
        db.saveMember(m);
      }

      db.saveStakeCalling({
        id: 'sc_bday_1',
        stakeId: stake.id,
        organizationId: 'org_soc_estaca',
        memberId: estacaLeader.id,
        title: 'Presidente da Sociedade de Socorro da Estaca',
        status: 'active',
        createdAt: '',
      });

      // Também adiciona chamado elegível duplicado para o mesmo líder da Estaca (não deve duplicar item)
      db.saveStakeCalling({
        id: 'sc_bday_2',
        stakeId: stake.id,
        organizationId: 'org_com_estaca',
        memberId: estacaLeader.id,
        title: 'Diretor de Comunicação',
        status: 'active',
        createdAt: '',
      });

      db.saveUnitCalling({
        id: 'uc_bispo',
        unitId: unit.id,
        organization: 'Bispado e Secretários',
        title: 'Bispo',
        memberId: bispoMember.id,
        memberName: bispoMember.fullName,
        createdAt: '',
        updatedAt: '',
      });

      db.saveUnitCalling({
        id: 'uc_quorum',
        unitId: unit.id,
        organization: 'Quórum de Élderes',
        title: 'Primeiro Conselheiro no Quórum de Élderes',
        memberId: quorumMember.id,
        memberName: quorumMember.fullName,
        createdAt: '',
        updatedAt: '',
      });

      db.saveUnitCalling({
        id: 'uc_sec_bispado',
        unitId: unit.id,
        organization: 'Bispado e Secretários',
        subtopic: 'Secretários',
        title: 'Secretário da Ala',
        memberId: secretarioMember.id,
        memberName: secretarioMember.fullName,
        createdAt: '',
        updatedAt: '',
      });

      db.saveUnitCalling({
        id: 'uc_primaria',
        unitId: unit.id,
        organization: 'Primária',
        title: 'Presidente',
        memberId: primariaMember.id,
        memberName: primariaMember.fullName,
        createdAt: '',
        updatedAt: '',
      });

      const result = getStakeLeadershipBirthdays(stake.id, {
        referenceDate: refDate,
        units: [unit],
      });

      const ids = result.items.map((i) => i.memberId);
      assert.deepEqual(ids, [bispoMember.id, estacaLeader.id, quorumMember.id]);
      assert.equal(result.items[0].category, 'bispado');
      assert.equal(result.items[0].displayDate, 'Hoje');
      assert.equal(result.items[1].category, 'estaca');
      assert.equal(result.items[1].displayDate, 'Amanhã');
      assert.equal(result.items[1].callings.length, 2);
      assert.equal(result.items[2].category, 'quorum');
      assert.equal(result.items[2].displayDate, '15/10');

      assert.equal(ids.includes(secretarioMember.id), false);
      assert.equal(ids.includes(primariaMember.id), false);
      assert.equal(ids.includes(regularMember.id), false);
    });
  });

  it('9. consolidação da Home contabiliza domingo de Conferência da Estaca (numericCount) com isStakeConference=true', () => {
    const stakeId = 'stake_conf_home_test';
    const confSunday = '2026-11-15';
    const unit: Unit = { id: 'u_conf_home', name: 'Ala Barreiro', active: true, stakeId };

    const mockStore = {
      getStake: () => ({ id: stakeId, name: 'Estaca Teste', status: 'active' as const, createdAt: '', updatedAt: '' }),
      getUnitsByStake: () => [unit],
      getAllSessionsForUnit: () => [
        {
          id: 's_conf_u_conf_home',
          unitId: unit.id,
          sessionDate: confSunday,
          visitorsCount: 0,
          numericCount: 110,
          onlineCount: 0,
          noSacrament: false,
          isStakeConference: true,
          status: 'completed' as const,
          createdAt: '',
          updatedAt: '',
        },
      ],
      getConsolidatedAttendanceForDate: (_unitId: string, date: string) => {
        if (date === confSunday) {
          return {
            date,
            unitId: unit.id,
            sessions: [],
            completedSessions: [],
            members: {},
            uniquePresentMemberIds: [],
            totalNominalPresent: 0,
            totalVisitors: 0,
            totalOnline: 0,
            totalPhysicalPresent: 110,
            totalParticipation: 110,
            numericOnlyTotal: 110,
            isStakeConference: true,
            breakdown: { mainMeeting: { count: 0 }, groups: {} },
          };
        }
        return {
          date,
          unitId: unit.id,
          sessions: [],
          completedSessions: [],
          members: {},
          uniquePresentMemberIds: ['m1', 'm2'],
          totalNominalPresent: 2,
          totalVisitors: 1,
          totalOnline: 0,
          totalPhysicalPresent: 3,
          totalParticipation: 3,
          numericOnlyTotal: 0,
          isStakeConference: false,
          breakdown: { mainMeeting: { count: 2 }, groups: {} },
        };
      },
    };

    const breakdown = calculateStakeParticipationBreakdownForDate([unit], confSunday, mockStore as any);
    assert.equal(breakdown.total, 110);
    assert.equal(breakdown.numericOnly, 110);
    assert.equal(breakdown.isStakeConference, true);

    const summary = getStakeHomeSummary(stakeId, { referenceDate: '2026-12-06' }, mockStore as any);
    const confPoint = summary.participation.recentSundays?.find((d) => d.date === confSunday);
    assert.ok(confPoint);
    assert.equal(confPoint.total, 110);
    assert.equal(confPoint.isStakeConference, true);
    assert.equal(confPoint.hasData, true);
  });
});
