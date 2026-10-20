import test from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  OFFICIAL_STAKE_CALLING_TEMPLATES,
  seedDefaultStakeCallings,
  getGestaoPresidencyAndCouncil,
  groupStakeCallingsHierarchical,
  getUnitStakeCallings,
} from '../stake-leadership-callings';
import { UserAccount } from '../../types';

test('Stake Leadership Callings - Catalog and Templates', () => {
  assert.ok(OFFICIAL_STAKE_CALLING_TEMPLATES.length > 15);
  
  // Verifica se Patriarca, Sociedade de Socorro, Rapazes, Moças etc. estão presentes
  const topics = new Set(OFFICIAL_STAKE_CALLING_TEMPLATES.map(t => t.topic));
  assert.ok(topics.has('Patriarca'));
  assert.ok(topics.has('Sociedade de Socorro'));
  assert.ok(topics.has('Rapazes da Estaca'));
  assert.ok(topics.has('Moças da Estaca'));
  assert.ok(topics.has('Escola Dominical'));
  assert.ok(topics.has('Primária da Estaca'));
  assert.ok(topics.has('Jovens Adultos Solteiros'));
  assert.ok(topics.has('Templo e História da Família'));
  assert.ok(topics.has('Auditoria'));
  assert.ok(topics.has('Comunicação da Igreja'));
  assert.ok(topics.has('História'));
  assert.ok(topics.has('Música'));
  assert.ok(topics.has('Para o Vigor da Juventude'));
  assert.ok(topics.has('Seminário e Instituto'));
  assert.ok(topics.has('Atividades e Esportes'));
  assert.ok(topics.has('Bem-Estar e Autossuficiência'));
  assert.ok(topics.has('Instalações'));
  assert.ok(topics.has('Início do Serviço Militar'));
  assert.ok(topics.has('Tecnologia'));
  assert.ok(topics.has('Chamados Adicionais'));

  // Verifica chamados personalizados que podem ser excluídos
  const customCallings = OFFICIAL_STAKE_CALLING_TEMPLATES.filter(t => t.isCustom);
  assert.ok(customCallings.some(c => c.title === 'Secretária Adjunta'));
  assert.ok(customCallings.some(c => c.title === 'Especialista de Armazenamento'));
  assert.ok(customCallings.some(c => c.title === 'Líder de Atividades'));
  assert.ok(customCallings.some(c => c.title === 'Coordenadora de Ensino'));
  assert.ok(customCallings.some(c => c.title === 'Pianista'));
});

test('Stake Leadership Callings - Seed Default', () => {
  const seeded = seedDefaultStakeCallings(CONTAGEM_STAKE_ID);
  assert.strictEqual(seeded.length, OFFICIAL_STAKE_CALLING_TEMPLATES.length);
  assert.ok(seeded.every(s => s.unitId === CONTAGEM_STAKE_ID));
});

test('Stake Leadership Callings - Gestao Integration (Presidency & High Council)', () => {
  // Salva contas de teste na Gestão
  const testAccounts: UserAccount[] = [
    {
      id: 'acc_test_pres',
      memberId: 'm_pres',
      memberName: 'Danilo Soares da Silva',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'danilo.silva',
      accessArea: 'estaca',
      callingTitle: 'Presidente da Estaca',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      supportDate: '2024-01-15',
      createdAt: '2024-01-15T10:00:00.000Z',
      updatedAt: '2024-01-15T10:00:00.000Z',
    },
    {
      id: 'acc_test_sec',
      memberId: 'm_sec',
      memberName: 'Marcos Vinicius',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'marcos.vinicius',
      accessArea: 'estaca',
      callingTitle: 'Secretário da Estaca',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      supportDate: '2024-02-01',
      createdAt: '2024-02-01T10:00:00.000Z',
      updatedAt: '2024-02-01T10:00:00.000Z',
    },
    {
      id: 'acc_test_hc',
      memberId: 'm_hc',
      memberName: 'Roberto Alves de Souza',
      memberUnitId: 'u2',
      memberUnitName: 'Ala Eldorado',
      username: 'roberto.alves',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      supportDate: '2024-02-20',
      highCouncilDetails: {
        responsibleUnitId: 'u2',
        responsibleUnitName: 'Ala Eldorado',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
        responsibleCounselorName: 'Não registrado',
        responsibilities: ['VA1', 'RT4'],
        isAuditor: false,
      },
      createdAt: '2024-02-20T10:00:00.000Z',
      updatedAt: '2024-02-20T10:00:00.000Z',
    },
  ];

  for (const acc of testAccounts) {
    db.saveUserAccount(acc);
  }

  const { presidencyGroup, highCouncilGroup } = getGestaoPresidencyAndCouncil(CONTAGEM_STAKE_ID);
  
  // Presidência da Estaca
  assert.strictEqual(presidencyGroup.topic, 'Presidência da Estaca');
  const presCalling = presidencyGroup.directCallings.find(c => c.title === 'Presidente da Estaca');
  assert.ok(presCalling);
  assert.strictEqual(presCalling.memberName, 'Danilo Soares da Silva');
  assert.strictEqual(presCalling.memberUnitName, 'Ala Barreiro');

  // Subtópico Secretários
  const secSub = presidencyGroup.subgroups.find(s => s.subtopic === 'Secretários');
  assert.ok(secSub);
  const secCalling = secSub.callings.find(c => c.memberName === 'Marcos Vinicius');
  assert.ok(secCalling);

  // Sumo Conselho
  assert.strictEqual(highCouncilGroup.topic, 'Sumo Conselho');
  assert.strictEqual(highCouncilGroup.directCallings.length, 12);
  const hcAssigned = highCouncilGroup.directCallings.find(c => c.memberName === 'Roberto Alves de Souza');
  assert.ok(hcAssigned);
  assert.ok(hcAssigned.subtopic?.includes('VA1'));
  assert.ok(hcAssigned.subtopic?.includes('RT4'));
});

test('Stake Leadership Callings - Hierarchical Grouping Order', () => {
  const seeded = seedDefaultStakeCallings(CONTAGEM_STAKE_ID);
  const groups = groupStakeCallingsHierarchical(seeded, CONTAGEM_STAKE_ID);

  assert.strictEqual(groups[0].topic, 'Presidência da Estaca');
  assert.strictEqual(groups[1].topic, 'Sumo Conselho');
  assert.strictEqual(groups[2].topic, 'Patriarca');
  assert.strictEqual(groups[3].topic, 'Sociedade de Socorro');
});

test('Stake Leadership Callings - Unit Stake Callings', () => {
  // Danilo (u1) e Marcos (u1) têm chamado na estaca
  const u1StakeCallings = getUnitStakeCallings('u1', CONTAGEM_STAKE_ID);
  assert.ok(u1StakeCallings.some(c => c.memberName === 'Danilo Soares da Silva'));

  // Roberto (u2) tem chamado de Sumo Conselheiro
  const u2StakeCallings = getUnitStakeCallings('u2', CONTAGEM_STAKE_ID);
  assert.ok(u2StakeCallings.some(c => c.memberName === 'Roberto Alves de Souza' && c.callingTitle === 'Sumo Conselheiro'));
});
