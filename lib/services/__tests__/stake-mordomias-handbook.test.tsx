import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import { createPendingAccount, ensureDefaultLeaderAccounts } from '../account-management';
import { STEWARDSHIP_ORGANIZATIONS } from '../../constants/account-management';
import {
  OFFICIAL_STEWARDSHIPS,
  GENERAL_HANDBOOK_ORDER_SECTIONS,
  resolvePresidencySupervisors,
  resolveStewardshipLeaders,
  resolveAllStewardshipLeaders,
  getEffectiveStewardships,
  getEffectiveHandbookSections,
  saveStewardshipPresidencyAssignments,
  saveStewardshipOverride,
  resetSingleStewardshipOverride,
  saveHandbookSectionOverride,
  resetAllStewardshipHandbookOverrides,
} from '../stake-stewardships-handbook';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import MordomiasEDesignacoesPage from '../../../app/(app)/estaca/sumo/mordomias/page';
import EditarMordomiasEGuiaPage from '../../../app/(app)/estaca/sumo/mordomias/editar/page';

describe('Mordomias e Designações (/estaca/sumo/mordomias)', () => {
  beforeEach(() => {
    db.resetDemoData();
    resetAllStewardshipHandbookOverrides(CONTAGEM_STAKE_ID);
  });

  it('1. organiza todas as 20 mordomias nos 3 grupos oficiais da Presidência da Estaca', () => {
    assert.equal(OFFICIAL_STEWARDSHIPS.length, 20);

    const byGroup = {
      presidente: OFFICIAL_STEWARDSHIPS.filter((i) => i.presidencyGroup === 'presidente'),
      primeiro_conselheiro: OFFICIAL_STEWARDSHIPS.filter(
        (i) => i.presidencyGroup === 'primeiro_conselheiro'
      ),
      segundo_conselheiro: OFFICIAL_STEWARDSHIPS.filter(
        (i) => i.presidencyGroup === 'segundo_conselheiro'
      ),
    };

    assert.equal(byGroup.presidente.length, 5);
    assert.equal(byGroup.primeiro_conselheiro.length, 8);
    assert.equal(byGroup.segundo_conselheiro.length, 7);

    // Verifica que todas as mordomias não-auditoria existem em STEWARDSHIP_ORGANIZATIONS (/contas/editar)
    const orgCodes = new Set<string>(STEWARDSHIP_ORGANIZATIONS.map((o) => o.code));
    for (const item of OFFICIAL_STEWARDSHIPS) {
      if (!item.isAuditorStewardship) {
        assert.ok(
          orgCodes.has(item.code),
          `Mordomia "${item.title}" (code="${item.code}") deve existir em STEWARDSHIP_ORGANIZATIONS`
        );
      }
    }
  });

  it('2. resolve nomes reais da Presidência da Estaca e líderes responsáveis das contas (inclusive Auditoria via isAuditor)', () => {
    // Semeia contas padrão da Estaca antes de criar contas adicionais no teste
    ensureDefaultLeaderAccounts();

    // Cria conta de 1º Conselheiro e Sumo Conselheiro com mordomias e auditoria
    createPendingAccount({
      memberId: 'mem_1cons_test',
      memberName: 'Marcos Vinícius Conselheiro',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'marcos.conselheiro',
      accessArea: 'estaca',
      callingTitle: 'Primeiro Conselheiro',
    });

    createPendingAccount({
      memberId: 'mem_sumo_thf_aud',
      memberName: 'André Luiz Auditor',
      memberUnitId: 'u3',
      memberUnitName: 'Ala Industrial',
      username: 'andre.auditor',
      phone: '(31) 99111-2233',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      highCouncilDetails: {
        responsibleUnitId: 'u3',
        responsibleUnitName: 'Ala Industrial',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
        responsibleCounselorName: 'Marcos Vinícius Conselheiro',
        responsibilities: ['Centro do FamilySearch', 'Reativação', 'Aprovador de despesas da estaca'],
        isAuditor: true,
      },
    });

    const supervisors = resolvePresidencySupervisors(CONTAGEM_STAKE_ID);
    assert.equal(supervisors.presidente.leaderName, 'Danilo Soares da Silva');
    assert.equal(supervisors.primeiro_conselheiro.leaderName, 'Marcos Vinícius Conselheiro');

    // Obra Missionária já vem com Roberto Alves de Souza nas contas padrão
    const obraItem = OFFICIAL_STEWARDSHIPS.find((i) => i.id === 'mord_obra_missionaria')!;
    const obraLeaders = resolveStewardshipLeaders(CONTAGEM_STAKE_ID, obraItem);
    assert.ok(obraLeaders.some((l) => l.name === 'Roberto Alves de Souza'));

    // THF / FamilySearch, Reativação, Aprovador de despesas e Auditoria (via isAuditor) resolvem André Luiz Auditor
    const allMap = resolveAllStewardshipLeaders(CONTAGEM_STAKE_ID);
    assert.ok(
      allMap.get('mord_thf_familysearch')?.some((l) => l.name === 'André Luiz Auditor')
    );
    assert.ok(
      allMap.get('mord_reativacao')?.some((l) => l.name === 'André Luiz Auditor')
    );
    assert.ok(
      allMap.get('mord_aprovador_despesas')?.some((l) => l.name === 'André Luiz Auditor')
    );
    assert.ok(
      allMap.get('mord_auditoria')?.some((l) => l.name === 'André Luiz Auditor')
    );
  });

  it('3. Guia do Manual Geral segue ordem numérica estrita e inclui seções essenciais 1, 4 e 6', () => {
    for (let i = 1; i < GENERAL_HANDBOOK_ORDER_SECTIONS.length; i++) {
      assert.ok(
        GENERAL_HANDBOOK_ORDER_SECTIONS[i].orderNumber >
          GENERAL_HANDBOOK_ORDER_SECTIONS[i - 1].orderNumber,
        'Capítulos do Manual Geral devem estar em ordem crescente'
      );
    }

    const coreChapters = GENERAL_HANDBOOK_ORDER_SECTIONS.filter((s) => s.isCoreFoundation).map(
      (s) => s.orderNumber
    );
    assert.deepEqual(coreChapters, [1, 4, 6]);

    // Todos os links apontam para domínios oficiais da Igreja
    for (const item of OFFICIAL_STEWARDSHIPS) {
      assert.ok(item.handbookLinks.length > 0);
      for (const link of item.handbookLinks) {
        assert.match(link.url, /^https:\/\/(www\.|gcn\.)?churchofjesuschrist\.org(\/|$)/);
      }
    }
  });

  it('4. permite alterar atribuição à Presidência, editar textos e restaurar individualmente ou por completo', () => {
    // 1. Editar textos de Comunicação
    saveStewardshipOverride(CONTAGEM_STAKE_ID, 'mord_comunicacao', {
      title: 'Comunicação da Estaca (Customizada)',
      summary: 'Resumo personalizado para a estaca.',
    });

    // 2. Reatribuir Comunicação -> presidente e Reativação -> primeiro_conselheiro sem perder textos editados
    saveStewardshipPresidencyAssignments(CONTAGEM_STAKE_ID, {
      mord_comunicacao: 'presidente',
      mord_reativacao: 'primeiro_conselheiro',
    });

    const afterReassign = getEffectiveStewardships(CONTAGEM_STAKE_ID);
    const comunicacao = afterReassign.find((i) => i.id === 'mord_comunicacao')!;
    const reativacao = afterReassign.find((i) => i.id === 'mord_reativacao')!;

    assert.equal(comunicacao.presidencyGroup, 'presidente');
    assert.equal(comunicacao.title, 'Comunicação da Estaca (Customizada)');
    assert.equal(comunicacao.summary, 'Resumo personalizado para a estaca.');
    assert.equal(reativacao.presidencyGroup, 'primeiro_conselheiro');

    // 3. Restaurar apenas mord_comunicacao não afeta mord_reativacao
    resetSingleStewardshipOverride(CONTAGEM_STAKE_ID, 'mord_comunicacao');
    const afterSingleReset = getEffectiveStewardships(CONTAGEM_STAKE_ID);
    assert.equal(
      afterSingleReset.find((i) => i.id === 'mord_comunicacao')?.presidencyGroup,
      'segundo_conselheiro'
    );
    assert.equal(
      afterSingleReset.find((i) => i.id === 'mord_comunicacao')?.title,
      'Comunicação'
    );
    assert.equal(
      afterSingleReset.find((i) => i.id === 'mord_reativacao')?.presidencyGroup,
      'primeiro_conselheiro'
    );

    // 4. Editar seção do Manual Geral e restaurar tudo ao padrão original
    saveHandbookSectionOverride(CONTAGEM_STAKE_ID, 'gh_cap_1', {
      title: 'Título Personalizado Cap. 1',
    });
    assert.equal(
      getEffectiveHandbookSections(CONTAGEM_STAKE_ID).find((s) => s.id === 'gh_cap_1')?.title,
      'Título Personalizado Cap. 1'
    );

    resetAllStewardshipHandbookOverrides(CONTAGEM_STAKE_ID);
    const afterFullReset = getEffectiveStewardships(CONTAGEM_STAKE_ID);
    assert.equal(
      afterFullReset.find((i) => i.id === 'mord_reativacao')?.presidencyGroup,
      'presidente'
    );
    assert.equal(
      getEffectiveHandbookSections(CONTAGEM_STAKE_ID).find((s) => s.id === 'gh_cap_1')?.title,
      'O Plano de Deus e Seu Papel na Obra de Salvação e Exaltação'
    );
  });

  it('5. UI renderiza cabeçalho com atalho de edição, 3 grupos da Presidência, líderes e página de edição', () => {
    const scope = {
      stake: db.getStake(CONTAGEM_STAKE_ID)!,
      units: db.getUnitsByStake(CONTAGEM_STAKE_ID),
    };

    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={scope}>
        <MordomiasEDesignacoesPage />
      </StakeScopeProvider>
    );

    assert.match(html, /Mordomias e Designações/);
    assert.match(html, /\/estaca\/sumo\/mordomias\/editar/);
    assert.match(html, /Editar mordomias e textos/);
    assert.match(html, /Presidente da Estaca/);
    assert.match(html, /Primeiro Conselheiro/);
    assert.match(html, /Segundo Conselheiro/);
    assert.match(html, /Danilo Soares da Silva/);
    assert.match(html, /Roberto Alves de Souza/);
    assert.match(html, /Sociedade de Socorro/);
    assert.match(html, /Templo e História da Família \/ Centro do FamilySearch/);
    assert.match(html, /ORM \(Rapazes e Moças\)/);
    assert.match(html, /Aprovador de Despesas da Estaca/);
    assert.match(html, /Auditoria \(ECA\)/);
    assert.match(html, /Guia de Estudo do Manual Geral \(na Ordem Oficial\)/);
    assert.match(html, /Capítulo 1/);
    assert.match(html, /Capítulo 4/);
    assert.match(html, /Capítulo 6/);
    assert.match(html, /handbooks-and-callings\?lang=por/);
    assert.match(html, /6-stake-leadership\?lang=por/);

    // Renderiza também a página dedicada de edição
    const editHtml = renderToStaticMarkup(
      <StakeScopeProvider scope={scope}>
        <EditarMordomiasEGuiaPage />
      </StakeScopeProvider>
    );

    assert.match(editHtml, /Editar Mordomias e Guia/);
    assert.match(editHtml, /Atribuição à Presidência/);
    assert.match(editHtml, /Textos das Mordomias/);
    assert.match(editHtml, /Textos do Manual Geral/);
    assert.match(editHtml, /Restaurar Padrão Geral/);
    assert.match(editHtml, /Salvar distribuição/);
  });

  it('6. inclui o tópico Ordenanças logo abaixo de Membros Solteiros com 7 subtópicos práticos em dropdown e textos exatos', () => {
    const idxSingle = GENERAL_HANDBOOK_ORDER_SECTIONS.findIndex(
      (s) => s.id === 'gh_caps_14_15'
    );
    const idxOrdinances = GENERAL_HANDBOOK_ORDER_SECTIONS.findIndex(
      (s) => s.id === 'gh_cap_18_ordenancas'
    );
    const idxMusic = GENERAL_HANDBOOK_ORDER_SECTIONS.findIndex(
      (s) => s.id === 'gh_caps_19_20'
    );

    assert.ok(idxSingle >= 0);
    assert.equal(idxOrdinances, idxSingle + 1);
    assert.equal(idxMusic, idxOrdinances + 1);

    const section = GENERAL_HANDBOOK_ORDER_SECTIONS[idxOrdinances];
    assert.equal(section.title, 'Ordenanças');
    assert.equal(section.renderKeyPointsAsDropdown, true);

    const expectedSubtopics = [
      'Dar nome e bênção a crianças',
      'Conferir o sacerdócio e ordenar a um ofício',
      'Designação de membros para servir em chamados',
      'Dedicação do lar',
      'Dedicação de sepulturas',
      'Desobrigar os membros de chamados na Igreja',
      'Apoiar os membros em seus chamados na Igreja',
    ];
    assert.deepEqual(
      section.keyPoints.map((k) => k.heading),
      expectedSubtopics
    );

    // Preserva renderKeyPointsAsDropdown após personalizar textos no editor
    saveHandbookSectionOverride(CONTAGEM_STAKE_ID, 'gh_cap_18_ordenancas', {
      subtitle: 'Subtítulo customizado de Ordenanças',
    });
    const effectiveSection = getEffectiveHandbookSections(CONTAGEM_STAKE_ID).find(
      (s) => s.id === 'gh_cap_18_ordenancas'
    )!;
    assert.equal(effectiveSection.renderKeyPointsAsDropdown, true);

    // Verifica texto exato copiado sem alterações para apoio de chamados (30.3) e desobrigação (30.6)
    const sustaining = section.keyPoints.find(
      (k) => k.heading === 'Apoiar os membros em seus chamados na Igreja'
    )!;
    assert.ok(
      sustaining.summary.includes(
        '“[Nome] foi chamado(a) para servir como [cargo]. Os que forem a favor, manifestem-se levantando a mão. [Pequena pausa.] Os que se opuserem, se houver, manifestem-se. [Pequena pausa.]”'
      )
    );
    assert.ok(
      sustaining.summary.includes(
        'A pessoa que está sendo apresentada deve participar do apoio. Se mais de uma pessoa estiver sendo apresentada, elas podem ser apoiadas em grupo.'
      )
    );

    const releasing = section.keyPoints.find(
      (k) => k.heading === 'Desobrigar os membros de chamados na Igreja'
    )!;
    assert.ok(
      releasing.summary.includes(
        '“[Nome] está sendo desobrigado(a) como [cargo]. Os que desejarem manifestar agradecimento por seus serviços prestados podem fazê-lo levantando a mão.”'
      )
    );

    for (const link of section.handbookLinks) {
      assert.match(link.url, /^https:\/\/(www\.|gcn\.)?churchofjesuschrist\.org(\/|$)/);
    }

    const scope = {
      stake: db.getStake(CONTAGEM_STAKE_ID)!,
      units: db.getUnitsByStake(CONTAGEM_STAKE_ID),
    };
    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={scope}>
        <MordomiasEDesignacoesPage />
      </StakeScopeProvider>
    );

    assert.match(html, /handbook-section-gh_caps_14_15[\s\S]*handbook-section-gh_cap_18_ordenancas/);
    assert.match(html, /Ordenanças/);
    assert.doesNotMatch(html, /\bdark:/);
  });
});
