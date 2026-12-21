import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  activateAccount,
  createPendingAccount,
  deactivateUserAccount,
  resolveMemberAutoCalling,
  updateUserAccount,
} from '../account-management';
import {
  getHomePathForUser,
  getUnitAccessScopeForAccount,
  isAllowedPathForMissionaryOnlyUser,
  isMissionaryCoordinationOnlyUser,
  resolveAccountPermissions,
  updateAccountPermissions,
} from '../account-permissions';
import { getUserAccessSwitchInfo } from '../access-switching';
import { getUserMissionaryPermissions } from '../stake-mission-coordination';
import { navigationForUser } from '../../../components/layout/navigation-items';
import { User } from '../../types';

describe('Acesso exclusivo à Coordenação Missionária Guiada por unidade', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. Cria e ativa conta de membro de uma ala com acesso exclusivo à Coordenação Missionária de outra ala', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    assert.ok(units.length >= 2, 'Estaca deve ter ao menos 2 unidades ativas');

    const homeUnit = units[0];
    const targetUnit = units[1];
    const member = db.getMembers(homeUnit.id)[0];
    assert.ok(member, 'Membro da ala de origem deve existir');

    const { account, invite } = createPendingAccount({
      memberId: member.id,
      memberName: member.fullName,
      memberUnitId: homeUnit.id,
      memberUnitName: homeUnit.name,
      username: 'lider.missao.outraala',
      accessArea: 'unidade',
      unitId: targetUnit.id,
      unitAccessScope: 'missionary_coordination',
      callingTitle: 'Conselheiro no Quórum de Élderes',
      stakeId: CONTAGEM_STAKE_ID,
    });

    assert.strictEqual(account.unitId, targetUnit.id);
    assert.strictEqual(account.memberUnitId, homeUnit.id);
    assert.strictEqual(getUnitAccessScopeForAccount(account), 'missionary_coordination');

    const initialPerms = resolveAccountPermissions(account);
    assert.strictEqual(initialPerms.accessMode, 'restrito');
    assert.strictEqual(initialPerms.unitAccessScope, 'missionary_coordination');
    assert.strictEqual(initialPerms.unitFullAccess, false);
    for (const level of Object.values(initialPerms.modules.conselho)) {
      assert.strictEqual(level, 'indisponivel');
    }
    for (const level of Object.values(initialPerms.modules.gestao)) {
      assert.strictEqual(level, 'indisponivel');
    }

    const activated = activateAccount(invite.token, {
      email: 'missao@exemplo.com',
      password: 'SenhaForte123',
    });
    const activatedUser = db.getUser(activated.account.username) || null;
    assert.ok(activatedUser, 'Usuário ativado deve existir no storage');
    assert.strictEqual(activatedUser.role, 'unidade');
    assert.strictEqual(activatedUser.unitId, targetUnit.id);
  });

  it('2. Identifica usuário restrito à coordenação missionária, rota inicial e oculta barra de navegação', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    const targetUnit = units[0];
    const member = db.getMembers(targetUnit.id)[0];

    const { invite } = createPendingAccount({
      memberId: member.id,
      memberName: member.fullName,
      memberUnitId: targetUnit.id,
      memberUnitName: targetUnit.name,
      username: 'missao.exclusiva',
      accessArea: 'unidade',
      unitId: targetUnit.id,
      unitAccessScope: 'missionary_coordination',
      callingTitle: 'Líder da Missão da Ala',
      stakeId: CONTAGEM_STAKE_ID,
    });

    activateAccount(invite.token, {
      email: 'missao2@exemplo.com',
      password: 'SenhaForte123',
    });
    const missionaryUser = db.getUser('missao.exclusiva') || null;
    assert.ok(missionaryUser);

    assert.strictEqual(isMissionaryCoordinationOnlyUser(missionaryUser, CONTAGEM_STAKE_ID), true);
    assert.strictEqual(getHomePathForUser(missionaryUser), '/unidade/membros/missao');
    assert.deepStrictEqual(navigationForUser(missionaryUser), []);

    // Conta padrão da unidade (acesso completo)
    const fullUnitUser = db.getUser(targetUnit.id) || {
      id: `usr_${targetUnit.id}`,
      username: targetUnit.id,
      role: 'unidade' as const,
      unitId: targetUnit.id,
      stakeId: CONTAGEM_STAKE_ID,
    };
    assert.strictEqual(isMissionaryCoordinationOnlyUser(fullUnitUser, CONTAGEM_STAKE_ID), false);
    assert.strictEqual(getHomePathForUser(fullUnitUser), '/unidade/dashboard');
    assert.ok(navigationForUser(fullUnitUser).length >= 4);

    // Conta da Estaca
    const stakeUser: User = {
      id: 'usr_estaca',
      username: 'estaca',
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };
    assert.strictEqual(isMissionaryCoordinationOnlyUser(stakeUser, CONTAGEM_STAKE_ID), false);
    assert.strictEqual(getHomePathForUser(stakeUser), '/estaca/inicio');
  });

  it('3. Permite apenas Coordenação Missionária, Perfil (visualização) e Histórico Individual', () => {
    const allowedPaths = [
      '/unidade/membros/missao',
      '/unidade/membros/missao/reuniao',
      '/unidade/membros/missao/reuniao/m_1',
      '/unidade/perfil',
      '/unidade/membros/mem_1/historico',
    ];
    for (const p of allowedPaths) {
      assert.strictEqual(isAllowedPathForMissionaryOnlyUser(p), true, `Esperava permitido: ${p}`);
    }

    const blockedPaths = [
      '/unidade/dashboard',
      '/unidade/membros',
      '/unidade/membros/familias',
      '/unidade/membros/chamados',
      '/unidade/membros/mem_1',
      '/unidade/indicadores',
      '/unidade/frequencia',
      '/unidade/notificacoes',
      '/unidade/perfil/editar',
    ];
    for (const p of blockedPaths) {
      assert.strictEqual(isAllowedPathForMissionaryOnlyUser(p), false, `Esperava bloqueado: ${p}`);
    }
  });

  it('4. Impede troca de unidade e limita edição missionária exclusivamente à unidade vinculada', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    const targetUnit = units[1] || units[0];
    const member = db.getMembers(targetUnit.id)[0];

    const { invite } = createPendingAccount({
      memberId: member.id,
      memberName: member.fullName,
      memberUnitId: targetUnit.id,
      memberUnitName: targetUnit.name,
      username: 'conselheiro.elderes',
      accessArea: 'unidade',
      unitId: targetUnit.id,
      unitAccessScope: 'missionary_coordination',
      callingTitle: 'Conselheiro no Quórum de Élderes',
      stakeId: CONTAGEM_STAKE_ID,
    });

    activateAccount(invite.token, {
      email: 'elderes@exemplo.com',
      password: 'SenhaForte123',
    });
    const user = db.getUser('conselheiro.elderes') || null;
    assert.ok(user);

    // Mesmo contendo "Conselheiro" no chamado, usuário de unidade não pode trocar de unidade/estaca
    const switchInfo = getUserAccessSwitchInfo(user);
    assert.strictEqual(switchInfo.canSwitch, false);
    assert.strictEqual(switchInfo.isPresidency, false);

    const missPerms = getUserMissionaryPermissions(user, CONTAGEM_STAKE_ID);
    assert.deepStrictEqual(missPerms.editableUnitIds, [targetUnit.id]);
    assert.strictEqual(missPerms.canEditAll, false);
  });

  it('5. Não sobrescreve nem apaga chamados executivos da unidade ao criar, editar ou desativar conta missionária', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    const targetUnit = units[0];
    const members = db.getMembers(targetUnit.id);
    assert.ok(members.length >= 2);

    const executiveCallings = db.getUnitCallings(targetUnit.id);
    const bishopCalling = executiveCallings.find((c) => c.title.toLowerCase() === 'bispo') || executiveCallings[0];
    assert.ok(bishopCalling, 'Deve existir chamado executivo inicial na unidade');

    const snapshotBefore = JSON.stringify(db.getUnitCallings(targetUnit.id));

    const memberForMission = members.find((m) => m.id !== bishopCalling.memberId) || members[0];
    const { account, invite } = createPendingAccount({
      memberId: memberForMission.id,
      memberName: memberForMission.fullName,
      memberUnitId: targetUnit.id,
      memberUnitName: targetUnit.name,
      username: 'secretario.missao.seguro',
      accessArea: 'unidade',
      unitId: targetUnit.id,
      unitAccessScope: 'missionary_coordination',
      callingTitle: 'Primeiro Conselheiro no Quórum de Élderes',
      stakeId: CONTAGEM_STAKE_ID,
    });

    activateAccount(invite.token, {
      email: 'seguro@exemplo.com',
      password: 'SenhaForte123',
    });
    updateUserAccount(account.id, { callingTitle: 'Líder da Missão da Ala' });
    deactivateUserAccount(account.id);

    const snapshotAfter = JSON.stringify(db.getUnitCallings(targetUnit.id));
    assert.strictEqual(snapshotAfter, snapshotBefore);
  });

  it('6. Alterna escopo via updateAccountPermissions mantendo acesso restrito da unidade', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    const targetUnit = units[0];
    const member = db.getMembers(targetUnit.id)[0];

    const { account } = createPendingAccount({
      memberId: member.id,
      memberName: member.fullName,
      memberUnitId: targetUnit.id,
      memberUnitName: targetUnit.name,
      username: 'toggle.escopo',
      accessArea: 'unidade',
      unitId: targetUnit.id,
      unitAccessScope: 'full',
      callingTitle: 'Secretário',
      stakeId: CONTAGEM_STAKE_ID,
    });

    const restricted = updateAccountPermissions(account.id, {
      accessMode: 'geral',
      unitAccessScope: 'missionary_coordination',
    });
    assert.strictEqual(restricted.permissions?.accessMode, 'restrito');
    assert.strictEqual(restricted.permissions?.unitAccessScope, 'missionary_coordination');
    assert.strictEqual(restricted.permissions?.unitFullAccess, false);
    assert.strictEqual(restricted.permissions?.modules.conselho.coordenacao_missionaria, 'indisponivel');

    const restoredFull = updateAccountPermissions(account.id, {
      accessMode: 'restrito',
      unitAccessScope: 'full',
    });
    assert.strictEqual(restoredFull.permissions?.accessMode, 'restrito');
    assert.strictEqual(restoredFull.permissions?.unitAccessScope, 'full');
    assert.strictEqual(restoredFull.permissions?.unitFullAccess, true);
  });

  it('7. Verificação estática de TopBar mantém Perfil da Unidade e Sair visíveis, oculta Notificações e oculta TopBar no Histórico', () => {
    const topBarPath = path.resolve(process.cwd(), 'components/layout/top-bar.tsx');
    const source = fs.readFileSync(topBarPath, 'utf-8');

    const perfilGuardIdx = source.indexOf('href="/unidade/perfil"');
    assert.ok(perfilGuardIdx > 0);
    const perfilSnippetBefore = source.slice(Math.max(0, perfilGuardIdx - 120), perfilGuardIdx);
    assert.ok(
      perfilSnippetBefore.includes("user?.role === 'unidade' && (") &&
        !perfilSnippetBefore.includes('!isMissionaryOnly'),
      'Perfil da Unidade deve continuar acessível no cabeçalho para usuário restrito à coordenação missionária'
    );

    const notifGuardIdx = source.indexOf('href="/unidade/notificacoes"');
    assert.ok(notifGuardIdx > 0);
    const notifSnippetBefore = source.slice(Math.max(0, notifGuardIdx - 120), notifGuardIdx);
    assert.ok(
      notifSnippetBefore.includes('!isMissionaryOnly'),
      'Notificações da unidade devem ficar ocultas para usuário restrito à coordenação missionária'
    );

    assert.ok(
      source.includes('isMissionaryOnly && isMemberHistoryPath'),
      'TopBar deve ser ocultada quando usuário restrito estiver no Histórico Individual'
    );
  });

  it('8. Autopreenchimento resolve chamados reais da unidade (incluindo genéricos, fallback de ala e Estaca) e retorna null sem chamado', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    assert.ok(units.length >= 2);
    const homeUnit = units[0];
    const targetUnit = units[1];
    const homeMembers = db.getMembers(homeUnit.id);
    assert.ok(homeMembers.length >= 4);

    // 8.1 Chamado de Líder da Missão da Ala + Quórum de Élderes (prioriza Líder da Missão da Ala no escopo missionário)
    const nowIso = new Date().toISOString();
    const missionLeaderMember = homeMembers[0];
    db.saveUnitCalling({
      id: 'uc_test_elder',
      unitId: homeUnit.id,
      organization: 'Quórum de Élderes',
      title: 'Primeiro Conselheiro no Quórum de Élderes',
      memberId: missionLeaderMember.id,
      memberName: missionLeaderMember.fullName,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    db.saveUnitCalling({
      id: 'uc_test_mission_leader',
      unitId: homeUnit.id,
      organization: 'Missionários de Ala',
      title: 'Líder da Missão da Ala',
      memberId: missionLeaderMember.id,
      memberName: missionLeaderMember.fullName,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const resolvedMission = resolveMemberAutoCalling({
      memberId: missionLeaderMember.id,
      memberName: missionLeaderMember.fullName,
      memberUnitId: homeUnit.id,
      accessArea: 'unidade',
      targetUnitId: homeUnit.id,
      unitName: homeUnit.name,
      unitAccessScope: 'missionary_coordination',
      stakeId: CONTAGEM_STAKE_ID,
    });
    assert.ok(resolvedMission);
    assert.strictEqual(resolvedMission.callingTitle, 'Líder da Missão da Ala');
    assert.strictEqual(resolvedMission.source, 'unit_calling');
    assert.ok(resolvedMission.detectedCallings.length >= 2);

    // 8.2 Chamado genérico ("Presidente" na Sociedade de Socorro) formatado com a organização
    const rsMember = homeMembers[1];
    db.saveUnitCalling({
      id: 'uc_test_rs_pres',
      unitId: homeUnit.id,
      organization: 'Sociedade de Socorro',
      title: 'Presidente',
      memberId: rsMember.id,
      memberName: rsMember.fullName,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const resolvedRs = resolveMemberAutoCalling({
      memberId: rsMember.id,
      memberName: rsMember.fullName,
      memberUnitId: homeUnit.id,
      accessArea: 'unidade',
      targetUnitId: homeUnit.id,
      unitName: homeUnit.name,
      unitAccessScope: 'missionary_coordination',
      stakeId: CONTAGEM_STAKE_ID,
    });
    assert.ok(resolvedRs);
    assert.strictEqual(resolvedRs.callingTitle, 'Presidente da Sociedade de Socorro');

    // 8.3 Membro de Ala A recebendo acesso à Coordenação Missionária na Ala B (fallback para chamado da Ala A)
    const crossUnitResolved = resolveMemberAutoCalling({
      memberId: rsMember.id,
      memberName: rsMember.fullName,
      memberUnitId: homeUnit.id,
      accessArea: 'unidade',
      targetUnitId: targetUnit.id,
      unitName: targetUnit.name,
      unitAccessScope: 'missionary_coordination',
      stakeId: CONTAGEM_STAKE_ID,
    });
    assert.ok(crossUnitResolved);
    assert.strictEqual(crossUnitResolved.callingTitle, 'Presidente da Sociedade de Socorro');
    assert.strictEqual(crossUnitResolved.source, 'member_unit_calling');

    // 8.4 Chamado executivo mapeado para opção canônica de getUnitCallingOptions no escopo full
    const execMember = homeMembers[2];
    db.saveUnitCalling({
      id: 'uc_test_exec_1c',
      unitId: homeUnit.id,
      organization: 'Bispado e Secretários',
      title: 'Primeiro Conselheiro no Bispado',
      memberId: execMember.id,
      memberName: execMember.fullName,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const resolvedExec = resolveMemberAutoCalling({
      memberId: execMember.id,
      memberName: execMember.fullName,
      memberUnitId: homeUnit.id,
      accessArea: 'unidade',
      targetUnitId: homeUnit.id,
      unitName: homeUnit.name,
      unitAccessScope: 'full',
      stakeId: CONTAGEM_STAKE_ID,
    });
    assert.ok(resolvedExec);
    assert.strictEqual(resolvedExec.callingTitle, 'Primeiro Conselheiro');

    // 8.5 Chamado na Estaca mapeado para STAKE_CALLING_OPTIONS
    const stakeMember = homeMembers[3];
    db.saveStakeLeadershipCalling({
      id: 'sc_test_1c',
      unitId: CONTAGEM_STAKE_ID,
      organization: 'Presidência da Estaca',
      title: '1º Conselheiro na Presidência da Estaca',
      memberId: stakeMember.id,
      memberName: stakeMember.fullName,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const resolvedStake = resolveMemberAutoCalling({
      memberId: stakeMember.id,
      memberName: stakeMember.fullName,
      memberUnitId: homeUnit.id,
      accessArea: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    });
    assert.ok(resolvedStake);
    assert.strictEqual(resolvedStake.callingTitle, 'Primeiro Conselheiro');
    assert.strictEqual(resolvedStake.source, 'stake_calling');

    // 8.6 Membro sem nenhum chamado cadastrado retorna null
    const noCallingResolved = resolveMemberAutoCalling({
      memberId: 'mem_sem_chamado_inexistente',
      memberName: 'Pessoa Sem Chamado',
      memberUnitId: homeUnit.id,
      accessArea: 'unidade',
      targetUnitId: homeUnit.id,
      unitName: homeUnit.name,
      unitAccessScope: 'missionary_coordination',
      stakeId: CONTAGEM_STAKE_ID,
    });
    assert.strictEqual(noCallingResolved, null);
  });
});
