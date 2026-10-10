import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  getStakeHomeSummary,
  getStakeUnitAttendanceOverview,
  getStakeUnitProfileOverview,
  resolveTargetSunday,
  formatSundayDateDisplay,
  evaluateUnitSessionLaunchStatus,
  calculateStakeTotalParticipationForDate,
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
});
