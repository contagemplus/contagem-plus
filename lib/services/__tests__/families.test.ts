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
} from '../families';
import { Member, UnitFamily } from '../../types';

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
