import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getUnitAnalytics } from '../../analytics/unit-metrics';
import { getExcelUnitReportData } from '../excel/preparers';
import { getOrganizationReportData } from '../reports/unit-report';
import { AttendanceRecord, AttendanceSession, Member, UnitGroup } from '../../types';

describe('Relatórios consolidados da unidade', () => {
  it('Ala + grupo no mesmo domingo geram uma presença e uma coluna', () => {
    const member: Member = {
      id: 'm-consolidated',
      unitId: 'u-report',
      fullName: 'Maria Consolidada',
      gender: 'F',
      birthYear: 1990,
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      isFriendOfChurch: false,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };
    const group: UnitGroup = {
      id: 'g-report',
      responsibleUnitId: 'u-report',
      name: 'Grupo Relatório',
      dayOfWeek: 'Domingo',
      time: '18:00',
      location: '',
      status: 'active',
      createdAt: '',
      updatedAt: '',
    };
    const sessions: AttendanceSession[] = [
      {
        id: 's-main-report', unitId: 'u-report', sessionDate: '2026-09-06',
        visitorsCount: 0, onlineCount: 0, status: 'completed',
        rosterSnapshot: [member.id], createdAt: '', updatedAt: '',
      },
      {
        id: 's-group-report', unitId: 'u-report', groupId: group.id,
        sessionDate: '2026-09-06', visitorsCount: 0, onlineCount: 0,
        status: 'completed', rosterSnapshot: [member.id], createdAt: '', updatedAt: '',
      },
    ];
    const records: AttendanceRecord[] = sessions.map((session, index) => ({
      id: `r-${index}`,
      sessionId: session.id,
      memberId: member.id,
      present: true,
      memberNameSnapshot: member.fullName,
      attendanceGroupSnapshot: 'Sociedade de Socorro',
    }));
    const analytics = getUnitAnalytics(
      sessions,
      null,
      sessions,
      'u-report',
      new Date('2026-09-01T00:00:00.000Z'),
      new Date('2026-09-30T23:59:59.000Z'),
      sessionId => records.filter(record => record.sessionId === sessionId),
      [member],
      [group],
      'Ala Relatório'
    );

    const excel = getExcelUnitReportData(
      'Ala Relatório', 'Setembro', analytics, [member], sessions, records
    );
    const excelMember = excel.attendanceHistory.records.find(item => item.name === member.fullName);
    assert.strictEqual(excel.attendanceHistory.dates.length, 1);
    assert.strictEqual(excelMember?.total, '1/1');
    assert.strictEqual(excelMember?.percentage, 1);

    const organization = getOrganizationReportData(
      'Sociedade de Socorro', 'Setembro', analytics, [member], sessions, records
    );
    assert.ok(organization);
    assert.strictEqual(organization.history.dates.length, 1);
    assert.strictEqual(organization.history.records[0].total, '1/1');
    assert.strictEqual(organization.maxAttendance?.value, 1);
  });
});
