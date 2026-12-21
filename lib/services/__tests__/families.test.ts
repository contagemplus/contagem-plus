import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateFamilySurname,
  getFamilyDisplayName,
  compareFamilyMembers,
  sortFamilyMembers,
  formatFamilyRoleLabel,
  getFamilyMemberCandidates,
  searchFamilies,
  getFamilyWithDetails,
  groupPresentMembersByFamily,
  groupAttendanceRecordsByFamily,
} from '../families';
import { Member, UnitFamily, AttendanceRecord } from '../../types';

describe('Famílias — Validação de Sobrenome', () => {
  it('deve aceitar sobrenome simples válido e formatar capitalização', () => {
    const res1 = validateFamilySurname('lopes');
    assert.equal(res1.isValid, true);
    assert.equal(res1.formattedName, 'Lopes');

    const res2 = validateFamilySurname('SILVA');
    assert.equal(res2.isValid, true);
    assert.equal(res2.formattedName, 'Silva');

    const res3 = validateFamilySurname('Gonçalves');
    assert.equal(res3.isValid, true);
    assert.equal(res3.formattedName, 'Gonçalves');
  });

  it('deve rejeitar sobrenomes compostos ou múltiplos sobrenomes', () => {
    const res1 = validateFamilySurname('Silva Santos');
    assert.equal(res1.isValid, false);
    assert.match(res1.error || '', /apenas um sobrenome/i);

    const res2 = validateFamilySurname('de Oliveira');
    assert.equal(res2.isValid, false);
    assert.match(res2.error || '', /apenas um sobrenome/i);

    const res3 = validateFamilySurname('Lopes Vicente');
    assert.equal(res3.isValid, false);
  });

  it('deve rejeitar valores vazios ou apenas espaços', () => {
    const res1 = validateFamilySurname('');
    assert.equal(res1.isValid, false);
    assert.match(res1.error || '', /informe o sobrenome/i);

    const res2 = validateFamilySurname('   ');
    assert.equal(res2.isValid, false);
  });

  it('deve rejeitar números e caracteres especiais inválidos', () => {
    const res1 = validateFamilySurname('Silva123');
    assert.equal(res1.isValid, false);
  });
});

describe('Famílias — Nome de Exibição e Diferenciação por Sobrenome', () => {
  const membersMap = new Map<string, Member>([
    ['m_vicente', { id: 'm_vicente', unitId: 'u1', fullName: 'Vicente Lopes Xavier', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' }],
    ['m_marcos', { id: 'm_marcos', unitId: 'u1', fullName: 'Marcos Lopes Silva', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' }],
    ['m_vicente_ferreira', { id: 'm_vicente_ferreira', unitId: 'u1', fullName: 'Vicente Ferreira Lopes', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' }],
    ['m_ana_silva', { id: 'm_ana_silva', unitId: 'u1', fullName: 'Ana Paula Silva', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' }],
  ]);

  it('exibe apenas o sobrenome quando for único na unidade', () => {
    const famSilva: UnitFamily = {
      id: 'f_silva',
      unitId: 'u1',
      name: 'Silva',
      leaderMemberId: 'm_ana_silva',
      members: [{ memberId: 'm_ana_silva', role: 'mae' }],
      createdAt: '',
      updatedAt: '',
    };

    const name = getFamilyDisplayName(famSilva, [famSilva], membersMap);
    assert.equal(name, 'Silva');
  });

  it('diferencia pelo líder apenas quando houver duplicidade do sobrenome na unidade', () => {
    const famLopes1: UnitFamily = {
      id: 'f_lopes_1',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: 'm_vicente',
      members: [{ memberId: 'm_vicente', role: 'pai' }],
      createdAt: '',
      updatedAt: '',
    };

    const famLopes2: UnitFamily = {
      id: 'f_lopes_2',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: 'm_marcos',
      members: [{ memberId: 'm_marcos', role: 'pai' }],
      createdAt: '',
      updatedAt: '',
    };

    const allFamilies = [famLopes1, famLopes2];

    const name1 = getFamilyDisplayName(famLopes1, allFamilies, membersMap);
    const name2 = getFamilyDisplayName(famLopes2, allFamilies, membersMap);

    assert.equal(name1, 'Lopes · Vicente');
    assert.equal(name2, 'Lopes · Marcos');
  });

  it('desempata consistentemente quando líderes possuem mesmo primeiro nome', () => {
    const famLopes1: UnitFamily = {
      id: 'f_lopes_1',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: 'm_vicente', // Vicente Lopes Xavier
      members: [{ memberId: 'm_vicente', role: 'pai' }],
      createdAt: '',
      updatedAt: '',
    };

    const famLopes3: UnitFamily = {
      id: 'f_lopes_3',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: 'm_vicente_ferreira', // Vicente Ferreira Lopes
      members: [{ memberId: 'm_vicente_ferreira', role: 'pai' }],
      createdAt: '',
      updatedAt: '',
    };

    const allFamilies = [famLopes1, famLopes3];

    const name1 = getFamilyDisplayName(famLopes1, allFamilies, membersMap);
    const name2 = getFamilyDisplayName(famLopes3, allFamilies, membersMap);

    assert.equal(name1, 'Lopes · Vicente Xavier');
    assert.equal(name2, 'Lopes · Vicente Lopes');
  });
});

describe('Famílias — Ordem Familiar Consistente dos Integrantes', () => {
  const pai: Member = { id: 'm1', unitId: 'u1', fullName: 'Carlos Silva', gender: 'M', birthDate: '1980-05-10', participatesInAttendance: true, createdAt: '', updatedAt: '' };
  const mae: Member = { id: 'm2', unitId: 'u1', fullName: 'Juliana Silva', gender: 'F', birthDate: '1982-08-20', participatesInAttendance: true, createdAt: '', updatedAt: '' };
  const filhoVelho: Member = { id: 'm3', unitId: 'u1', fullName: 'Pedro Silva', gender: 'M', birthDate: '2008-01-15', participatesInAttendance: true, createdAt: '', updatedAt: '' };
  const filhoMeioMenino: Member = { id: 'm4', unitId: 'u1', fullName: 'Lucas Silva', gender: 'M', birthDate: '2012-06-10', participatesInAttendance: true, createdAt: '', updatedAt: '' };
  const filhoMeioMenina: Member = { id: 'm5', unitId: 'u1', fullName: 'Beatriz Silva', gender: 'F', birthDate: '2012-06-10', participatesInAttendance: true, createdAt: '', updatedAt: '' };
  const filhoNovoSemIdadeA: Member = { id: 'm6', unitId: 'u1', fullName: 'Amanda Silva', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
  const filhoNovoSemIdadeB: Member = { id: 'm7', unitId: 'u1', fullName: 'Bruno Silva', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };

  it('ordena na hierarquia: Pai, Mãe, Filhos', () => {
    const list = [
      { member: filhoVelho, role: 'filho' as const },
      { member: mae, role: 'mae' as const },
      { member: pai, role: 'pai' as const },
    ];

    const sorted = sortFamilyMembers(list);
    assert.equal(sorted[0].member.id, 'm1'); // Pai
    assert.equal(sorted[1].member.id, 'm2'); // Mãe
    assert.equal(sorted[2].member.id, 'm3'); // Filho
  });

  it('ordena filhos por idade: mais velhos antes dos mais novos', () => {
    const list = [
      { member: filhoMeioMenino, role: 'filho' as const }, // 2012
      { member: filhoVelho, role: 'filho' as const }, // 2008
    ];

    const sorted = sortFamilyMembers(list);
    assert.equal(sorted[0].member.id, 'm3'); // 2008 (mais velho)
    assert.equal(sorted[1].member.id, 'm4'); // 2012 (mais novo)
  });

  it('desempata filhos da mesma idade por gênero (M antes de F) e depois alfabética', () => {
    const list = [
      { member: filhoMeioMenina, role: 'filho' as const }, // F, 2012
      { member: filhoMeioMenino, role: 'filho' as const }, // M, 2012
    ];

    const sorted = sortFamilyMembers(list);
    assert.equal(sorted[0].member.id, 'm4'); // Menino
    assert.equal(sorted[1].member.id, 'm5'); // Menina
  });

  it('usa ordem alfabética como fallback quando não há informação de idade', () => {
    const list = [
      { member: filhoNovoSemIdadeB, role: 'filho' as const }, // Bruno
      { member: filhoNovoSemIdadeA, role: 'filho' as const }, // Amanda
    ];

    const sorted = sortFamilyMembers(list);
    assert.equal(sorted[0].member.id, 'm6'); // Amanda
    assert.equal(sorted[1].member.id, 'm7'); // Bruno
  });

  it('coloca filho com idade conhecida antes de filho sem idade', () => {
    const list = [
      { member: filhoNovoSemIdadeA, role: 'filho' as const }, // sem data
      { member: filhoMeioMenino, role: 'filho' as const }, // com data
    ];

    const sorted = sortFamilyMembers(list);
    assert.equal(sorted[0].member.id, 'm4'); // Lucas (com idade)
    assert.equal(sorted[1].member.id, 'm6'); // Amanda (sem idade)
  });
});

describe('Famílias — Rótulos de Papéis', () => {
  it('formata corretamente papéis considerando gênero', () => {
    assert.equal(formatFamilyRoleLabel('pai', 'M'), 'Pai');
    assert.equal(formatFamilyRoleLabel('mae', 'F'), 'Mãe');
    assert.equal(formatFamilyRoleLabel('filho', 'M'), 'Filho');
    assert.equal(formatFamilyRoleLabel('filho', 'F'), 'Filha');
    assert.equal(formatFamilyRoleLabel('filho'), 'Filho(a)');
    assert.equal(formatFamilyRoleLabel('outro'), 'Outro');
  });
});

describe('Famílias — Busca e Sugestão de Candidatos', () => {
  const members: Member[] = [
    { id: 'm1', unitId: 'u1', fullName: 'João Pereira', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' },
    { id: 'm2', unitId: 'u1', fullName: 'Maria Lopes', gender: 'F', participatesInAttendance: false, createdAt: '', updatedAt: '' },
    { id: 'm3', unitId: 'u1', fullName: 'Carlos Lopes', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' },
    { id: 'm4', unitId: 'u1', fullName: 'Ana Beatriz', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' },
  ];

  const existingFamilies: UnitFamily[] = [
    {
      id: 'f_pereira',
      unitId: 'u1',
      name: 'Pereira',
      leaderMemberId: 'm1',
      members: [{ memberId: 'm1', role: 'pai' }],
      createdAt: '',
      updatedAt: '',
    },
  ];

  it('prioriza candidatos com o sobrenome informado e frequência ativa', () => {
    const candidates = getFamilyMemberCandidates(members, 'Lopes', new Set(), existingFamilies, 'u1');

    // Carlos Lopes (tem Lopes e participa) deve vir antes de Maria Lopes (tem Lopes mas não participa)
    assert.equal(candidates[0].member.id, 'm3');
    assert.equal(candidates[0].matchesSurname, true);

    assert.equal(candidates[1].member.id, 'm2');
    assert.equal(candidates[1].matchesSurname, true);

    // Membro de outra família é identificado
    const pereiraCand = candidates.find(c => c.member.id === 'm1');
    assert.ok(pereiraCand?.existingFamily);
    assert.equal(pereiraCand?.existingFamily?.name, 'Pereira');
  });

  it('retorna todos os membros elegíveis da unidade sem limite e isola membros de outras unidades', () => {
    const mixedMembers: Member[] = [
      ...members,
      { id: 'm_outra_unidade', unitId: 'u2', fullName: 'Carlos Lopes de Outra Ala', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' },
    ];

    const candidates = getFamilyMemberCandidates(mixedMembers, '', new Set(['m3']), existingFamilies, 'u1');

    // m3 já está selecionado na família, portanto não deve constar na lista de candidatos
    assert.equal(candidates.some(c => c.member.id === 'm3'), false);

    // m_outra_unidade é de u2, portanto NUNCA deve aparecer em u1
    assert.equal(candidates.some(c => c.member.id === 'm_outra_unidade'), false);

    // Todos os outros membros da unidade u1 devem estar presentes
    assert.equal(candidates.length, 3);
    assert.ok(candidates.some(c => c.member.id === 'm1'));
    assert.ok(candidates.some(c => c.member.id === 'm2'));
    assert.ok(candidates.some(c => c.member.id === 'm4'));
  });
});


describe('Famílias — Busca de Famílias por Sobrenome e por Integrante', () => {
  const membersMap = new Map<string, Member>([
    ['m1', { id: 'm1', unitId: 'u1', fullName: 'Vicente Lopes', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' }],
    ['m2', { id: 'm2', unitId: 'u1', fullName: 'Helena Costa', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' }],
  ]);

  const fam1: UnitFamily = {
    id: 'f1',
    unitId: 'u1',
    name: 'Lopes',
    leaderMemberId: 'm1',
    members: [
      { memberId: 'm1', role: 'pai' },
      { memberId: 'm2', role: 'mae' },
    ],
    createdAt: '',
    updatedAt: '',
  };

  it('localiza por sobrenome da família', () => {
    const details = [getFamilyWithDetails(fam1, [fam1], membersMap)];
    const result = searchFamilies(details, 'lopes');
    assert.equal(result.length, 1);
  });

  it('localiza por nome de qualquer integrante da família', () => {
    const details = [getFamilyWithDetails(fam1, [fam1], membersMap)];
    const result = searchFamilies(details, 'Helena');
    assert.equal(result.length, 1);

    const resultNone = searchFamilies(details, 'Gustavo');
    assert.equal(resultNone.length, 0);
  });
});

describe('groupPresentMembersByFamily', () => {
  const makeMember = (id: string, fullName: string, unitId = 'u1'): Member => ({
    id,
    unitId,
    fullName,
    gender: 'M',
    participatesInAttendance: true,
    createdAt: '',
    updatedAt: '',
  });

  it('agrupa famílias presentes ordenadas alfabeticamente e ordena integrantes por hierarquia (Líder, Pai, Mãe, Filhos A-Z, Outros A-Z) calculando ausentes', () => {
    const mPai = makeMember('m1', 'Zacarias Silva');
    const mMae = makeMember('m2', 'Ana Silva');
    const mFilhoB = makeMember('m3', 'Bruno Silva');
    const mFilhaA = makeMember('m4', 'Alice Silva');
    const mOutroAusente = makeMember('m5', 'Roberto Silva');
    const mAlmeidaPai = makeMember('m6', 'Carlos Almeida');
    const mAlmeidaMae = makeMember('m7', 'Beatriz Almeida');

    const famSilva: UnitFamily = {
      id: 'f_silva',
      unitId: 'u1',
      name: 'Silva',
      leaderMemberId: 'm1',
      members: [
        { memberId: 'm5', role: 'outro' }, // ausente
        { memberId: 'm3', role: 'filho' },
        { memberId: 'm2', role: 'mae' },
        { memberId: 'm4', role: 'filho' },
        { memberId: 'm1', role: 'pai' },
      ],
      createdAt: '',
      updatedAt: '',
    };

    const famAlmeida: UnitFamily = {
      id: 'f_almeida',
      unitId: 'u1',
      name: 'Almeida',
      leaderMemberId: 'm7', // mãe é líder da família
      members: [
        { memberId: 'm6', role: 'pai' },
        { memberId: 'm7', role: 'mae' },
      ],
      createdAt: '',
      updatedAt: '',
    };

    const result = groupPresentMembersByFamily(
      [mFilhoB, mMae, mFilhaA, mPai, mAlmeidaPai, mAlmeidaMae],
      [famSilva, famAlmeida],
      [mPai, mMae, mFilhoB, mFilhaA, mOutroAusente, mAlmeidaPai, mAlmeidaMae]
    );

    assert.equal(result.familyGroups.length, 2);

    // Família Almeida: líder (mãe) vem antes do pai, 0 ausentes
    assert.equal(result.familyGroups[0].displayName, 'Almeida');
    assert.equal(result.familyGroups[0].totalMembersCount, 2);
    assert.equal(result.familyGroups[0].absentCount, 0);
    assert.deepEqual(
      result.familyGroups[0].members.map(m => m.fullName),
      ['Beatriz Almeida', 'Carlos Almeida']
    );

    // Família Silva: Líder/Pai -> Mãe -> Filhos/Filhas em ordem alfabética, 1 ausente
    assert.equal(result.familyGroups[1].displayName, 'Silva');
    assert.equal(result.familyGroups[1].totalMembersCount, 5);
    assert.equal(result.familyGroups[1].absentCount, 1);
    assert.deepEqual(
      result.familyGroups[1].members.map(m => m.fullName),
      ['Zacarias Silva', 'Ana Silva', 'Alice Silva', 'Bruno Silva']
    );
    assert.equal(result.individualMembers.length, 0);
  });

  it('coloca Líder da Família em primeiro lugar mesmo quando seu papel for filho', () => {
    const mPai = makeMember('m1', 'André Lima');
    const mMae = makeMember('m2', 'Bruna Lima');
    const mFilhoLider = makeMember('m3', 'Daniel Lima');
    const mFilhaOut = makeMember('m4', 'Camila Lima');

    const famLima: UnitFamily = {
      id: 'f_lima',
      unitId: 'u1',
      name: 'Lima',
      leaderMemberId: 'm3',
      members: [
        { memberId: 'm1', role: 'pai' },
        { memberId: 'm2', role: 'mae' },
        { memberId: 'm3', role: 'filho' },
        { memberId: 'm4', role: 'filho' },
      ],
      createdAt: '',
      updatedAt: '',
    };

    const result = groupPresentMembersByFamily(
      [mPai, mFilhoLider],
      [famLima],
      [mPai, mMae, mFilhoLider, mFilhaOut]
    );

    assert.equal(result.familyGroups.length, 1);
    assert.equal(result.familyGroups[0].totalMembersCount, 4);
    assert.equal(result.familyGroups[0].absentCount, 2);
    assert.deepEqual(
      result.familyGroups[0].members.map(m => m.fullName),
      ['Daniel Lima', 'André Lima']
    );
  });

  it('omite famílias que não tiveram nenhum integrante presente', () => {
    const m1 = makeMember('m1', 'Ana Costa');
    const m2 = makeMember('m2', 'Pedro Souza');

    const famCosta: UnitFamily = {
      id: 'f_costa',
      unitId: 'u1',
      name: 'Costa',
      leaderMemberId: 'm1',
      members: [{ memberId: 'm1', role: 'mae' }],
      createdAt: '',
      updatedAt: '',
    };

    const famSouza: UnitFamily = {
      id: 'f_souza',
      unitId: 'u1',
      name: 'Souza',
      leaderMemberId: 'm2',
      members: [{ memberId: 'm2', role: 'pai' }],
      createdAt: '',
      updatedAt: '',
    };

    const result = groupPresentMembersByFamily([m1], [famCosta, famSouza], [m1, m2]);

    assert.equal(result.familyGroups.length, 1);
    assert.equal(result.familyGroups[0].displayName, 'Costa');
  });

  it('coloca membros sem família em individualMembers em ordem alfabética sem duplicação', () => {
    const m1 = makeMember('m1', 'Helena Lopes');
    const m2 = makeMember('m2', 'Zélia Braga');
    const m3 = makeMember('m3', 'André Amaral');

    const famLopes: UnitFamily = {
      id: 'f_lopes',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: 'm1',
      members: [{ memberId: 'm1', role: 'mae' }],
      createdAt: '',
      updatedAt: '',
    };

    const result = groupPresentMembersByFamily([m2, m1, m3], [famLopes], [m1, m2, m3]);

    assert.equal(result.familyGroups.length, 1);
    assert.deepEqual(result.familyGroups[0].members.map(m => m.id), ['m1']);
    assert.deepEqual(
      result.individualMembers.map(m => m.fullName),
      ['André Amaral', 'Zélia Braga']
    );
  });

  it('desambigua sobrenomes iguais via allUnitMembers mesmo quando o líder está ausente', () => {
    const leader1 = makeMember('l1', 'Vicente Lopes');
    const member1 = makeMember('m1', 'Camila Lopes');
    const leader2 = makeMember('l2', 'Marcos Lopes');
    const member2 = makeMember('m2', 'Daniela Lopes');

    const fam1: UnitFamily = {
      id: 'f1',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: 'l1',
      members: [
        { memberId: 'l1', role: 'pai' },
        { memberId: 'm1', role: 'mae' },
      ],
      createdAt: '',
      updatedAt: '',
    };

    const fam2: UnitFamily = {
      id: 'f2',
      unitId: 'u1',
      name: 'Lopes',
      leaderMemberId: 'l2',
      members: [
        { memberId: 'l2', role: 'pai' },
        { memberId: 'm2', role: 'mae' },
      ],
      createdAt: '',
      updatedAt: '',
    };

    const result = groupPresentMembersByFamily(
      [member2, member1],
      [fam1, fam2],
      [leader1, member1, leader2, member2]
    );

    assert.equal(result.familyGroups.length, 2);
    assert.deepEqual(
      result.familyGroups.map(g => g.displayName),
      ['Lopes · Marcos', 'Lopes · Vicente']
    );
  });

  it('retorna todos em individualMembers em ordem alfabética quando não há famílias cadastradas', () => {
    const m1 = makeMember('m1', 'Tiago Oliveira');
    const m2 = makeMember('m2', 'Bruna Dias');

    const result = groupPresentMembersByFamily([m1, m2], []);

    assert.equal(result.familyGroups.length, 0);
    assert.deepEqual(
      result.individualMembers.map(m => m.fullName),
      ['Bruna Dias', 'Tiago Oliveira']
    );
  });
});

describe('groupAttendanceRecordsByFamily', () => {
  const makeMember = (id: string, fullName: string, unitId = 'u1'): Member => ({
    id,
    unitId,
    fullName,
    gender: 'M',
    participatesInAttendance: true,
    createdAt: '',
    updatedAt: '',
  });

  const makeRecord = (memberId: string, memberNameSnapshot: string, present: boolean): AttendanceRecord => ({
    id: `rec_${memberId}`,
    sessionId: 's_u1_0',
    memberId,
    memberNameSnapshot,
    present,
  });

  const mPai = makeMember('m1', 'Vicente Silva');
  const mMae = makeMember('m2', 'Ana Silva');
  const mFilha = makeMember('m3', 'Beatriz Silva');
  const mFilho = makeMember('m4', 'Carlos Silva');
  const mAvulso1 = makeMember('m5', 'Zélia Gomes');
  const mAvulso2 = makeMember('m6', 'André Alves');

  const famSilva: UnitFamily = {
    id: 'f_silva',
    unitId: 'u1',
    name: 'Silva',
    leaderMemberId: 'm1',
    members: [
      { memberId: 'm4', role: 'filho' },
      { memberId: 'm2', role: 'mae' },
      { memberId: 'm3', role: 'filho' },
      { memberId: 'm1', role: 'pai' },
    ],
    createdAt: '',
    updatedAt: '',
  };

  const allMembers = [mPai, mMae, mFilha, mFilho, mAvulso1, mAvulso2];
  const allRecords: AttendanceRecord[] = [
    makeRecord('m1', 'Vicente Silva', true),
    makeRecord('m2', 'Ana Silva', false),
    makeRecord('m3', 'Beatriz Silva', true),
    makeRecord('m4', 'Carlos Silva', true),
    makeRecord('m5', 'Zélia Gomes', true),
    makeRecord('m6', 'André Alves', false),
  ];

  it('aba Participantes: agrupa por família com hierarquia, contagens reais e demais membros em ordem alfabética', () => {
    const presentTab = allRecords.filter(r => r.present);
    const result = groupAttendanceRecordsByFamily(presentTab, allRecords, [famSilva], allMembers);

    assert.equal(result.familyGroups.length, 1);
    assert.equal(result.familyGroups[0].displayName, 'Silva');
    assert.equal(result.familyGroups[0].presentCount, 3);
    assert.equal(result.familyGroups[0].absentCount, 1);
    assert.equal(result.familyGroups[0].totalMembersCount, 4);
    assert.deepEqual(
      result.familyGroups[0].records.map(r => r.memberNameSnapshot),
      ['Vicente Silva', 'Beatriz Silva', 'Carlos Silva']
    );
    assert.deepEqual(
      result.individualRecords.map(r => r.memberNameSnapshot),
      ['Zélia Gomes']
    );
  });

  it('aba Ausentes: exibe famílias com ausentes mantendo contagens reais da sessão e ordenação hierárquica', () => {
    const absentTab = allRecords.filter(r => !r.present);
    const result = groupAttendanceRecordsByFamily(absentTab, allRecords, [famSilva], allMembers);

    assert.equal(result.familyGroups.length, 1);
    assert.equal(result.familyGroups[0].presentCount, 3);
    assert.equal(result.familyGroups[0].absentCount, 1);
    assert.deepEqual(
      result.familyGroups[0].records.map(r => r.memberNameSnapshot),
      ['Ana Silva']
    );
    assert.deepEqual(
      result.individualRecords.map(r => r.memberNameSnapshot),
      ['André Alves']
    );
  });

  it('busca por sobrenome da família retorna todos os membros da aba na família, e busca por nome filtra apenas correspondentes preservando contagens', () => {
    const presentTab = allRecords.filter(r => r.present);

    const bySurname = groupAttendanceRecordsByFamily(presentTab, allRecords, [famSilva], allMembers, 'silva');
    assert.equal(bySurname.familyGroups.length, 1);
    assert.deepEqual(
      bySurname.familyGroups[0].records.map(r => r.memberNameSnapshot),
      ['Vicente Silva', 'Beatriz Silva', 'Carlos Silva']
    );
    assert.equal(bySurname.individualRecords.length, 0);

    const byMemberName = groupAttendanceRecordsByFamily(presentTab, allRecords, [famSilva], allMembers, 'beatriz');
    assert.equal(byMemberName.familyGroups.length, 1);
    assert.equal(byMemberName.familyGroups[0].presentCount, 3);
    assert.equal(byMemberName.familyGroups[0].absentCount, 1);
    assert.deepEqual(
      byMemberName.familyGroups[0].records.map(r => r.memberNameSnapshot),
      ['Beatriz Silva']
    );
    assert.equal(byMemberName.individualRecords.length, 0);
  });
});
