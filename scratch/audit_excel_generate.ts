import fs from 'fs';
import path from 'path';
import * as ExcelJS from 'exceljs';
import { buildUnitReportExcelWorkbook } from '../lib/export/excel/generator';
import { getExcelUnitReportData } from '../lib/export/excel/preparers';
import { Member, AttendanceSession, AttendanceRecord } from '../lib/types';
import { getUnitReportData, getOrganizationReportData } from '../lib/export/reports/unit-report';

const OUTPUT_DIR = path.join(__dirname, 'test_excels');
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

function createMockMember(
  id: string,
  name: string,
  gender: 'M' | 'F' = 'M',
  birthDate: string = '1985-05-15',
  org: string = 'Quórum de Élderes',
  isFriend: boolean = false,
  participates: boolean = true
): Member {
  return {
    id,
    unitId: 'unit-audit',
    fullName: name,
    gender,
    birthDate,
    participatesInAttendance: participates,
    isFriendOfChurch: isFriend,
    phone: '(11) 98765-4321',
    createdAt: '2025-01-01',
    updatedAt: '2026-01-01',
  } as unknown as Member;
}

// -------------------------------------------------------------
// CENÁRIO 1: COMPLETO (12 REUNIÕES, 75 MEMBROS, NOVO CONVERSO)
// -------------------------------------------------------------
function getScenario1() {
  const members: Member[] = [];
  const orgs = [
    { name: 'Primária', count: 10, gender: 'M' as const, birth: '2016-01-01' },
    { name: 'Moças', count: 8, gender: 'F' as const, birth: '2009-01-01' },
    { name: 'Quóruns do Sacerdócio Aarônico', count: 8, gender: 'M' as const, birth: '2009-01-01' },
    { name: 'Sociedade de Socorro', count: 20, gender: 'F' as const, birth: '1980-01-01' },
    { name: 'Quórum de Élderes', count: 25, gender: 'M' as const, birth: '1980-01-01' },
    { name: 'Sem organização identificada', count: 4, gender: 'M' as const, birth: '1970-01-01' },
  ];

  let idCounter = 1;
  for (const org of orgs) {
    for (let i = 0; i < org.count; i++) {
      members.push(createMockMember(`m_${idCounter}`, `Membro ${idCounter} (${org.name})`, org.gender, org.birth, org.name));
      idCounter++;
    }
  }

  const pStats: Record<string, string[]> = {
    'Alta constância': members.slice(0, 35).map(m => m.id),
    'Constância variável': members.slice(35, 55).map(m => m.id),
    'Baixa constância': members.slice(55, 68).map(m => m.id),
    'Sem participação recente': members.slice(68, 75).map(m => m.id),
  };

  const memberStats: Record<string, any> = {};
  for (const m of members) {
    let present = 10;
    if (pStats['Constância variável'].includes(m.id)) present = 6;
    if (pStats['Baixa constância'].includes(m.id)) present = 2;
    if (pStats['Sem participação recente'].includes(m.id)) present = 0;
    memberStats[m.id] = { presentCount: present, totalEligible: 12 };
  }

  const analytics: any = {
    summary: { avg: 48, unique: 68, count: 12, avgDiff: 3 },
    quality: { completed: 12, totalSessions: 12, noMeeting: 0, notRecorded: 0 },
    distribution: {
      presencesCountArr: [
        { count: 12, members: 15 },
        { count: 10, members: 20 },
        { count: 6, members: 20 },
        { count: 2, members: 13 },
        { count: 0, members: 7 }
      ]
    },
    evolutionChart: [
      { label: '05/01', total: 45, membros: 42, amigos: 3, transmissao: 0 },
      { label: '12/01', total: 52, membros: 48, amigos: 4, transmissao: 0 },
      { label: '19/01', total: 47, membros: 45, amigos: 2, transmissao: 0 },
      { label: '26/01', total: 50, membros: 46, amigos: 4, transmissao: 0 },
      { label: '02/02', total: 49, membros: 47, amigos: 2, transmissao: 0 },
      { label: '09/02', total: 54, membros: 50, amigos: 4, transmissao: 0 },
      { label: '16/02', total: 43, membros: 40, amigos: 3, transmissao: 0 },
      { label: '23/02', total: 48, membros: 45, amigos: 3, transmissao: 0 },
      { label: '02/03', total: 51, membros: 48, amigos: 3, transmissao: 0 },
      { label: '09/03', total: 46, membros: 44, amigos: 2, transmissao: 0 },
      { label: '16/03', total: 53, membros: 49, amigos: 4, transmissao: 0 },
      { label: '23/03', total: 48, membros: 45, amigos: 3, transmissao: 0 }
    ],
    groupAttendance: {
      orgAverages: [
        { originalName: 'Primária', avg: 8.5, memberIds: members.slice(0, 10).map(m => m.id) },
        { originalName: 'Moças', avg: 6.2, memberIds: members.slice(10, 18).map(m => m.id) },
        { originalName: 'Quóruns do Sacerdócio Aarônico', avg: 5.8, memberIds: members.slice(18, 26).map(m => m.id) },
        { originalName: 'Sociedade de Socorro', avg: 14.1, memberIds: members.slice(26, 46).map(m => m.id) },
        { originalName: 'Quórum de Élderes', avg: 16.0, memberIds: members.slice(46, 71).map(m => m.id) },
      ]
    },
    retention: {
      participationStats: pStats,
      memberStats,
      membersWithoutBase: 0,
      totalClassified: 75
    },
    alerts: {
      dropMembers: members.slice(55, 63),
      absent4PlusMembers: members.slice(68, 75),
      returnedMembers: members.slice(35, 39)
    },
    consolidatedResults: [
      '2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26',
      '2026-02-02', '2026-02-09', '2026-02-16', '2026-02-23',
      '2026-03-02', '2026-03-09', '2026-03-16', '2026-03-23'
    ].map((date, idx) => ({
      date,
      count: 45 + (idx % 7),
      members: Object.fromEntries(members.map((m, mIdx) => [m.id, { present: mIdx < (35 + (idx % 15)) }]))
    }))
  };

  const sessions: AttendanceSession[] = analytics.consolidatedResults.map((r: any, idx: number) => ({
    id: `sess_${idx + 1}`,
    unitId: 'unit-audit',
    sessionDate: `${r.date}T10:00:00Z`,
    status: 'completed',
    numericCount: r.count,
    onlineCount: 0,
    visitorsCount: 3,
    type: 'sacramental'
  })) as unknown as AttendanceSession[];

  const records: AttendanceRecord[] = [];
  for (const s of sessions) {
    const cResult = analytics.consolidatedResults.find((c: any) => c.date === s.sessionDate.split('T')[0]);
    if (cResult) {
      for (const m of members) {
        records.push({
          id: `rec_${s.id}_${m.id}`,
          sessionId: s.id,
          memberId: m.id,
          present: cResult.members[m.id]?.present ?? false,
          markedByRole: 'secretario'
        } as unknown as AttendanceRecord);
      }
    }
  }

  const retention = {
    retentionRate: 75,
    activeCount: 3,
    inactiveCount: 1,
    totalBaptized: 4,
    periodLabel: '01/01/2025 a 31/12/2025',
    criteria: 'Pelo menos 1 presença nas últimas 12 reuniões sacramentais',
    consideredMeetings: { count: 12 },
    nominalList: [
      { memberId: 'm_1', fullName: 'Lucas Silveira (Recente)', baptismDate: '2025-04-12', isActive: true, attendedMeetingsCount: 9, lastPresenceDate: '2026-03-23' },
      { memberId: 'm_2', fullName: 'Marina Santos (Recente)', baptismDate: '2025-06-20', isActive: true, attendedMeetingsCount: 8, lastPresenceDate: '2026-03-16' },
      { memberId: 'm_3', fullName: 'Gabriel Souza (Recente)', baptismDate: '2025-09-05', isActive: true, attendedMeetingsCount: 6, lastPresenceDate: '2026-03-02' },
      { memberId: 'm_4', fullName: 'Beatriz Lima (Recente)', baptismDate: '2025-11-15', isActive: false, attendedMeetingsCount: 0, lastPresenceDate: null },
    ],
    monthlyCohorts: [
      { monthName: 'Abril/2025', totalBaptized: 1, activeCount: 1, inactiveCount: 0, retentionRate: 100 },
      { monthName: 'Junho/2025', totalBaptized: 1, activeCount: 1, inactiveCount: 0, retentionRate: 100 },
      { monthName: 'Setembro/2025', totalBaptized: 1, activeCount: 1, inactiveCount: 0, retentionRate: 100 },
      { monthName: 'Novembro/2025', totalBaptized: 1, activeCount: 0, inactiveCount: 1, retentionRate: 0 },
    ]
  };

  return { unitName: 'Ala Esperança', periodLabel: '1º Trimestre de 2026', analytics, members, sessions, records, retention };
}

// -------------------------------------------------------------
// CENÁRIO 2: PERÍODO PARCIAL (4 REUNIÕES, BAIXA FREQUÊNCIA)
// -------------------------------------------------------------
function getScenario2() {
  const sc1 = getScenario1();
  const members = sc1.members.slice(0, 30);
  const analytics: any = {
    summary: { avg: 18, unique: 22, count: 4, avgDiff: null },
    quality: { completed: 4, totalSessions: 4, noMeeting: 0, notRecorded: 0 },
    distribution: {
      presencesCountArr: [
        { count: 4, members: 8 },
        { count: 3, members: 6 },
        { count: 2, members: 4 },
        { count: 1, members: 4 },
        { count: 0, members: 8 }
      ]
    },
    evolutionChart: [
      { label: '05/01', total: 16, membros: 14, amigos: 2, transmissao: 0 },
      { label: '12/01', total: 19, membros: 18, amigos: 1, transmissao: 0 },
      { label: '19/01', total: 17, membros: 15, amigos: 2, transmissao: 0 },
      { label: '26/01', total: 20, membros: 18, amigos: 2, transmissao: 0 }
    ],
    groupAttendance: {
      orgAverages: [
        { originalName: 'Sociedade de Socorro', avg: 8.0, memberIds: members.slice(0, 15).map(m => m.id) },
        { originalName: 'Quórum de Élderes', avg: 10.0, memberIds: members.slice(15, 30).map(m => m.id) },
      ]
    },
    retention: {
      participationStats: {
        'Alta constância': members.slice(0, 8).map(m => m.id),
        'Constância variável': members.slice(8, 14).map(m => m.id),
        'Baixa constância': members.slice(14, 22).map(m => m.id),
        'Sem participação recente': members.slice(22, 30).map(m => m.id),
      },
      memberStats: Object.fromEntries(members.map(m => [m.id, { presentCount: 2, totalEligible: 4 }])),
      membersWithoutBase: 0,
      totalClassified: 30
    },
    alerts: { dropMembers: [], absent4PlusMembers: [], returnedMembers: [] },
    consolidatedResults: [
      { date: '2026-01-05', count: 16, members: Object.fromEntries(members.map((m, idx) => [m.id, { present: idx < 16 }])) },
      { date: '2026-01-12', count: 19, members: Object.fromEntries(members.map((m, idx) => [m.id, { present: idx < 19 }])) },
      { date: '2026-01-19', count: 17, members: Object.fromEntries(members.map((m, idx) => [m.id, { present: idx < 17 }])) },
      { date: '2026-01-26', count: 20, members: Object.fromEntries(members.map((m, idx) => [m.id, { present: idx < 20 }])) }
    ]
  };

  const sessions = analytics.consolidatedResults.map((r: any, idx: number) => ({
    id: `sess_${idx + 1}`,
    unitId: 'unit-audit',
    sessionDate: `${r.date}T10:00:00Z`,
    status: 'completed',
    numericCount: r.count,
    onlineCount: 0,
    visitorsCount: 2,
    type: 'sacramental'
  })) as unknown as AttendanceSession[];

  const records: AttendanceRecord[] = [];
  for (const s of sessions) {
    const cResult = analytics.consolidatedResults.find((c: any) => c.date === s.sessionDate.split('T')[0]);
    if (cResult) {
      for (const m of members) {
        records.push({
          id: `rec_${s.id}_${m.id}`,
          sessionId: s.id,
          memberId: m.id,
          present: cResult.members[m.id]?.present ?? false
        } as unknown as AttendanceRecord);
      }
    }
  }

  return { unitName: 'Ramo Primavera', periodLabel: 'Janeiro de 2026', analytics, members, sessions, records, retention: undefined };
}

// -------------------------------------------------------------
// CENÁRIO 3: SEM REUNIÕES (0 SESSÕES)
// -------------------------------------------------------------
function getScenario3() {
  const members = [
    createMockMember('m_1', 'João Pereira', 'M'),
    createMockMember('m_2', 'Maria Oliveira', 'F')
  ];

  const analytics: any = {
    summary: { avg: 0, unique: 0, count: 0, avgDiff: null },
    quality: { completed: 0, totalSessions: 0, noMeeting: 0, notRecorded: 0 },
    distribution: { presencesCountArr: [] },
    evolutionChart: [],
    groupAttendance: { orgAverages: [] },
    retention: {
      participationStats: { 'Alta constância': [], 'Constância variável': [], 'Baixa constância': [], 'Sem participação recente': [] },
      memberStats: {},
      membersWithoutBase: 2,
      totalClassified: 0
    },
    alerts: { dropMembers: [], absent4PlusMembers: [], returnedMembers: [] },
    consolidatedResults: []
  };

  return { unitName: 'Ala Sem Reuniões', periodLabel: 'Período Futuro 2027', analytics, members, sessions: [], records: [], retention: undefined };
}

// -------------------------------------------------------------
// CENÁRIO 4: GRUPOS VINCULADOS / MEMBROS SEM ORGANIZAÇÃO
// -------------------------------------------------------------
function getScenario4() {
  const members = [
    createMockMember('m_1', 'Membro Sem Org 1', 'M', '1990-01-01', 'Sem organização identificada'),
    createMockMember('m_2', 'Membro Sem Org 2', 'F', '1992-01-01', 'Sem organização identificada'),
    createMockMember('m_3', 'Membro Grupo Especial', 'M', '1985-01-01', 'Grupo Vinculado Alpha'),
    createMockMember('m_4', 'Membro Regular', 'F', '1988-01-01', 'Sociedade de Socorro')
  ];

  const analytics: any = {
    summary: { avg: 2, unique: 3, count: 2, avgDiff: null },
    quality: { completed: 2, totalSessions: 2, noMeeting: 0, notRecorded: 0 },
    distribution: { presencesCountArr: [{ count: 2, members: 2 }, { count: 1, members: 1 }] },
    evolutionChart: [{ label: '01/03', total: 2 }, { label: '08/03', total: 2 }],
    groupAttendance: {
      orgAverages: [
        { originalName: 'Sem organização identificada', avg: 1.0, memberIds: ['m_1', 'm_2'] },
        { originalName: 'Sociedade de Socorro', avg: 1.0, memberIds: ['m_4'] }
      ]
    },
    retention: {
      participationStats: { 'Alta constância': ['m_4'], 'Constância variável': ['m_1'], 'Baixa constância': [], 'Sem participação recente': ['m_2', 'm_3'] },
      memberStats: { m_1: { presentCount: 1, totalEligible: 2 }, m_2: { presentCount: 0, totalEligible: 2 }, m_3: { presentCount: 0, totalEligible: 2 }, m_4: { presentCount: 2, totalEligible: 2 } },
      membersWithoutBase: 0,
      totalClassified: 4
    },
    alerts: { dropMembers: [], absent4PlusMembers: [], returnedMembers: [] },
    consolidatedResults: [
      { date: '2026-03-01', count: 2, members: { m_1: { present: true }, m_2: { present: false }, m_3: { present: false }, m_4: { present: true } } },
      { date: '2026-03-08', count: 2, members: { m_1: { present: false }, m_2: { present: false }, m_3: { present: false }, m_4: { present: true } } }
    ]
  };

  const sessions = analytics.consolidatedResults.map((r: any, idx: number) => ({
    id: `sess_${idx + 1}`,
    unitId: 'unit-audit',
    sessionDate: `${r.date}T10:00:00Z`,
    status: 'completed',
    numericCount: r.count,
    type: 'sacramental'
  })) as unknown as AttendanceSession[];

  const records: AttendanceRecord[] = [];
  for (const s of sessions) {
    const cResult = analytics.consolidatedResults.find((c: any) => c.date === s.sessionDate.split('T')[0]);
    if (cResult) {
      for (const m of members) {
        records.push({
          id: `rec_${s.id}_${m.id}`,
          sessionId: s.id,
          memberId: m.id,
          present: cResult.members[m.id]?.present ?? false
        } as unknown as AttendanceRecord);
      }
    }
  }

  return { unitName: 'Ala Grupo Vinculado', periodLabel: 'Março de 2026', analytics, members, sessions, records, retention: undefined };
}

// -------------------------------------------------------------
// CENÁRIO 5: LISTAS EXTENSAS (120 MEMBROS)
// -------------------------------------------------------------
function getScenario5() {
  const members: Member[] = [];
  for (let i = 1; i <= 120; i++) {
    members.push(createMockMember(`m_${i}`, `Membro Extenso Número ${i}`, i % 2 === 0 ? 'M' : 'F', '1980-01-01', i % 3 === 0 ? 'Quórum de Élderes' : 'Sociedade de Socorro'));
  }

  const analytics: any = {
    summary: { avg: 85, unique: 110, count: 8, avgDiff: 5 },
    quality: { completed: 8, totalSessions: 8, noMeeting: 0, notRecorded: 0 },
    distribution: { presencesCountArr: [{ count: 8, members: 40 }, { count: 6, members: 30 }, { count: 4, members: 20 }, { count: 2, members: 20 }, { count: 0, members: 10 }] },
    evolutionChart: Array.from({ length: 8 }).map((_, idx) => ({ label: `Semana ${idx + 1}`, total: 80 + (idx % 10) })),
    groupAttendance: {
      orgAverages: [
        { originalName: 'Sociedade de Socorro', avg: 50.0, memberIds: members.filter(m => m.gender === 'F').map(m => m.id) },
        { originalName: 'Quórum de Élderes', avg: 35.0, memberIds: members.filter(m => m.gender === 'M').map(m => m.id) }
      ]
    },
    retention: {
      participationStats: {
        'Alta constância': members.slice(0, 40).map(m => m.id),
        'Constância variável': members.slice(40, 70).map(m => m.id),
        'Baixa constância': members.slice(70, 110).map(m => m.id),
        'Sem participação recente': members.slice(110, 120).map(m => m.id),
      },
      memberStats: Object.fromEntries(members.map(m => [m.id, { presentCount: 5, totalEligible: 8 }])),
      membersWithoutBase: 0,
      totalClassified: 120
    },
    alerts: { dropMembers: [], absent4PlusMembers: [], returnedMembers: [] },
    consolidatedResults: Array.from({ length: 8 }).map((_, idx) => ({
      date: `2026-02-0${idx + 1}`,
      count: 85,
      members: Object.fromEntries(members.map((m, mIdx) => [m.id, { present: mIdx < 85 }]))
    }))
  };

  const sessions = analytics.consolidatedResults.map((r: any, idx: number) => ({
    id: `sess_${idx + 1}`,
    unitId: 'unit-audit',
    sessionDate: `${r.date}T10:00:00Z`,
    status: 'completed',
    numericCount: r.count,
    type: 'sacramental'
  })) as unknown as AttendanceSession[];

  const records: AttendanceRecord[] = [];
  for (const s of sessions) {
    const cResult = analytics.consolidatedResults.find((c: any) => c.date === s.sessionDate.split('T')[0]);
    if (cResult) {
      for (const m of members) {
        records.push({
          id: `rec_${s.id}_${m.id}`,
          sessionId: s.id,
          memberId: m.id,
          present: cResult.members[m.id]?.present ?? false
        } as unknown as AttendanceRecord);
      }
    }
  }

  return { unitName: 'Estaca Grande / Ala Central', periodLabel: 'Fevereiro-Março 2026', analytics, members, sessions, records, retention: undefined };
}

// -------------------------------------------------------------
// CENÁRIO 6: NOMES DUPLICADOS E CARACTERES ESPECIAIS / ACENTOS
// -------------------------------------------------------------
function getScenario6() {
  const members = [
    createMockMember('m_1', 'João de Alencar Ferreira', 'M'),
    createMockMember('m_2', 'João de Alencar Ferreira', 'M'), // Homônimo perfeito
    createMockMember('m_3', "D'Ávila O'Connor Müller-Schmidt", 'F'), // Aspas, trema, apóstrofo
    createMockMember('m_4', 'Ana Lúcia Conceição & Irmãos <VIP>', 'F'), // &, <>, acentos
    createMockMember('m_5', '=SUM(1+1) Injeção de Fórmula', 'M') // Risco de fórmula injection!
  ];

  const analytics: any = {
    summary: { avg: 4, unique: 5, count: 2, avgDiff: null },
    quality: { completed: 2, totalSessions: 2, noMeeting: 0, notRecorded: 0 },
    distribution: { presencesCountArr: [{ count: 2, members: 3 }, { count: 1, members: 2 }] },
    evolutionChart: [{ label: '01/01', total: 4 }, { label: '08/01', total: 4 }],
    groupAttendance: {
      orgAverages: [
        { originalName: 'Quórum de Élderes', avg: 2.0, memberIds: ['m_1', 'm_2', 'm_5'] },
        { originalName: 'Sociedade de Socorro', avg: 2.0, memberIds: ['m_3', 'm_4'] }
      ]
    },
    retention: {
      participationStats: { 'Alta constância': ['m_1', 'm_2'], 'Constância variável': ['m_3', 'm_4'], 'Baixa constância': ['m_5'], 'Sem participação recente': [] },
      memberStats: Object.fromEntries(members.map(m => [m.id, { presentCount: 1, totalEligible: 2 }])),
      membersWithoutBase: 0,
      totalClassified: 5
    },
    alerts: { dropMembers: [], absent4PlusMembers: [], returnedMembers: [] },
    consolidatedResults: [
      { date: '2026-01-01', count: 4, members: { m_1: { present: true }, m_2: { present: true }, m_3: { present: true }, m_4: { present: true }, m_5: { present: false } } },
      { date: '2026-01-08', count: 4, members: { m_1: { present: true }, m_2: { present: false }, m_3: { present: true }, m_4: { present: false }, m_5: { present: true } } }
    ]
  };

  const sessions = analytics.consolidatedResults.map((r: any, idx: number) => ({
    id: `sess_${idx + 1}`,
    unitId: 'unit-audit',
    sessionDate: `${r.date}T10:00:00Z`,
    status: 'completed',
    numericCount: r.count,
    type: 'sacramental'
  })) as unknown as AttendanceSession[];

  const records: AttendanceRecord[] = [];
  for (const s of sessions) {
    const cResult = analytics.consolidatedResults.find((c: any) => c.date === s.sessionDate.split('T')[0]);
    if (cResult) {
      for (const m of members) {
        records.push({
          id: `rec_${s.id}_${m.id}`,
          sessionId: s.id,
          memberId: m.id,
          present: cResult.members[m.id]?.present ?? false
        } as unknown as AttendanceRecord);
      }
    }
  }

  return { unitName: 'Ala Caracteres & Acentos', periodLabel: 'Janeiro Especial', analytics, members, sessions, records, retention: undefined };
}

// -------------------------------------------------------------
// EXECUÇÃO E AUDITORIA
// -------------------------------------------------------------
async function run() {
  console.log('Iniciando geração dos cenários de teste Excel...');

  const scenarios = [
    { name: 'cenario_1_completo', data: getScenario1() },
    { name: 'cenario_2_parcial', data: getScenario2() },
    { name: 'cenario_3_vazio', data: getScenario3() },
    { name: 'cenario_4_grupo_sem_org', data: getScenario4() },
    { name: 'cenario_5_listas_extensas', data: getScenario5() },
    { name: 'cenario_6_especiais_homonimos', data: getScenario6() },
  ];

  for (const sc of scenarios) {
    const { unitName, periodLabel, analytics, members, sessions, records, retention } = sc.data;
    const excelReportData = getExcelUnitReportData(unitName, periodLabel, analytics, members, sessions, records, retention);
    const wb = await buildUnitReportExcelWorkbook(excelReportData);
    
    const filePath = path.join(OUTPUT_DIR, `${sc.name}.xlsx`);
    await wb.xlsx.writeFile(filePath);
    const stats = fs.statSync(filePath);
    console.log(`[OK] ${sc.name}.xlsx (${stats.size} bytes, ${wb.worksheets.length} abas)`);
  }

  console.log('Todos os arquivos XLSX foram gerados com sucesso!');
}

run().catch(err => {
  console.error('Erro na geração dos arquivos Excel:', err);
  process.exit(1);
});
