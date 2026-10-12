import React from 'react';
import fs from 'fs';
import path from 'path';
import { pdf } from '@react-pdf/renderer';
import { ExecutiveReportPdf } from '../lib/export/pdf/templates/executive-report';
import { UnitReportPdf } from '../lib/export/pdf/templates/unit-report';
import { OrganizationReportPdf } from '../lib/export/pdf/templates/organization-report';
import { getExecutiveReportData } from '../lib/export/reports/executive-report';
import { getUnitReportData, getOrganizationReportData } from '../lib/export/reports/unit-report';
import { Member, AttendanceSession, AttendanceRecord } from '../lib/types';

const OUTPUT_DIR = path.join(__dirname, 'test_pdfs');
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// Helper para criar membros fictícios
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
// CENÁRIO 1: PERÍODO COMPLETO COM DADOS RICOS
// -------------------------------------------------------------
function getScenario1Data() {
  const members: Member[] = [];
  // 50 membros distribuídos
  const orgs = [
    { name: 'Primária', count: 10, gender: 'M' as const, birth: '2016-01-01' },
    { name: 'Moças', count: 8, gender: 'F' as const, birth: '2009-01-01' },
    { name: 'Quóruns do Sacerdócio Aarônico', count: 8, gender: 'M' as const, birth: '2009-01-01' },
    { name: 'Sociedade de Socorro', count: 20, gender: 'F' as const, birth: '1980-01-01' },
    { name: 'Quórum de Élderes', count: 25, gender: 'M' as const, birth: '1980-01-01' },
    { name: 'Não definido', count: 4, gender: 'M' as const, birth: '1970-01-01' },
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

  const analytics = {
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
        { originalName: 'Primária', avg: 8.5, memberIds: members.filter(m => m.id.startsWith('m_') && parseInt(m.id.split('_')[1]) <= 10).map(m => m.id) },
        { originalName: 'Moças', avg: 6.2, memberIds: members.filter(m => m.id.startsWith('m_') && parseInt(m.id.split('_')[1]) > 10 && parseInt(m.id.split('_')[1]) <= 18).map(m => m.id) },
        { originalName: 'Quóruns do Sacerdócio Aarônico', avg: 5.8, memberIds: members.filter(m => m.id.startsWith('m_') && parseInt(m.id.split('_')[1]) > 18 && parseInt(m.id.split('_')[1]) <= 26).map(m => m.id) },
        { originalName: 'Sociedade de Socorro', avg: 14.1, memberIds: members.filter(m => m.id.startsWith('m_') && parseInt(m.id.split('_')[1]) > 26 && parseInt(m.id.split('_')[1]) <= 46).map(m => m.id) },
        { originalName: 'Quórum de Élderes', avg: 16.0, memberIds: members.filter(m => m.id.startsWith('m_') && parseInt(m.id.split('_')[1]) > 46 && parseInt(m.id.split('_')[1]) <= 71).map(m => m.id) },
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
    }
  } as any;

  const retentionData = {
    period: { startDate: '2025-01-01', endDate: '2025-12-31' },
    retentionRate: 75,
    activeCount: 3,
    totalBaptized: 4,
    inactiveCount: 1,
    criteria: 'Pelo menos 1 presença nas últimas 12 reuniões sacramentais',
    consideredMeetings: { count: 12 },
    nominalList: [
      { memberId: 'm_1', fullName: 'Membro Novo 1', baptismDate: '2025-03-10', isActive: true, lastPresenceDate: '2026-03-23' },
      { memberId: 'm_2', fullName: 'Membro Novo 2', baptismDate: '2025-05-15', isActive: true, lastPresenceDate: '2026-03-16' },
      { memberId: 'm_3', fullName: 'Membro Novo 3', baptismDate: '2025-08-20', isActive: true, lastPresenceDate: '2026-03-09' },
      { memberId: 'm_4', fullName: 'Membro Novo 4', baptismDate: '2025-11-05', isActive: false, lastPresenceDate: null },
    ]
  };

  return { members, analytics, retentionData };
}

// -------------------------------------------------------------
// CENÁRIO 2: PERÍODO PARCIALMENTE PREENCHIDO (2 reuniões)
// -------------------------------------------------------------
function getScenario2Data() {
  const members: Member[] = [
    createMockMember('m1', 'João Silva', 'M', '1980-01-01', 'Quórum de Élderes'),
    createMockMember('m2', 'Maria Santos', 'F', '1985-02-02', 'Sociedade de Socorro'),
    createMockMember('m3', 'Pedro Oliveira', 'M', '2010-03-03', 'Quóruns do Sacerdócio Aarônico'),
    createMockMember('m4', 'Ana Souza', 'F', '2012-04-04', 'Moças'),
    createMockMember('m5', 'Lucas Pereira', 'M', '2018-05-05', 'Primária'),
  ];

  const analytics = {
    summary: { avg: 25, unique: 30, count: 2, avgDiff: 0 },
    quality: { completed: 2, totalSessions: 4, noMeeting: 1, notRecorded: 1 },
    distribution: { presencesCountArr: [{ count: 2, members: 20 }, { count: 1, members: 10 }] },
    evolutionChart: [
      { label: '05/01', total: 24, membros: 22, amigos: 2, transmissao: 0 },
      { label: '12/01', total: 26, membros: 24, amigos: 2, transmissao: 0 }
    ],
    groupAttendance: {
      orgAverages: [
        { originalName: 'Quórum de Élderes', avg: 10, memberIds: ['m1'] },
        { originalName: 'Sociedade de Socorro', avg: 12, memberIds: ['m2'] }
      ]
    },
    retention: {
      participationStats: {
        'Alta constância': ['m1', 'm2'],
        'Constância variável': ['m3'],
        'Baixa constância': ['m4'],
        'Sem participação recente': ['m5']
      },
      memberStats: {
        m1: { presentCount: 2, totalEligible: 2 },
        m2: { presentCount: 2, totalEligible: 2 },
        m3: { presentCount: 1, totalEligible: 2 },
        m4: { presentCount: 0, totalEligible: 2 },
        m5: { presentCount: 0, totalEligible: 2 }
      },
      membersWithoutBase: 0,
      totalClassified: 5
    },
    alerts: {
      dropMembers: [],
      absent4PlusMembers: [],
      returnedMembers: []
    }
  } as any;

  return { members, analytics, retentionData: undefined };
}

// -------------------------------------------------------------
// CENÁRIO 3: PERÍODO SEM REGISTROS (0 reuniões)
// -------------------------------------------------------------
function getScenario3Data() {
  const members: Member[] = [
    createMockMember('m1', 'Carlos Mendes', 'M', '1985-01-01', 'Quórum de Élderes'),
    createMockMember('m2', 'Fernanda Lima', 'F', '1990-02-02', 'Sociedade de Socorro'),
  ];

  const analytics = {
    summary: { avg: 0, unique: 0, count: 0, avgDiff: 0 },
    quality: { completed: 0, totalSessions: 0, noMeeting: 0, notRecorded: 0 },
    distribution: { presencesCountArr: [] },
    evolutionChart: [],
    groupAttendance: {
      orgAverages: []
    },
    retention: {
      participationStats: {
        'Alta constância': [],
        'Constância variável': [],
        'Baixa constância': [],
        'Sem participação recente': []
      },
      memberStats: {},
      membersWithoutBase: 2,
      totalClassified: 0
    },
    alerts: {
      dropMembers: [],
      absent4PlusMembers: [],
      returnedMembers: []
    }
  } as any;

  return { members, analytics, retentionData: undefined };
}

// -------------------------------------------------------------
// CENÁRIO 4: UNIDADE COM GRUPO VINCULADO / SEM ORGANIZAÇÕES DEFINIDAS
// -------------------------------------------------------------
function getScenario4Data() {
  const members: Member[] = [
    createMockMember('g1', 'Antônio Ramo', 'M', '1975-01-01', 'Não definido'),
    createMockMember('g2', 'Beatriz Ramo', 'F', '1982-02-02', 'Não definido'),
    createMockMember('g3', 'Cláudio Ramo', 'M', '2010-03-03', 'Não definido'),
  ];

  const analytics = {
    summary: { avg: 15, unique: 18, count: 4, avgDiff: -2 },
    quality: { completed: 4, totalSessions: 4, noMeeting: 0, notRecorded: 0 },
    distribution: { presencesCountArr: [{ count: 4, members: 10 }, { count: 2, members: 5 }] },
    evolutionChart: [
      { label: '01/03', total: 14, membros: 14, amigos: 0, transmissao: 0 },
      { label: '08/03', total: 16, membros: 15, amigos: 1, transmissao: 0 },
      { label: '15/03', total: 15, membros: 14, amigos: 1, transmissao: 0 },
      { label: '22/03', total: 15, membros: 15, amigos: 0, transmissao: 0 }
    ],
    groupAttendance: {
      orgAverages: [
        { originalName: 'Sociedade de Socorro', avg: 6, memberIds: [] },
        { originalName: 'Quórum de Élderes', avg: 7, memberIds: [] }
      ]
    },
    retention: {
      participationStats: {
        'Alta constância': ['g1'],
        'Constância variável': ['g2'],
        'Baixa constância': ['g3'],
        'Sem participação recente': []
      },
      memberStats: {
        g1: { presentCount: 4, totalEligible: 4 },
        g2: { presentCount: 2, totalEligible: 4 },
        g3: { presentCount: 1, totalEligible: 4 }
      },
      membersWithoutBase: 0,
      totalClassified: 3
    },
    alerts: {
      dropMembers: ['g3'],
      absent4PlusMembers: [],
      returnedMembers: []
    }
  } as any;

  return { members, analytics, retentionData: undefined };
}

// -------------------------------------------------------------
// CENÁRIO 5: LISTAS EXTENSAS (MUITOS MEMBROS PARA TESTAR OVERFLOW)
// -------------------------------------------------------------
function getScenario5Data() {
  const members: Member[] = [];
  // 150 membros para testar limites
  for (let i = 1; i <= 150; i++) {
    members.push(createMockMember(`m_big_${i}`, `Membro Teste de Lista Extensa Número ${i}`, i % 2 === 0 ? 'M' : 'F', '1988-06-12', i % 2 === 0 ? 'Quórum de Élderes' : 'Sociedade de Socorro'));
  }

  const pStats: Record<string, string[]> = {
    'Alta constância': members.slice(0, 50).map(m => m.id),
    'Constância variável': members.slice(50, 90).map(m => m.id),
    'Baixa constância': members.slice(90, 125).map(m => m.id),
    'Sem participação recente': members.slice(125, 150).map(m => m.id),
  };

  const memberStats: Record<string, any> = {};
  for (const m of members) {
    memberStats[m.id] = { presentCount: 3, totalEligible: 4 };
  }

  const analytics = {
    summary: { avg: 95, unique: 130, count: 4, avgDiff: 10 },
    quality: { completed: 4, totalSessions: 4, noMeeting: 0, notRecorded: 0 },
    distribution: { presencesCountArr: [{ count: 4, members: 50 }, { count: 3, members: 40 }, { count: 2, members: 35 }, { count: 0, members: 25 }] },
    evolutionChart: [
      { label: '07/09', total: 90, membros: 85, amigos: 5, transmissao: 0 },
      { label: '14/09', total: 98, membros: 92, amigos: 6, transmissao: 0 },
      { label: '21/09', total: 94, membros: 90, amigos: 4, transmissao: 0 },
      { label: '28/09', total: 99, membros: 93, amigos: 6, transmissao: 0 },
    ],
    groupAttendance: {
      orgAverages: [
        { originalName: 'Quórum de Élderes', avg: 45, memberIds: members.filter(m => m.gender === 'M').map(m => m.id) },
        { originalName: 'Sociedade de Socorro', avg: 50, memberIds: members.filter(m => m.gender === 'F').map(m => m.id) }
      ]
    },
    retention: {
      participationStats: pStats,
      memberStats,
      membersWithoutBase: 0,
      totalClassified: 150
    },
    alerts: {
      // 20 membros em cada alerta para estressar a limitação do relatório executivo e analítico
      dropMembers: members.slice(90, 110),
      absent4PlusMembers: members.slice(125, 145),
      returnedMembers: members.slice(50, 65)
    }
  } as any;

  return { members, analytics, retentionData: undefined };
}

// -------------------------------------------------------------
// EXECUÇÃO GERAL DA GERAÇÃO
// -------------------------------------------------------------
async function run() {
  console.log('Iniciando geração de relatórios de teste...');

  const scenarios = [
    { name: 'cenario_1_completo', get: getScenario1Data, label: '1º Trimestre de 2026', unit: 'Ala Esperança' },
    { name: 'cenario_2_parcial', get: getScenario2Data, label: 'Janeiro de 2026', unit: 'Ala Progresso' },
    { name: 'cenario_3_vazio', get: getScenario3Data, label: '2026', unit: 'Ala Nova' },
    { name: 'cenario_4_grupo_sem_org', get: getScenario4Data, label: 'Março de 2026', unit: 'Grupo Vinculado Alvorada' },
    { name: 'cenario_5_listas_extensas', get: getScenario5Data, label: '3º Trimestre de 2026', unit: 'Ala Metropolitana' },
  ];

  for (const sc of scenarios) {
    const { members, analytics, retentionData } = sc.get();
    const genDate = '12 de outubro de 2026, às 11:30';

    // 1. Executivo
    try {
      const execData = getExecutiveReportData(sc.unit, sc.label, analytics, members, { retention: retentionData });
      const execDoc = <ExecutiveReportPdf data={execData} generationDate={genDate} />;
      const execBlob = await pdf(execDoc).toBlob();
      const execBuffer = Buffer.from(await execBlob.arrayBuffer());
      fs.writeFileSync(path.join(OUTPUT_DIR, `${sc.name}_executivo.pdf`), execBuffer);
      console.log(`[OK] ${sc.name}_executivo.pdf (${execBuffer.length} bytes)`);
    } catch (err) {
      console.error(`[ERRO] ${sc.name}_executivo:`, err);
    }

    // 2. Analítico
    try {
      const unitData = getUnitReportData(sc.unit, sc.label, analytics, members, { includeContactInfo: true, retention: retentionData });
      const unitDoc = <UnitReportPdf data={unitData} generationDate={genDate} />;
      const unitBlob = await pdf(unitDoc).toBlob();
      const unitBuffer = Buffer.from(await unitBlob.arrayBuffer());
      fs.writeFileSync(path.join(OUTPUT_DIR, `${sc.name}_analitico.pdf`), unitBuffer);
      console.log(`[OK] ${sc.name}_analitico.pdf (${unitBuffer.length} bytes)`);
    } catch (err) {
      console.error(`[ERRO] ${sc.name}_analitico:`, err);
    }

    // 3. Organização (Sociedade de Socorro para os cenários que a possuem)
    try {
      const orgData = getOrganizationReportData('Sociedade de Socorro', sc.label, analytics, members, [], [], { includeContactInfo: true });
      if (orgData) {
        const orgDoc = <OrganizationReportPdf data={orgData} generationDate={genDate} />;
        const orgBlob = await pdf(orgDoc).toBlob();
        const orgBuffer = Buffer.from(await orgBlob.arrayBuffer());
        fs.writeFileSync(path.join(OUTPUT_DIR, `${sc.name}_organizacao.pdf`), orgBuffer);
        console.log(`[OK] ${sc.name}_organizacao.pdf (${orgBuffer.length} bytes)`);
      }
    } catch (err) {
      console.error(`[ERRO] ${sc.name}_organizacao:`, err);
    }
  }

  console.log('Geração concluída com sucesso!');
}

run();
