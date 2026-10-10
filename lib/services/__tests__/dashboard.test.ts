import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { DashboardService } from '../dashboard';
import { db } from '../../storage';

describe('DashboardService.getStakeDashboardData - Consolidação da Estaca', () => {
  const stakeId = 'stake-1';

  beforeEach(() => {
    mock.restoreAll();
  });

  it('deve consolidar corretamente quando todas as unidades registraram na mesma data', () => {
    // 2 unidades ativas
    mock.method(db, 'getUnitsByStake', () => [
      { id: 'unit-1', name: 'Ala 1', active: true },
      { id: 'unit-2', name: 'Ala 2', active: true },
    ]);

    // Ambas registraram dia 10/10/2026
    mock.method(db, 'getAllSessionsForUnit', (unitId: string) => {
      if (unitId === 'unit-1') return [{ id: 's1', unitId: 'unit-1', sessionDate: '2026-10-10', type: 'reuniao_sacramental' }];
      if (unitId === 'unit-2') return [{ id: 's2', unitId: 'unit-2', sessionDate: '2026-10-10', type: 'reuniao_sacramental' }];
      return [];
    });
    mock.method(db, 'getMembers', () => []);
    mock.method(db, 'getRecordsForSession', (sessionId: string) => {
      if (sessionId === 's1') return new Array(100).fill(0).map((_, i) => ({ memberId: `u1-m${i}`, present: true }));
      if (sessionId === 's2') return new Array(150).fill(0).map((_, i) => ({ memberId: `u2-m${i}`, present: true }));
      return [];
    });

    const result = DashboardService.getStakeDashboardData(stakeId);

    assert.equal(result.referenceDate, '2026-10-10');
    assert.equal(result.totalReferenceDate, 250); // 100 + 150
    assert.equal(result.registeredUnitsCount, 2);
    assert.equal(result.pendingUnitsCount, 0);
    assert.equal(result.isIncomplete, false);
    // Since there is only 1 session, the monthlyAverage logic calculates total / sessions.
    assert.equal(result.stakeAverage, 125); // (100 + 150) / 2
  });

  it('deve identificar unidades pendentes se registraram em datas diferentes (mais antigas)', () => {
    mock.method(db, 'getUnitsByStake', () => [
      { id: 'unit-1', name: 'Ala 1', active: true },
      { id: 'unit-2', name: 'Ala 2', active: true },
      { id: 'unit-3', name: 'Ala 3', active: true },
    ]);

    mock.method(db, 'getAllSessionsForUnit', (unitId: string) => {
      if (unitId === 'unit-1') return [{ id: 's1', unitId: 'unit-1', sessionDate: '2026-10-10', type: 'reuniao_sacramental' }];
      if (unitId === 'unit-2') return [{ id: 's2', unitId: 'unit-2', sessionDate: '2026-10-10', type: 'reuniao_sacramental' }];
      if (unitId === 'unit-3') return [{ id: 's3', unitId: 'unit-3', sessionDate: '2026-10-03', type: 'reuniao_sacramental' }];
      return [];
    });
    mock.method(db, 'getMembers', () => []);
    mock.method(db, 'getRecordsForSession', (sessionId: string) => {
      if (sessionId === 's1') return new Array(100).fill(0).map((_, i) => ({ memberId: `u1-m${i}`, present: true }));
      if (sessionId === 's2') return new Array(150).fill(0).map((_, i) => ({ memberId: `u2-m${i}`, present: true }));
      if (sessionId === 's3') return new Array(200).fill(0).map((_, i) => ({ memberId: `u3-m${i}`, present: true }));
      return [];
    });

    const result = DashboardService.getStakeDashboardData(stakeId);

    // A data mais recente em toda a estaca é 10/10
    assert.equal(result.referenceDate, '2026-10-10');
    // A soma deve ignorar a Ala 3
    assert.equal(result.totalReferenceDate, 250); // 100 + 150, não soma 200!
    assert.equal(result.registeredUnitsCount, 2);
    assert.equal(result.pendingUnitsCount, 1);
    assert.equal(result.isIncomplete, true);
    
    // Verificando o unitStats da unidade 3
    const unit3Stats = result.unitStats.find(u => u.unitId === 'unit-3');
    assert.equal(unit3Stats?.isRegistered, false);
    assert.equal(unit3Stats?.referenceTotal, null);
    // E o total real da última sessão continua acessível
    assert.equal(unit3Stats?.lastSessionTotal, 200);
    assert.equal(unit3Stats?.lastRegisteredDate, '2026-10-03');
  });

  it('deve retornar zeros/vazio se nenhuma unidade registrou nada', () => {
    mock.method(db, 'getUnitsByStake', () => [
      { id: 'unit-1', name: 'Ala 1', active: true },
    ]);

    mock.method(DashboardService, 'getUnitDashboardData', () => {
      return { lastSession: null, monthlyAverage: 0 };
    });

    const result = DashboardService.getStakeDashboardData(stakeId);

    assert.equal(result.referenceDate, null);
    assert.equal(result.totalReferenceDate, 0);
    assert.equal(result.registeredUnitsCount, 0);
    assert.equal(result.pendingUnitsCount, 1); // 1 pendente pois 1 ativa não tem data
    assert.equal(result.isIncomplete, true);
  });
});
