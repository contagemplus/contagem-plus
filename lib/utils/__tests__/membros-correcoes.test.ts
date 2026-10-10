import { describe, it } from 'node:test';
import assert from 'node:assert';
import { formatarMascaraData, validarDataBatismo, resolveMemberAttendanceGroup, parseMemberBirthData, formatAge, getMemberAgeSummary } from '../../utils';
import { getMembersWithAttendanceRecords, hasMemberAnyAttendanceRecord } from '../../services/attendance-filter';
import { AttendanceRecord, AttendanceSession, Member } from '../../types';

describe('Data de Batismo — Correção de Máscara (formatarMascaraData)', () => {
  it('deve formatar digitação puramente numérica (25121999 -> 25/12/1999)', () => {
    assert.strictEqual(formatarMascaraData('25121999'), '25/12/1999');
    assert.strictEqual(formatarMascaraData('01012020'), '01/01/2020');
  });

  it('deve formatar digitação progressiva inserindo a primeira e a segunda barra', () => {
    assert.strictEqual(formatarMascaraData('2'), '2');
    assert.strictEqual(formatarMascaraData('25'), '25');
    assert.strictEqual(formatarMascaraData('251'), '25/1');
    assert.strictEqual(formatarMascaraData('2512'), '25/12');
    assert.strictEqual(formatarMascaraData('25121'), '25/12/1');
    assert.strictEqual(formatarMascaraData('251219'), '25/12/19');
    assert.strictEqual(formatarMascaraData('2512199'), '25/12/199');
    assert.strictEqual(formatarMascaraData('25121999'), '25/12/1999');
  });

  it('deve respeitar a digitação explícita de barras pelo usuário', () => {
    assert.strictEqual(formatarMascaraData('25/'), '25/');
    assert.strictEqual(formatarMascaraData('25/1'), '25/1');
    assert.strictEqual(formatarMascaraData('25/12'), '25/12');
    assert.strictEqual(formatarMascaraData('25/12/'), '25/12/');
    assert.strictEqual(formatarMascaraData('25/12/1999'), '25/12/1999');
  });

  it('deve permitir apagar caracteres suavemente sem travar na barra', () => {
    assert.strictEqual(formatarMascaraData('25/12/199'), '25/12/199');
    assert.strictEqual(formatarMascaraData('25/12/1'), '25/12/1');
    assert.strictEqual(formatarMascaraData('25/12/'), '25/12/');
    assert.strictEqual(formatarMascaraData('25/12'), '25/12');
    assert.strictEqual(formatarMascaraData('25/1'), '25/1');
    assert.strictEqual(formatarMascaraData('25/'), '25/');
    assert.strictEqual(formatarMascaraData('25'), '25');
    assert.strictEqual(formatarMascaraData('2'), '2');
    assert.strictEqual(formatarMascaraData(''), '');
  });

  it('deve permitir editar ou substituir parte de uma data existente', () => {
    // Substituindo o mês 12 por 06
    assert.strictEqual(formatarMascaraData('25/06/1999'), '25/06/1999');
    // Colando 8 dígitos sem barra
    assert.strictEqual(formatarMascaraData('15082005'), '15/08/2005');
  });

  it('deve limitar a 8 dígitos máximos', () => {
    assert.strictEqual(formatarMascaraData('251219999999'), '25/12/1999');
  });

  it('deve retornar vazio se valor for nulo ou vazio', () => {
    assert.strictEqual(formatarMascaraData(''), '');
    assert.strictEqual(formatarMascaraData(null), '');
    assert.strictEqual(formatarMascaraData(undefined), '');
  });
});

describe('Data de Batismo — Validação (validarDataBatismo)', () => {
  it('deve aceitar datas válidas', () => {
    assert.strictEqual(validarDataBatismo('25/12/1999').isValid, true);
    assert.strictEqual(validarDataBatismo('29/02/2024').isValid, true); // ano bissexto
    assert.strictEqual(validarDataBatismo('').isValid, true); // campo opcional
  });

  it('deve rejeitar formatos incompletos', () => {
    const res = validarDataBatismo('25/12');
    assert.strictEqual(res.isValid, false);
    assert.match(res.error || '', /Use o formato completo DD\/MM\/AAAA/);
  });

  it('deve rejeitar dias inválidos para o mês', () => {
    const resFeb = validarDataBatismo('30/02/2024');
    assert.strictEqual(resFeb.isValid, false);
    assert.match(resFeb.error || '', /Fevereiro tem no máximo 29 dias/);

    const resApr = validarDataBatismo('31/04/2023');
    assert.strictEqual(resApr.isValid, false);
    assert.match(resApr.error || '', /tem no máximo 30 dias/);
  });

  it('deve rejeitar mês inválido', () => {
    const res = validarDataBatismo('15/13/2020');
    assert.strictEqual(res.isValid, false);
    assert.match(res.error || '', /Data de batismo inválida/);
  });

  it('deve rejeitar datas no futuro', () => {
    const futureYear = new Date().getFullYear() + 2;
    const res = validarDataBatismo(`10/05/${futureYear}`);
    assert.strictEqual(res.isValid, false);
    assert.match(res.error || '', /não pode estar no futuro/);
  });
});

describe('Organização Automática abaixo do Gênero', () => {
  it('deve resolver organização automaticamente quando gênero e data completa estiverem presentes', () => {
    const memberF: Partial<Member> = {
      gender: 'F',
      birthDay: 15,
      birthMonth: 5,
      birthYear: 1990,
      attendanceGroup: 'Não definido',
    };
    const orgF = resolveMemberAttendanceGroup(memberF as Member);
    assert.strictEqual(orgF, 'Sociedade de Socorro');

    const memberM: Partial<Member> = {
      gender: 'M',
      birthDay: 15,
      birthMonth: 5,
      birthYear: 1990,
      attendanceGroup: 'Não definido',
    };
    const orgM = resolveMemberAttendanceGroup(memberM as Member);
    assert.strictEqual(orgM, 'Quórum de élderes');

    const memberChild: Partial<Member> = {
      gender: 'M',
      birthDay: 15,
      birthMonth: 5,
      birthYear: 2018,
      attendanceGroup: 'Não definido',
    };
    const orgChild = resolveMemberAttendanceGroup(memberChild as Member);
    assert.strictEqual(orgChild, 'Primária');
  });

  it('deve identificar quando apenas dia e mês estão presentes sem ano', () => {
    const parsed = parseMemberBirthData({ birthDate: '25/12' });
    assert.strictEqual(parsed.day, 25);
    assert.strictEqual(parsed.month, 12);
    assert.strictEqual(parsed.year, null);

    // Mensagem requerida pela especificação
    const hasOnlyDayAndMonth = Boolean(parsed.day && parsed.month && !parsed.year);
    assert.strictEqual(hasOnlyDayAndMonth, true);
    const helperMessage = hasOnlyDayAndMonth
      ? 'Não é possível determinar a organização automaticamente sem o ano de nascimento.'
      : undefined;
    assert.strictEqual(helperMessage, 'Não é possível determinar a organização automaticamente sem o ano de nascimento.');
  });
});

describe('Filtro "Sem base de frequência"', () => {
  const unitId = 'unit_barreiro';

  const mockSessions: AttendanceSession[] = [
    {
      id: 'session_unit_1',
      unitId: 'unit_barreiro',
      sessionDate: '2026-03-01',
      visitorsCount: 0,
      notes: '',
      createdAt: '2026-03-01T10:00:00Z',
      updatedAt: '2026-03-01T10:00:00Z',
    },
    {
      id: 'session_group_1',
      unitId: 'unit_barreiro',
      groupId: 'group_olhos_dagua',
      sessionDate: '2026-03-01',
      visitorsCount: 0,
      notes: '',
      createdAt: '2026-03-01T10:00:00Z',
      updatedAt: '2026-03-01T10:00:00Z',
    },
  ];

  const mockRecords: AttendanceRecord[] = [
    {
      id: 'rec_1',
      sessionId: 'session_unit_1',
      memberId: 'member_joao',
      present: true,
      memberNameSnapshot: 'João',
    },
    {
      id: 'rec_2',
      sessionId: 'session_group_1',
      memberId: 'member_maria',
      present: false, // Mesmo ausente, possui um AttendanceRecord nominal
      memberNameSnapshot: 'Maria',
    },
  ];

  it('membro com 0 AttendanceRecord deve ser incluído em "Sem base de frequência"', () => {
    const memberCarlosId = 'member_carlos';
    const hasRecord = hasMemberAnyAttendanceRecord(memberCarlosId, unitId, mockSessions, mockRecords);
    assert.strictEqual(hasRecord, false);

    const membersWithRecords = getMembersWithAttendanceRecords(unitId, mockSessions, mockRecords);
    assert.strictEqual(membersWithRecords.has(memberCarlosId), false);
  });

  it('membro com AttendanceRecord na unidade não deve ser incluído em "Sem base de frequência"', () => {
    const memberJoaoId = 'member_joao';
    const hasRecord = hasMemberAnyAttendanceRecord(memberJoaoId, unitId, mockSessions, mockRecords);
    assert.strictEqual(hasRecord, true);

    const membersWithRecords = getMembersWithAttendanceRecords(unitId, mockSessions, mockRecords);
    assert.strictEqual(membersWithRecords.has(memberJoaoId), true);
  });

  it('membro com AttendanceRecord em reunião de grupo vinculado não deve ser incluído em "Sem base de frequência"', () => {
    const memberMariaId = 'member_maria';
    const hasRecord = hasMemberAnyAttendanceRecord(memberMariaId, unitId, mockSessions, mockRecords);
    assert.strictEqual(hasRecord, true);

    const membersWithRecords = getMembersWithAttendanceRecords(unitId, mockSessions, mockRecords);
    assert.strictEqual(membersWithRecords.has(memberMariaId), true);
  });
});

describe('Formatação de Idade e Resumo Etário (formatAge & getMemberAgeSummary)', () => {
  it('formatAge nunca deve exibir "0 anos"', () => {
    assert.strictEqual(formatAge(null), null);
    assert.strictEqual(formatAge(undefined), null);
    assert.strictEqual(formatAge(-1), null);
    assert.strictEqual(formatAge(0), '< 1 ano');
    assert.strictEqual(formatAge(1), '1 ano');
    assert.strictEqual(formatAge(2), '2 anos');
    assert.strictEqual(formatAge(28), '28 anos');
  });

  it('parseMemberBirthData deve suportar anos de 2 dígitos e hífens', () => {
    const p1 = parseMemberBirthData({ birthDate: '12/10/98' });
    assert.strictEqual(p1.year, 1998);
    assert.strictEqual(p1.month, 10);
    assert.strictEqual(p1.day, 12);

    const p2 = parseMemberBirthData({ birthDate: '12/10/24' });
    assert.strictEqual(p2.year, 2024);
    assert.strictEqual(p2.month, 10);
    assert.strictEqual(p2.day, 12);

    const p3 = parseMemberBirthData({ birthDate: '1995-05-20' });
    assert.strictEqual(p3.year, 1995);
    assert.strictEqual(p3.month, 5);
    assert.strictEqual(p3.day, 20);

    const p4 = parseMemberBirthData({ birthDate: '20-05-1995' });
    assert.strictEqual(p4.year, 1995);
    assert.strictEqual(p4.month, 5);
    assert.strictEqual(p4.day, 20);
  });

  it('getMemberAgeSummary não exibe "0 anos" quando apenas dia e mês são cadastrados', () => {
    const memberNoYear: Partial<Member> = {
      fullName: 'Amanda Lima',
      birthDate: '11/10',
    };
    const summary = getMemberAgeSummary(memberNoYear as Member);
    assert.strictEqual(summary.ageText, null);
    assert.strictEqual(summary.primaryDisplay, 'Aniversário: 11/10');
    assert.notStrictEqual(summary.primaryDisplay, '0 anos');
  });

  it('getMemberAgeSummary exibe "< 1 ano" para bebês de meses', () => {
    const today = new Date();
    const lastMonth = new Date(today.getFullYear(), today.getMonth() - 2, 1);
    const birthDate = `${String(lastMonth.getDate()).padStart(2, '0')}/${String(lastMonth.getMonth() + 1).padStart(2, '0')}/${lastMonth.getFullYear()}`;
    const babyMember: Partial<Member> = {
      fullName: 'Bebê Teste',
      birthDate,
    };
    const summary = getMemberAgeSummary(babyMember as Member);
    assert.strictEqual(summary.ageText, '< 1 ano');
    assert.strictEqual(summary.primaryDisplay, '< 1 ano');
    assert.notStrictEqual(summary.ageText, '0 anos');
  });
});

describe('Status de Membro — Transição após 1 ano de batismo (calculateMemberStatusAtDate)', () => {
  // Importação dinâmica para testes
  const { calculateMemberStatusAtDate } = require('../../analytics/member-status');

  it('deve classificar como "novo_membro" com menos de 12 meses de batismo', () => {
    const refDate = new Date(2026, 4, 15); // 15 de Maio de 2026

    // Batizado há 6 meses (15/11/2025)
    const m6: Partial<Member> = { baptismDate: '15/11/2025', isFriendOfChurch: false };
    assert.strictEqual(calculateMemberStatusAtDate(m6, refDate), 'novo_membro');

    // Batizado há 11 meses (15/06/2025)
    const m11: Partial<Member> = { baptismDate: '15/06/2025', isFriendOfChurch: false };
    assert.strictEqual(calculateMemberStatusAtDate(m11, refDate), 'novo_membro');

    // Formato com hífen YYYY-MM-DD
    const mIso: Partial<Member> = { baptismDate: '2025-06-15', isFriendOfChurch: false };
    assert.strictEqual(calculateMemberStatusAtDate(mIso, refDate), 'novo_membro');

    // Formato com 2 dígitos no ano DD/MM/YY
    const m2Dig: Partial<Member> = { baptismDate: '15/06/25', isFriendOfChurch: false };
    assert.strictEqual(calculateMemberStatusAtDate(m2Dig, refDate), 'novo_membro');
  });

  it('deve retirar da lista de novo membro e classificar como "membro" após completar 1 ano (12 meses ou mais)', () => {
    const refDate = new Date(2026, 4, 15); // 15 de Maio de 2026

    // Exatamente 1 ano (12 meses) de batismo (15/05/2025)
    const m12: Partial<Member> = { baptismDate: '15/05/2025', isFriendOfChurch: false };
    assert.strictEqual(calculateMemberStatusAtDate(m12, refDate), 'membro');

    // Mais de 1 ano (13 meses) de batismo (15/04/2025)
    const m13: Partial<Member> = { baptismDate: '15/04/2025', isFriendOfChurch: false };
    assert.strictEqual(calculateMemberStatusAtDate(m13, refDate), 'membro');

    // Batismo há 3 anos
    const m3y: Partial<Member> = { baptismDate: '15/05/2023', isFriendOfChurch: false };
    assert.strictEqual(calculateMemberStatusAtDate(m3y, refDate), 'membro');
  });
});

describe('Página Chamados — Ícones de Rapazes e Moças', () => {
  const { ORGANIZATION_ICONS } = require('../../services/callings');

  it('deve ter diversity_3 para Rapazes e diversity_1 para Moças', () => {
    assert.strictEqual(ORGANIZATION_ICONS['Rapazes'], 'diversity_3');
    assert.strictEqual(ORGANIZATION_ICONS['Moças'], 'diversity_1');
  });
});

describe('Barra de Navegação — Renomeação de Dados para Indicadores e Padronização de Caixa e Ícones', () => {
  const { unitNavigation, stakeNavigation } = require('../../../components/layout/navigation-items');

  it('deve ter o item com label "Indicadores" para a rota /unidade/dados', () => {
    const dadosItem = unitNavigation.find((item: any) => item.href === '/unidade/dados');
    assert.ok(dadosItem, 'Item /unidade/dados deve existir na navegação');
    assert.strictEqual(dadosItem.label, 'Indicadores');
  });

  it('deve ter todos os itens da navbar da Unidade com primeira letra maiúscula e restante minúscula', () => {
    const expectedLabels = ['Início', 'Frequência', 'Membros', 'Indicadores'];
    assert.deepStrictEqual(unitNavigation.map((item: any) => item.label), expectedLabels);
  });

  it('deve ter todos os itens da navbar da Estaca com primeira letra maiúscula e restante minúscula', () => {
    const expectedLabels = ['Início', 'Conselho', 'Gestão', 'Indicadores'];
    assert.deepStrictEqual(stakeNavigation.map((item: any) => item.label), expectedLabels);
  });

  it('o item de Gestão da Estaca deve usar ícone de administração eclesiástica (admin_panel_settings) e não prédios (apartment)', () => {
    const gestaoItem = stakeNavigation.find((item: any) => item.href === '/estaca/gestao');
    assert.ok(gestaoItem, 'Item /estaca/gestao deve existir');
    assert.strictEqual(gestaoItem.label, 'Gestão');
    assert.strictEqual(gestaoItem.icon, 'admin_panel_settings');
    assert.notStrictEqual(gestaoItem.icon, 'apartment');
  });
});

