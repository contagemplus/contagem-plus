
import { db } from '../storage';
import { getUnitQuickSummary } from '../analytics/unit-metrics';
import { getUnitMemberAttendanceAnalysis } from '../analytics/member-unit-attendance';

export class DashboardService {
  static getUnitDashboardData(unitId: string) {
    const sessions = db.getAllSessionsForUnit(unitId);
    const members = db.getMembers(unitId);
    const attendance = getUnitMemberAttendanceAnalysis(unitId, members);
    return getUnitQuickSummary(
      sessions,
      members,
      (id) => db.getRecordsForSession(id),
      {
        unitId,
        groups: db.getGroupsForUnit(unitId, true),
        retention: attendance.retention,
      }
    );
  }

  static getStakeDashboardData(stakeId: string) {
    const units = db.getUnitsByStake(stakeId).filter(u => u.active);
    
    // Evita rodar a análise profunda de retenção (getUnitMemberAttendanceAnalysis) 
    // que é desnecessária para o dashboard da estaca e bloqueia a thread
    const unitDataList = units.map(unit => {
      const sessions = db.getAllSessionsForUnit(unit.id);
      const members = db.getMembers(unit.id);
      
      const data = getUnitQuickSummary(
        sessions,
        members,
        (id) => db.getRecordsForSession(id),
        {
          unitId: unit.id,
          groups: db.getGroupsForUnit(unit.id, true),
          // Não passamos 'retention' aqui para não forçar o cálculo pesado
        }
      );

      return { unit, data };
    });

    // Encontrar a data de domingo mais recente registrada em toda a estaca (referenceDate)
    let referenceDate: string | null = null;
    for (const { data } of unitDataList) {
      const d = data.lastSession?.date;
      if (d) {
        if (!referenceDate || d > referenceDate) {
          referenceDate = d;
        }
      }
    }

    let totalPresentReferenceDate = 0;
    let registeredUnitsCount = 0;
    let pendingUnitsCount = 0;
    let sumOfAverages = 0;
    
    const unitStats = unitDataList.map(({ unit, data }) => {
      sumOfAverages += data.monthlyAverage;
      
      let isRegistered = false;
      let referenceTotal: number | null = null;

      if (referenceDate && data.lastSession?.date === referenceDate) {
        isRegistered = true;
        referenceTotal = data.lastSession.total;
        totalPresentReferenceDate += referenceTotal;
        registeredUnitsCount++;
      } else {
        pendingUnitsCount++;
      }
      
      return {
        unitId: unit.id,
        name: unit.name,
        // Usamos referenceTotal para o total dessa data específica. Se pendente, é nulo.
        referenceTotal,
        // Mantemos o último total real para fins de histórico se necessário
        lastSessionTotal: data.lastSession?.total || 0,
        lastRegisteredDate: data.lastSession?.date || null,
        monthlyAverage: data.monthlyAverage,
        isRegistered
      };
    });

    const unitsWithAverage = unitDataList.filter(u => u.data.monthlyAverage > 0).length;
    const averageOfAverages = unitsWithAverage > 0 ? Math.round(sumOfAverages / unitsWithAverage) : 0;

    return {
      referenceDate,
      totalReferenceDate: totalPresentReferenceDate,
      registeredUnitsCount,
      pendingUnitsCount,
      isIncomplete: pendingUnitsCount > 0,
      stakeAverage: averageOfAverages,
      unitStats: unitStats.sort((a, b) => b.monthlyAverage - a.monthlyAverage)
    };
  }
}
