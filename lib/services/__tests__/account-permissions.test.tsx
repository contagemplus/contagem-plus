import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import { createPendingAccount } from '../account-management';
import {
  CONSELHO_MODULE_CARDS,
  GESTAO_MODULE_CARDS,
  canAccessAllStakeUnits,
  canAccessGestaoModule,
  canEditStakeModuleCard,
  extractSumoMemberAssignments,
  getUserResponsibleUnitIds,
  listPermissionCallingGroups,
  resolveAccountPermissions,
  updateAccountPermissions,
} from '../account-permissions';
import { AuthContext } from '@/components/auth-provider';
import { navigationForUser } from '@/components/layout/navigation-items';
import { canManageCouncilMeetings } from '../stake-council';
import { canManageMissionaryGuide } from '../stake-missionary-guide';
import { getUserMissionaryPermissions } from '../stake-mission-coordination';
import { CouncilHeaderScheduleWidget } from '@/components/stake/council/council-header-schedule-widget';
import { CouncilNextMeetingCard } from '@/components/stake/council/council-next-meeting-card';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import PermissoesUsuariosPage from '../../../app/(app)/estaca/gestao/contas/permissoes/page';
import ContasPage from '../../../app/(app)/estaca/gestao/contas/page';
import GestaoClient from '../../../app/(app)/estaca/gestao/gestao-client';
import StakeCouncilMeetingsPage from '../../../app/(app)/estaca/sumo/reunioes/page';
import StakeStewardshipsPage from '../../../app/(app)/estaca/sumo/guia-atuacao/page';
import StakeSpeakingSchedulesPage from '../../../app/(app)/estaca/sumo/escalas/page';
import ConferenciasUnidadesPage from '../../../app/(app)/estaca/sumo/conferencias-unidades/page';
import MordomiasEDesignacoesPage from '../../../app/(app)/estaca/sumo/mordomias/page';
import type { StakeCouncilMeeting, User } from '../../types';

describe('Permissões de Usuários (/estaca/gestao/contas/permissoes)', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. Presidência da Estaca e Secretários recebem Acesso Geral padrão em todo o aplicativo', () => {
    const { stakeGroups } = listPermissionCallingGroups(CONTAGEM_STAKE_ID);
    const presidencyGroup = stakeGroups.find(
      (g) => g.id === 'calling_presidencia_estaca'
    );
    assert.ok(presidencyGroup);
    assert.ok(presidencyGroup.members.length > 0);

    for (const member of presidencyGroup.members) {
      assert.equal(member.isStakePresidencyOrSecretary, true);
      assert.equal(member.permissions.accessMode, 'geral');
      assert.equal(member.permissions.unitFullAccess, true);
      for (const card of CONSELHO_MODULE_CARDS) {
        assert.equal(member.permissions.modules.conselho[card.id], 'alterar');
      }
      for (const card of GESTAO_MODULE_CARDS) {
        assert.equal(member.permissions.modules.gestao[card.id], 'alterar');
      }
    }

    // Cria um Secretário da Estaca para validar padrão Geral também
    const { account: secAcc } = createPendingAccount({
      memberId: 'mem_sec_teste_perm',
      memberName: 'Mateus Secretário Teste',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'mateus.secretario',
      accessArea: 'estaca',
      callingTitle: 'Secretário',
    });

    const secPerm = resolveAccountPermissions(secAcc);
    assert.equal(secPerm.accessMode, 'geral');
  });

  it('2. Sumo Conselho extrai Ala responsável, VA, RT e Mordomias e inicia com modo Restrito configurável', () => {
    createPendingAccount({
      memberId: 'mem_sumo_perm_1',
      memberName: 'Paulo Henrique Sumo',
      memberUnitId: 'u3',
      memberUnitName: 'Ala Industrial',
      username: 'paulo.sumo',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      highCouncilDetails: {
        responsibleUnitId: 'u3',
        responsibleUnitName: 'Ala Industrial',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
        responsibleCounselorName: 'Não registrado',
        responsibilities: ['VA2', 'RT5', 'Autossuficiência'],
        isAuditor: false,
      },
    });

    const { stakeGroups } = listPermissionCallingGroups(CONTAGEM_STAKE_ID);
    const sumoGroup = stakeGroups.find(
      (g) => g.id === 'calling_sumo_conselho'
    );
    assert.ok(sumoGroup);

    const target = sumoGroup.members.find(
      (m) => m.account.username === 'paulo.sumo'
    );
    assert.ok(target);
    assert.equal(target.isHighCouncil, true);
    assert.equal(target.permissions.accessMode, 'restrito');
    assert.equal(target.permissions.unitFullAccess, true);
    assert.equal(target.sumoDetails?.responsibleUnitName, 'Ala Industrial');
    assert.deepEqual(target.sumoDetails?.vaList, ['VA2']);
    assert.deepEqual(target.sumoDetails?.rtList, ['RT5']);
    assert.deepEqual(target.sumoDetails?.stewardships, ['Autossuficiência']);

    const extracted = extractSumoMemberAssignments(target.account, CONTAGEM_STAKE_ID);
    assert.equal(extracted.responsibleUnitName, 'Ala Industrial');
  });

  it('3. updateAccountPermissions alterna Geral/Restrito e persiste alterar, visualizar e indisponível por card', () => {
    const { stakeGroups } = listPermissionCallingGroups(CONTAGEM_STAKE_ID);
    const sumoGroup = stakeGroups.find((g) => g.id === 'calling_sumo_conselho')!;
    const roberto = sumoGroup.members[0];
    assert.ok(roberto);

    // Atualiza cards específicos em modo restrito
    const updatedRestrito = updateAccountPermissions(roberto.account.id, {
      accessMode: 'restrito',
      modules: {
        conselho: {
          reuniao_sumo: 'alterar',
          coordenacao_missionaria: 'visualizar',
          escalas: 'indisponivel',
        },
        gestao: {
          frequencia_retroativa: 'visualizar',
        },
      },
    });

    assert.equal(updatedRestrito.permissions?.accessMode, 'restrito');
    assert.equal(updatedRestrito.permissions?.modules.conselho.reuniao_sumo, 'alterar');
    assert.equal(
      updatedRestrito.permissions?.modules.conselho.coordenacao_missionaria,
      'visualizar'
    );
    assert.equal(updatedRestrito.permissions?.modules.conselho.escalas, 'indisponivel');
    assert.equal(
      updatedRestrito.permissions?.modules.gestao.frequencia_retroativa,
      'visualizar'
    );

    // Alterna para Geral
    const updatedGeral = updateAccountPermissions(roberto.account.id, {
      accessMode: 'geral',
    });
    assert.equal(updatedGeral.permissions?.accessMode, 'geral');
  });

  it('4. Liderança das Unidades mantém unitFullAccess = true para acesso integral à base designada', () => {
    const { unitGroups } = listPermissionCallingGroups(CONTAGEM_STAKE_ID);
    assert.ok(unitGroups.length > 0);
    const barreiro = unitGroups.find((g) => g.unitId === 'u1');
    assert.ok(barreiro);
    assert.ok(barreiro.members.length > 0);

    for (const member of barreiro.members) {
      assert.equal(member.isUnitLeader, true);
      assert.equal(member.permissions.unitFullAccess, true);
    }
  });

  it('5. UI: /estaca/gestao/contas aponta para /estaca/gestao/contas/permissoes e página renderiza chamados e Sumo', () => {
    const contasHtml = renderToStaticMarkup(<ContasPage />);
    assert.match(contasHtml, /\/estaca\/gestao\/contas\/permissoes/);
    assert.doesNotMatch(contasHtml, /Em breve/);

    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);

    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <PermissoesUsuariosPage />
      </StakeScopeProvider>
    );

    assert.match(html, /Permissões de usuários/);
    assert.match(html, /Presidência da Estaca/);
    assert.match(html, /Sumo Conselho/);
    assert.match(html, /Ala responsável:/);
    assert.match(html, /VA:/);
    assert.match(html, /RT:/);
    assert.match(html, /Mordomias:/);
    assert.match(html, /Conselho/);
    assert.match(html, /Gestão/);
    // Usuários renderizam como dropdowns recolhidos por padrão com cabeçalho acessível
    assert.match(html, /id="member-permission-[^"]+" class="t-acc [^"]*" data-open="false"/);
    assert.match(html, /<h4 class="m-0"><button id="member-toggle-[^"]+" type="button" aria-expanded="false" aria-controls="member-panel-[^"]+"/);
    assert.match(html, /id="member-panel-[^"]+" role="region" aria-labelledby="member-toggle-[^"]+" class="t-acc-panel" aria-hidden="true"/);
  });

  it('6. Contas da Unidade não podem ter Acesso Geral e a tela oculta opções de Geral/Módulos para alas/ramos', () => {
    const { unitGroups } = listPermissionCallingGroups(CONTAGEM_STAKE_ID);
    const barreiro = unitGroups.find((g) => g.unitId === 'u1')!;
    const unitMember = barreiro.members[0];
    assert.ok(unitMember);

    // Tentativa de elevar uma conta de unidade para geral deve ser bloqueada para restrito
    const updated = updateAccountPermissions(unitMember.account.id, {
      accessMode: 'geral',
      modules: {
        conselho: { reuniao_sumo: 'alterar' },
        gestao: { gerenciamento_contas: 'alterar' },
      },
    });
    assert.equal(updated.permissions?.accessMode, 'restrito');
    assert.equal(updated.permissions?.unitFullAccess, true);
    for (const c of CONSELHO_MODULE_CARDS) {
      assert.equal(updated.permissions?.modules.conselho[c.id], 'indisponivel');
    }
    for (const c of GESTAO_MODULE_CARDS) {
      assert.equal(updated.permissions?.modules.gestao[c.id], 'indisponivel');
    }

    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <PermissoesUsuariosPage />
      </StakeScopeProvider>
    );

    assert.doesNotMatch(html, new RegExp(`btn-mode-geral-${unitMember.account.id}`));
    assert.doesNotMatch(html, new RegExp(`btn-mode-restrito-${unitMember.account.id}`));
  });

  it('7. Aplicação real de permissões: Presidência tem acesso total; Sumo Conselho fica com 3 menus, sem Gestão, Indicadores escopado e Conselho somente leitura (exceto Coordenação Missionária da própria ala)', () => {
    const { stakeGroups } = listPermissionCallingGroups(CONTAGEM_STAKE_ID);
    const presidencyGroup = stakeGroups.find((g) => g.id === 'calling_presidencia_estaca')!;
    const sumoGroup = stakeGroups.find((g) => g.id === 'calling_sumo_conselho')!;

    const daniloAcc = presidencyGroup.members[0].account;
    const robertoAcc = sumoGroup.members[0].account;

    const presidencyUser: User = {
      id: daniloAcc.memberId,
      username: daniloAcc.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    const sumoUser: User = {
      id: robertoAcc.memberId,
      username: robertoAcc.username,
      role: 'estaca',
      stakeId: CONTAGEM_STAKE_ID,
    };

    // Presidência: 4 itens na barra (inclui Gestão), todas as unidades, edita tudo
    const presNav = navigationForUser(presidencyUser);
    assert.equal(presNav.length, 4);
    assert.ok(presNav.some((n) => n.href === '/estaca/gestao'));
    assert.equal(canAccessGestaoModule(presidencyUser, CONTAGEM_STAKE_ID), true);
    assert.equal(canAccessAllStakeUnits(presidencyUser, CONTAGEM_STAKE_ID), true);
    assert.equal(canManageCouncilMeetings(presidencyUser, CONTAGEM_STAKE_ID), true);
    assert.equal(canManageMissionaryGuide(presidencyUser, CONTAGEM_STAKE_ID), true);

    // Sumo Conselho: apenas 3 itens (sem Gestão), sem acesso à Gestão
    const sumoNav = navigationForUser(sumoUser);
    assert.equal(sumoNav.length, 3);
    assert.equal(sumoNav.some((n) => n.href === '/estaca/gestao'), false);
    assert.deepEqual(
      sumoNav.map((n) => n.href),
      ['/estaca/inicio', '/estaca/sumo', '/estaca/dados']
    );
    assert.equal(canAccessGestaoModule(sumoUser, CONTAGEM_STAKE_ID), false);
    assert.equal(canAccessAllStakeUnits(sumoUser, CONTAGEM_STAKE_ID), false);

    // Responsabilidade apenas pela(s) própria(s) unidade(s)
    const sumoUnits = getUserResponsibleUnitIds(sumoUser, CONTAGEM_STAKE_ID);
    assert.ok(sumoUnits.length >= 1);
    assert.ok(sumoUnits.length < db.getUnitsByStake(CONTAGEM_STAKE_ID).length);

    // Coordenação missionária: como roberto.alves possui "Obra Missionária", inicia liberada para todas as alas
    const missPermsAuto = getUserMissionaryPermissions(sumoUser, CONTAGEM_STAKE_ID);
    assert.equal(missPermsAuto.canEditAll, true);
    assert.equal(
      missPermsAuto.editableUnitIds.length,
      db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false).length
    );

    // Ao restringir explicitamente a Coordenação Missionária para a unidade designada, edita apenas sumoUnits
    updateAccountPermissions(robertoAcc.id, {
      accessMode: 'restrito',
      highCouncilUnitScope: 'assigned_unit',
      highCouncilMissionaryScope: 'assigned_unit',
    });
    const missPerms = getUserMissionaryPermissions(sumoUser, CONTAGEM_STAKE_ID);
    assert.equal(missPerms.canEditAll, false);
    assert.deepEqual(missPerms.editableUnitIds, sumoUnits);

    // Demais módulos do Conselho: somente leitura (não edita)
    for (const cardId of ['reuniao_sumo', 'lideranca', 'guia', 'escalas', 'conferencias_unidades', 'mordomias']) {
      assert.equal(canEditStakeModuleCard(sumoUser, 'conselho', cardId, CONTAGEM_STAKE_ID), false);
    }
    assert.equal(canManageCouncilMeetings(sumoUser, CONTAGEM_STAKE_ID), false);
    assert.equal(canManageMissionaryGuide(sumoUser, CONTAGEM_STAKE_ID), false);

    // UI sob AuthContext do Sumo Conselho: oculta botões de editar/novo e mantém visualização
    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);

    const withAuth = (user: User, node: React.ReactNode) =>
      renderToStaticMarkup(
        <AuthContext.Provider
          value={{ user, login: () => true, logout: () => {}, isLoading: false }}
        >
          <StakeScopeProvider scope={{ stake, units }}>{node}</StakeScopeProvider>
        </AuthContext.Provider>
      );

    const fakeMeeting: StakeCouncilMeeting = {
      id: 'scm_test_1',
      stakeId: CONTAGEM_STAKE_ID,
      date: '2026-12-13',
      time: '06:30',
      meetingFormat: 'online',
      onlineUrl: 'https://zoom.us/j/123',
      status: 'scheduled',
      agendaTopics: ['Pauta'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const nextCardSumoHtml = renderToStaticMarkup(
      <CouncilNextMeetingCard
        meeting={fakeMeeting}
        canManage={canManageCouncilMeetings(sumoUser, CONTAGEM_STAKE_ID)}
        onEdit={() => {}}
        onOpenMinute={() => {}}
      />
    );
    assert.doesNotMatch(nextCardSumoHtml, /Editar programação/);
    assert.match(nextCardSumoHtml, /Ata da reunião/);

    const scheduleWidgetSumoHtml = renderToStaticMarkup(
      <CouncilHeaderScheduleWidget
        stakeId={CONTAGEM_STAKE_ID}
        canEdit={canManageCouncilMeetings(sumoUser, CONTAGEM_STAKE_ID)}
      />
    );
    assert.doesNotMatch(scheduleWidgetSumoHtml, />Editar</);

    const reunioesSumoHtml = withAuth(sumoUser, <StakeCouncilMeetingsPage />);
    assert.doesNotMatch(reunioesSumoHtml, /Nova Ata \/ Reunião/);

    const guiaSumoHtml = withAuth(sumoUser, <StakeStewardshipsPage />);
    assert.doesNotMatch(guiaSumoHtml, /Editar textos do Guia/);

    const escalasSumoHtml = withAuth(sumoUser, <StakeSpeakingSchedulesPage />);
    assert.doesNotMatch(escalasSumoHtml, /Editar escala/);

    const confUnidadesSumoHtml = withAuth(sumoUser, <ConferenciasUnidadesPage />);
    assert.doesNotMatch(confUnidadesSumoHtml, /Gerenciar Conferências/);
    assert.doesNotMatch(confUnidadesSumoHtml, /Agendar Primeira Conferência/);

    const mordomiasSumoHtml = withAuth(sumoUser, <MordomiasEDesignacoesPage />);
    assert.doesNotMatch(mordomiasSumoHtml, /Editar mordomias e textos/);
    assert.doesNotMatch(mordomiasSumoHtml, /Gerenciar líderes/);

    const gestaoSumoHtml = withAuth(sumoUser, <GestaoClient />);
    assert.doesNotMatch(gestaoSumoHtml, /card-gerenciamento-contas/);

    // UI sob AuthContext da Presidência: botões continuam visíveis
    const guiaPresHtml = withAuth(presidencyUser, <StakeStewardshipsPage />);
    assert.match(guiaPresHtml, /Editar textos do Guia/);
    const escalasPresHtml = withAuth(presidencyUser, <StakeSpeakingSchedulesPage />);
    assert.match(escalasPresHtml, /Editar escala/);
    const confUnidadesPresHtml = withAuth(presidencyUser, <ConferenciasUnidadesPage />);
    assert.match(confUnidadesPresHtml, /Gerenciar Conferências/);
    const mordomiasPresHtml = withAuth(presidencyUser, <MordomiasEDesignacoesPage />);
    assert.match(mordomiasPresHtml, /Editar mordomias e textos/);
    assert.match(mordomiasPresHtml, /Gerenciar líderes/);

    // Alteração granular pela tela de permissões libera imediatamente em runtime
    updateAccountPermissions(robertoAcc.id, {
      accessMode: 'restrito',
      modules: {
        conselho: { escalas: 'alterar' },
        gestao: { gerenciamento_contas: 'visualizar' },
      },
    });
    assert.equal(canEditStakeModuleCard(sumoUser, 'conselho', 'escalas', CONTAGEM_STAKE_ID), true);
    assert.equal(canAccessGestaoModule(sumoUser, CONTAGEM_STAKE_ID), true);
    assert.equal(navigationForUser(sumoUser).length, 4);
  });

  it('8. Conformidade MD3, WCAG 2.2 AA e GestaoModuleGuard em todas as subpáginas de Gerenciamento de Contas', () => {
    const rootDir = process.cwd();
    const pages = [
      path.join(rootDir, 'app', '(app)', 'estaca', 'gestao', 'contas', 'page.tsx'),
      path.join(rootDir, 'app', '(app)', 'estaca', 'gestao', 'contas', 'novo', 'page.tsx'),
      path.join(rootDir, 'app', '(app)', 'estaca', 'gestao', 'contas', 'editar', 'page.tsx'),
      path.join(rootDir, 'app', '(app)', 'estaca', 'gestao', 'contas', 'permissoes', 'page.tsx'),
      path.join(rootDir, 'app', '(app)', 'estaca', 'gestao', 'contas', 'recuperar', 'page.tsx'),
    ];

    for (const filePath of pages) {
      const source = fs.readFileSync(filePath, 'utf8');
      assert.match(source, /GestaoModuleGuard/, `${path.basename(filePath)} deve proteger a rota com GestaoModuleGuard`);
      assert.doesNotMatch(source, /\bdark:/, `${path.basename(filePath)} não pode conter classes dark:*`);
      assert.doesNotMatch(source, /bg-emerald-600/, `${path.basename(filePath)} não deve usar bg-emerald-600 (contraste insuficiente)`);
    }

    const contasSource = fs.readFileSync(pages[0], 'utf8');
    assert.doesNotMatch(contasSource, /w-12 h-12 rounded-2xl/, 'Ícones decorativos da Central de Contas devem usar rounded-full');

    const permissoesSource = fs.readFileSync(pages[3], 'utf8');
    assert.match(permissoesSource, /<h3 className="m-0">\s*<button/);
    assert.match(permissoesSource, /<h4 className="m-0">\s*<button/);
    assert.doesNotMatch(permissoesSource, /text-\[10px\]|text-\[11px\]/);

    const globalsCss = fs.readFileSync(path.join(rootDir, 'app', 'globals.css'), 'utf8');
    assert.match(globalsCss, /\.t-acc\[data-open="true"\] > \.t-acc-panel/);
    assert.match(globalsCss, /\.t-acc\[data-open="true"\] > \.t-acc-panel > \.t-acc-panel-inner/);
    assert.match(globalsCss, /\.t-acc\[data-open="true"\] > :not\(\.t-acc-panel\) \.t-acc-chevron/);
  });
});
