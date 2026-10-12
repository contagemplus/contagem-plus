import { describe, it } from 'node:test';
import assert from 'node:assert';
import { generateAttendancePdf } from '../attendance-pdf';
import { generateAttendanceExcel } from '../attendance-excel';
import { AttendanceReportData } from '../attendance-report-data';
import ExcelJS from 'exceljs';

const mockReportData: AttendanceReportData = {
  meeting: {
    id: 'session-123',
    unitId: 'unit-abc',
    date: '2026-10-11',
    status: 'completed'
  },
  participation: {
    total: 125,
    membersPresent: 110,
    visitors: 10,
    online: 5,
    membersAbsent: 90,
    rosterSize: 200,
    rosterPresenceRate: 55.0
  },
  recentTrend: {
    history: [
      { id: 's1', date: '2026-09-13', total: 112, membersPresent: 100, visitors: 8, online: 4 },
      { id: 's2', date: '2026-09-20', total: 118, membersPresent: 105, visitors: 9, online: 4 },
      { id: 's3', date: '2026-09-27', total: 120, membersPresent: 107, visitors: 7, online: 6 },
      { id: 's4', date: '2026-10-04', total: 121, membersPresent: 108, visitors: 8, online: 5 },
      { id: 's5', date: '2026-10-11', total: 125, membersPresent: 110, visitors: 10, online: 5 }
    ],
    previousMeetingTotal: 121,
    differenceVsPrevious: 4,
    averagePrevious4: 118,
    averagePreviousCount: 4
  },
  organizationBreakdown: [
    { organization: 'Sociedade de Socorro', rosterCount: 70, presentCount: 45 },
    { organization: 'Quórum de élderes', rosterCount: 65, presentCount: 38 },
    { organization: 'Primária', rosterCount: 35, presentCount: 22 },
    { organization: 'Moças', rosterCount: 15, presentCount: 10 },
    { organization: 'Quóruns do Sacerdócio Aarônico', rosterCount: 15, presentCount: 8 }
  ],
  movement: {
    presentBoth: 102,
    presentPreviousOnly: 6,
    presentCurrentOnly: 8,
    addedToRoster: 1,
    removedFromRoster: 0,
    comparableRosterCount: 199
  },
  followUp: {
    returnedThisMeeting: [
      { id: 'm-ret1', name: 'Carlos Eduardo Oliveira', organization: 'Quórum de élderes', context: 'Retornou após 5 ausências consecutivas', lastPresence: '2026-08-30', phone: '11988887777' }
    ],
    noRecentPresence: [
      { id: 'm-abs1', name: 'Mariana Silva Santos', organization: 'Sociedade de Socorro', context: '4 reuniões consecutivas sem presença', lastPresence: '2026-09-06', phone: '11977776666' }
    ],
    dropRecent: [
      { id: 'm-drop1', name: 'Roberto Almeida Lima', organization: 'Quórum de élderes', context: '4/4 anteriormente • 1/4 recentemente', lastPresence: '2026-09-27', phone: '11966665555' }
    ]
  },
  newMembers: {
    inRoster: 2,
    present: 2,
    people: [
      { id: 'nm1', name: 'Gabriel Souza', organization: 'Quórum de élderes', phone: '11955554444' }
    ]
  },
  friendsOfChurch: {
    presentCount: 2,
    people: [
      { id: 'fc1', name: 'Ana Beatriz Souza', organization: 'Sociedade de Socorro', phone: '11944443333', howMet: 'Amiga da família Oliveira' }
    ]
  },
  manualComparison: {
    physicalNominalCount: 120,
    manualCount: 125,
    difference: 5,
    differencePercentage: 4.16
  },
  notes: 'Reunião sacramental com conferência de ala. Excelente espírito e participação.',
  nominalList: {
    members: [
      { id: 'm1', name: 'Carlos Eduardo Oliveira', organization: 'Quórum de élderes', present: true, phone: '11988887777' },
      { id: 'm2', name: 'Mariana Silva Santos', organization: 'Sociedade de Socorro', present: false, phone: '11977776666' },
      { id: 'm3', name: 'Roberto Almeida Lima', organization: 'Quórum de élderes', present: true, phone: '11966665555' }
    ],
    friendsOfChurch: [
      { id: 'fc1', name: 'Ana Beatriz Souza', organization: 'Sociedade de Socorro', phone: '11944443333', howMet: 'Amiga da família Oliveira' }
    ]
  },
  dataQuality: {
    undefinedOrganizationCount: 0,
    rosterCount: 200,
    completedSessionsAnalyzed: 5
  }
};

describe('Attendance Export Generation Integrity', () => {
  it('should generate a valid PDF with editorial layout without throwing', () => {
    const doc = generateAttendancePdf(mockReportData, {
      includeNominalList: true,
      includeDetailedFollowUp: true,
      includePhone: true,
      includeNotes: true
    }, 'Ala Parque das Nações');

    assert.ok(doc, 'jsPDF instance must be returned');
    const pageCount = (doc as any).internal.getNumberOfPages();
    assert.ok(pageCount >= 2, `PDF must have at least 2 pages with nominal list, got ${pageCount}`);
  });

  it('should generate a valid Excel workbook with 5 worksheets and correct formulas', async () => {
    const buffer = await generateAttendanceExcel(mockReportData, {
      includeNominalList: true,
      includePhone: true,
      includeNotes: true
    }, 'Ala Parque das Nações');

    assert.ok(buffer, 'Buffer must be returned');
    assert.ok(buffer.byteLength > 1000, `Buffer must have reasonable size, got ${buffer.byteLength}`);

    // Parse back the generated Excel workbook using ExcelJS to verify structure
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as any);

    const sheetNames = workbook.worksheets.map(ws => ws.name);
    assert.ok(sheetNames.includes('Resumo Executivo'), 'Must include Resumo Executivo');
    assert.ok(sheetNames.includes('Presentes'), 'Must include Presentes');
    assert.ok(sheetNames.includes('Ausentes'), 'Must include Ausentes');
    assert.ok(sheetNames.includes('Acompanhamento da Unidade'), 'Must include Acompanhamento da Unidade');
    assert.ok(sheetNames.includes('Amigos da Igreja'), 'Must include Amigos da Igreja');

    // Verify Resumo sheet content
    const wsResumo = workbook.getWorksheet('Resumo Executivo');
    assert.ok(wsResumo, 'Resumo Executivo worksheet must exist');
    assert.strictEqual(wsResumo.getCell('A1').value, 'CONTAGEM+');
    assert.strictEqual(wsResumo.views[0].showGridLines, true, 'Gridlines must be preserved');

    // Verify Presentes sheet content and SUBTOTAL formula
    const wsPresentes = workbook.getWorksheet('Presentes');
    assert.ok(wsPresentes, 'Presentes worksheet must exist');
    const countFormula = wsPresentes.getCell('A3').value;
    assert.ok(countFormula !== null && typeof countFormula === 'object' && 'formula' in countFormula, 'Cell A3 must have dynamic formula');

    // Verify Ausentes sheet content
    const wsAusentes = workbook.getWorksheet('Ausentes');
    assert.ok(wsAusentes, 'Ausentes worksheet must exist');
    assert.strictEqual(wsAusentes.views[0].state, 'frozen', 'Must have frozen pane');
  });

  it('should respect privacy: when phone is not included, phone column must be omitted', async () => {
    const buffer = await generateAttendanceExcel(mockReportData, {
      includeNominalList: true,
      includePhone: false,
      includeNotes: false
    }, 'Ala Parque das Nações');

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as any);

    const wsPresentes = workbook.getWorksheet('Presentes');
    assert.ok(wsPresentes);
    const headers = wsPresentes.getRow(4).values as any[];
    assert.ok(!headers.includes('Telefone'), 'Headers must not include Telefone when includePhone is false');
  });
});
