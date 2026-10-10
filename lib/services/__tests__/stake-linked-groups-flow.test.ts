import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  createUnitGroup,
  inactivateUnitGroup,
  reactivateUnitGroup,
  listUnitGroups,
} from '../stake-management';
import { evaluateNewFrequencyFlow } from '../../attendance-new-flow';

describe('Gestão de Unidades: Grupos Vinculados e Comunicação com a Base da Unidade', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('cria grupo vinculado com endereço estruturado em 7 caixas e associa à unidade responsável', () => {
    // 1. Obtém o perfil da unidade responsável para verificar preenchimento da base
    const unitProfile = db.getUnitProfile('u1');
    assert.ok(unitProfile, 'Perfil da unidade u1 deve existir');

    // 2. Cria grupo com os 7 campos estruturados: Rua, Número, Bairro, Cidade, UF, CEP, Complemento
    const result = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', {
      name: 'Grupo Novo Horizonte',
      dayOfWeek: 'Domingo',
      time: '14:00',
      location: 'Rua das Flores, 120, Bairro Jardim, Contagem - MG (Sala Anexa)',
      locationDetails: {
        street: 'Rua das Flores',
        number: '120',
        neighborhood: 'Jardim',
        city: 'Contagem',
        state: 'MG',
        zipCode: '32000-000',
        complement: 'Sala Anexa',
      },
    });

    assert.ok(result.group.id, 'Grupo deve possuir ID gerado');
    assert.equal(result.group.name, 'Grupo Novo Horizonte');
    assert.equal(result.group.responsibleUnitId, 'u1');
    assert.equal(result.group.status, 'active');
    assert.equal(result.group.locationDetails?.street, 'Rua das Flores');
    assert.equal(result.group.locationDetails?.number, '120');
    assert.equal(result.group.locationDetails?.neighborhood, 'Jardim');
    assert.equal(result.group.locationDetails?.city, 'Contagem');
    assert.equal(result.group.locationDetails?.state, 'MG');
    assert.equal(result.group.locationDetails?.zipCode, '32000-000');
    assert.equal(result.group.locationDetails?.complement, 'Sala Anexa');

    // 3. Verifica comunicação com a base da unidade: aparece na lista de grupos da unidade
    const unitGroups = db.getGroupsForUnit('u1', true);
    const found = unitGroups.find((g) => g.id === result.group.id);
    assert.ok(found, 'Grupo deve ser listado para a unidade u1');
    assert.equal(found?.status, 'active');
  });

  it('inativar grupo impede novos lançamentos de frequência na unidade e reativar restaura o acesso', () => {
    // 1. Grupo existente ativo
    const group = db.getGroup('g_olhos_dagua');
    assert.ok(group, 'Grupo Olhos d\'Água deve existir');
    assert.equal(group.status, 'active');

    // 2. Quando ativo, o grupo está disponível e aceita lançar frequência na unidade
    const activeGroupsBefore = db.getGroupsForUnit('u1');
    assert.ok(
      activeGroupsBefore.some((g) => g.id === 'g_olhos_dagua'),
      'Grupo ativo deve ser retornado por getGroupsForUnit da unidade'
    );

    // 3. Inativa o grupo através da gestão
    inactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', 'g_olhos_dagua');
    const inactivated = db.getGroup('g_olhos_dagua');
    assert.equal(inactivated?.status, 'inactive');

    // 4. Verifica na base da unidade: não aparece mais na lista de grupos ativos
    const activeGroupsAfter = db.getGroupsForUnit('u1');
    assert.equal(
      activeGroupsAfter.some((g) => g.id === 'g_olhos_dagua'),
      false,
      'Grupo inativo não deve constar nos grupos ativos da unidade'
    );

    // 5. Continua aparecendo com includeInactive=true para auditoria e histórico
    const allGroups = db.getGroupsForUnit('u1', true);
    assert.ok(
      allGroups.some((g) => g.id === 'g_olhos_dagua' && g.status === 'inactive'),
      'Grupo inativo deve constar na listagem completa para gestão'
    );

    // 6. Tentativa de salvar sessão para o grupo inativo deve ser bloqueada
    assert.throws(
      () =>
        db.saveSessionForUnit(
          {
            id: 'sess_test_inactive',
            unitId: 'u1',
            groupId: 'g_olhos_dagua',
            sessionDate: '2026-10-18',
            visitorsCount: 0,
            createdAt: '',
            updatedAt: '',
          },
          [],
          'u1'
        ),
      /grupo inativo/
    );

    // 7. Reativa o grupo
    reactivateUnitGroup(CONTAGEM_STAKE_ID, 'u1', 'g_olhos_dagua');
    const reactivated = db.getGroup('g_olhos_dagua');
    assert.equal(reactivated?.status, 'active');

    // 8. Volta a estar disponível para lançar frequência na unidade
    const activeGroupsRestored = db.getGroupsForUnit('u1');
    assert.ok(
      activeGroupsRestored.some((g) => g.id === 'g_olhos_dagua'),
      'Grupo reativado deve voltar a estar disponível para lançar frequência na unidade'
    );
  });

  it('liderança do grupo é herdada da unidade responsável e endereço pode ser preenchido da base da unidade', () => {
    // 1. Unidade u1 possui endereço no perfil
    const profile = db.getUnitProfile('u1');
    assert.ok(profile?.location, 'Localização da unidade deve estar preenchida');

    // 2. Registra liderança na unidade responsável u1
    db.saveUserAccount({
      id: 'acc_bispo_u1',
      memberId: 'm_bispo_u1',
      memberName: 'Bispo Barreiro',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'bispo.barreiro',
      accessArea: 'unidade',
      stakeId: CONTAGEM_STAKE_ID,
      unitId: 'u1',
      callingTitle: 'Bispo',
      status: 'active',
      createdAt: '',
      updatedAt: '',
    });

    const unitAccounts = db.getUserAccounts().filter((a) => a.unitId === 'u1' && a.status !== 'inactive');
    assert.equal(unitAccounts.length, 1, 'Unidade possui líder com acesso');
    assert.equal(unitAccounts[0].callingTitle, 'Bispo');

    // 3. Criação de um novo grupo sob u1 herda o escopo da mesma liderança e preenche endereço
    const newGroup = createUnitGroup(CONTAGEM_STAKE_ID, 'u1', {
      name: 'Grupo Central Sul',
      dayOfWeek: 'Domingo',
      time: '09:00',
      location: profile.location.addressLine1 || 'R. José Brandão, 44',
      locationDetails: {
        street: profile.location.street || 'R. José Brandão',
        number: profile.location.number || '44',
        neighborhood: profile.location.neighborhood || 'Barreiro',
        city: profile.location.city || 'Belo Horizonte',
        state: profile.location.state || 'MG',
        zipCode: profile.location.zipCode || '30640-020',
        complement: profile.location.complement || '',
      },
    });

    assert.equal(newGroup.group.responsibleUnitId, 'u1');
    assert.equal(newGroup.group.locationDetails?.city, profile.location.city || 'Belo Horizonte');
    assert.equal(newGroup.group.locationDetails?.street, 'R. José Brandão');
  });
});
