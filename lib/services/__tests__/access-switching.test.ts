import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  isPresidencyCalling,
  isHighCouncilCalling,
  getUserAccessSwitchInfo,
  setMemoryStakeUser,
} from '../access-switching';
import { createPendingAccount, activateAccount } from '../account-management';
import { User, UserAccount } from '../../types';

describe('Serviço de Troca de Unidade e Seleção de Acesso (access-switching)', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. Deve classificar corretamente chamados da Presidência da Estaca', () => {
    assert.strictEqual(isPresidencyCalling('Presidente da Estaca'), true);
    assert.strictEqual(isPresidencyCalling('Primeiro Conselheiro'), true);
    assert.strictEqual(isPresidencyCalling('1º Conselheiro na Presidência da Estaca'), true);
    assert.strictEqual(isPresidencyCalling('Segundo Conselheiro'), true);
    assert.strictEqual(isPresidencyCalling('Secretário da Estaca'), true);
    assert.strictEqual(isPresidencyCalling('Secretário Executivo'), true);
    assert.strictEqual(isPresidencyCalling('Secretário Financeiro da Estaca'), true);

    // Não deve ser presidência:
    assert.strictEqual(isPresidencyCalling('Sumo Conselheiro'), false);
    assert.strictEqual(isPresidencyCalling('Bispo'), false);
    assert.strictEqual(isPresidencyCalling('Presidente do Quórum de Élderes'), false);
    assert.strictEqual(isPresidencyCalling(''), false);
  });

  it('2. Deve classificar corretamente chamados do Sumo Conselho', () => {
    assert.strictEqual(isHighCouncilCalling('Sumo Conselheiro'), true);
    assert.strictEqual(isHighCouncilCalling('Membro do Sumo Conselho'), true);

    // Não deve ser sumo conselho:
    assert.strictEqual(isHighCouncilCalling('Presidente da Estaca'), false);
    assert.strictEqual(isHighCouncilCalling('Primeiro Conselheiro'), false);
    assert.strictEqual(isHighCouncilCalling('Secretário da Estaca'), false);
    assert.strictEqual(isHighCouncilCalling('Bispo'), false);
  });

  it('3. Para Presidência da Estaca: deve direcionar para a página de seleção de unidade (/login?selecao=1)', () => {
    // 3.1 Usuário genérico da Estaca (modo demo padrão)
    const stakeUser: User = {
      id: 'usr_estaca',
      username: 'estaca',
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };
    const infoGeneric = getUserAccessSwitchInfo(stakeUser);
    assert.strictEqual(infoGeneric.canSwitch, true);
    assert.strictEqual(infoGeneric.isPresidency, true);
    assert.strictEqual(infoGeneric.buttonLabel, 'Trocar para outra unidade');
    assert.strictEqual(infoGeneric.targetHref, '/login?selecao=1');
    assert.strictEqual(infoGeneric.isDirectSwitch, false);
    assert.ok(infoGeneric.responsibleUnits.length >= 5, 'Deve ter acesso a todas as unidades');

    // 3.2 Usuário com conta nominal de Presidente da Estaca
    const presAccount: UserAccount = {
      id: 'acc_pres',
      memberId: 'm_pres',
      memberName: 'Presidente Teste',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'presidente.estaca',
      accessArea: 'estaca',
      callingTitle: 'Presidente da Estaca',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveUserAccount(presAccount);

    const presUser: User = {
      id: presAccount.id,
      username: presAccount.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };
    const infoPres = getUserAccessSwitchInfo(presUser);
    assert.strictEqual(infoPres.canSwitch, true);
    assert.strictEqual(infoPres.isPresidency, true);
    assert.strictEqual(infoPres.buttonLabel, 'Trocar para outra unidade');
    assert.strictEqual(infoPres.targetHref, '/login?selecao=1');
    assert.strictEqual(infoPres.isDirectSwitch, false);

    // 3.3 Usuário com conta nominal de Secretário da Estaca
    const secAccount: UserAccount = {
      id: 'acc_sec',
      memberId: 'm_sec',
      memberName: 'Secretário Teste',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'secretario.estaca',
      accessArea: 'estaca',
      callingTitle: 'Secretário da Estaca',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveUserAccount(secAccount);

    const secUser: User = {
      id: secAccount.id,
      username: secAccount.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };
    const infoSec = getUserAccessSwitchInfo(secUser);
    assert.strictEqual(infoSec.canSwitch, true);
    assert.strictEqual(infoSec.isPresidency, true);
    assert.strictEqual(infoSec.buttonLabel, 'Trocar para outra unidade');
    assert.strictEqual(infoSec.targetHref, '/login?selecao=1');
    assert.strictEqual(infoSec.isDirectSwitch, false);
  });

  it('4. Para Líder do Sumo com 1 unidade responsável: deve exibir o nome da unidade se na estaca, e Estaca Contagem se na unidade', () => {
    const sumoAccount: UserAccount = {
      id: 'acc_sumo_1',
      memberId: 'm_sumo_1',
      memberName: 'Irmão Sumo Único',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'sumo.barreiro',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      highCouncilDetails: {
        responsibleUnitId: 'u1',
        responsibleUnitName: 'Ala Barreiro',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro',
        responsibleCounselorName: 'Conselheiro Teste',
        responsibilities: ['VA1'],
        isAuditor: false,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveUserAccount(sumoAccount);

    // Quando o usuário está na Estaca
    const sumoUserInStake: User = {
      id: sumoAccount.id,
      username: sumoAccount.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };
    const infoInStake = getUserAccessSwitchInfo(sumoUserInStake);
    assert.strictEqual(infoInStake.canSwitch, true);
    assert.strictEqual(infoInStake.isHighCouncil, true);
    assert.strictEqual(infoInStake.isPresidency, false);
    assert.strictEqual(infoInStake.singleUnitId, 'u1');
    assert.strictEqual(infoInStake.singleUnitName, 'Ala Barreiro');
    assert.strictEqual(infoInStake.buttonLabel, 'Ala Barreiro');
    assert.strictEqual(infoInStake.isDirectSwitch, true);
    assert.strictEqual(infoInStake.directActionType, 'to_unit');

    // Quando o usuário está na Unidade
    const sumoUserInUnit: User = {
      id: 'usr_u1',
      username: 'u1',
      role: 'unidade',
      unitId: 'u1',
      stakeId: CONTAGEM_STAKE_ID,
    };
    // Simula visita vindo da Estaca
    setMemoryStakeUser(sumoUserInStake);
    const infoInUnit = getUserAccessSwitchInfo(sumoUserInUnit);
    assert.strictEqual(infoInUnit.canSwitch, true);
    assert.strictEqual(infoInUnit.isHighCouncil, true);
    assert.strictEqual(infoInUnit.buttonLabel, 'Estaca Contagem');
    assert.strictEqual(infoInUnit.isDirectSwitch, true);
    assert.strictEqual(infoInUnit.directActionType, 'to_stake');
    setMemoryStakeUser(null);
  });

  it('5. Para Líder do Sumo com mais de 1 unidade: deve ser redirecionado para a página de seleção de unidade (/login?selecao=1)', () => {
    const sumoAccount: UserAccount = {
      id: 'acc_sumo_multi',
      memberId: 'm_sumo_multi',
      memberName: 'Irmão Sumo Multi',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'sumo.multi',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      highCouncilDetails: {
        responsibleUnitId: 'u1',
        responsibleUnitName: 'Ala Barreiro',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro',
        responsibleCounselorName: 'Conselheiro Teste',
        responsibilities: ['VA1'],
        isAuditor: false,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveUserAccount(sumoAccount);

    // Adiciona uma designação ativa com segunda unidade (Ala Eldorado)
    db.saveStakeAssignment({
      id: 'asg_multi',
      stakeId: CONTAGEM_STAKE_ID,
      memberId: sumoAccount.memberId,
      title: 'Acompanhamento Eldorado',
      responsibilityType: 'unidade',
      status: 'active',
      relatedUnitIds: ['u1', 'u2'],
      startDate: '2026-01-01',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const sumoUser: User = {
      id: sumoAccount.id,
      username: sumoAccount.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const info = getUserAccessSwitchInfo(sumoUser);
    assert.strictEqual(info.canSwitch, true);
    assert.strictEqual(info.isHighCouncil, true);
    assert.strictEqual(info.isDirectSwitch, false);
    assert.strictEqual(info.buttonLabel, 'Trocar para outra unidade');
    assert.strictEqual(info.targetHref, '/login?selecao=1');
    assert.strictEqual(info.responsibleUnits.length, 2);
  });

  it('6. Usuário de Unidade regular não deve exibir botão de troca se não tiver privilégio de Estaca', () => {
    const regularUnitUser: User = {
      id: 'usr_regular',
      username: 'barreiro',
      role: 'unidade',
      unitId: 'u1',
    };

    const info = getUserAccessSwitchInfo(regularUnitUser);
    assert.strictEqual(info.canSwitch, false);
  });

  it('7. Sumo Conselheiro promovido para Acesso Geral em Permissões recebe troca para todas as unidades', () => {
    const { account: sumoAccount, invite } = createPendingAccount({
      memberId: 'm_sumo_geral_1',
      memberName: 'Sumo Acesso Geral',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'sumo.geral',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      highCouncilDetails: {
        responsibleUnitId: 'u1',
        responsibleUnitName: 'Ala Barreiro',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
        responsibleCounselorName: 'Conselheiro',
        responsibilities: ['VA1'],
        isAuditor: false,
      },
    });
    activateAccount(invite.token, { email: 'sumo.geral@exemplo.com', password: 'Password123' });

    db.saveUserAccount({
      ...db.getUserAccount(sumoAccount.id)!,
      permissions: {
        accessMode: 'geral',
        modules: { conselho: {}, gestao: {} },
        unitFullAccess: true,
        updatedAt: new Date().toISOString(),
      },
    });

    const sumoUser: User = {
      id: sumoAccount.id,
      username: sumoAccount.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const info = getUserAccessSwitchInfo(sumoUser);
    assert.strictEqual(info.canSwitch, true);
    assert.strictEqual(info.isPresidency, true);
    assert.strictEqual(info.targetHref, '/login?selecao=1');
    assert.ok(info.responsibleUnits.length > 1);
  });
});
