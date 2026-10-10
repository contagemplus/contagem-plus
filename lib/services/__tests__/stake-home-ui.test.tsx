import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import StakeHomePage from '../../../app/(app)/estaca/inicio/page';
import { getStakeHomeSummary } from '../stake-home';

describe('UI: Página Inicial da Estaca (/estaca/inicio)', () => {
  beforeEach(() => {
    (db as any).data = undefined;
    (db as any).memoryData = null;
  });

  it('renderiza o cabeçalho institucional com Estaca Contagem e subtítulo oficial', () => {
    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);

    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <StakeHomePage />
      </StakeScopeProvider>
    );

    // O cabeçalho estático contém os elementos solicitados
    assert.match(html, /Estaca Contagem/);
    assert.match(html, /Acompanhamento das unidades e apoio aos líderes/);
  });

  it('renderiza os cards de Frequência das Unidades, Participação da Estaca e Próximos Módulos', () => {
    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);

    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <StakeHomePage />
      </StakeScopeProvider>
    );

    // Card 1: Frequência das unidades
    assert.match(html, /Frequência das unidades/);
    assert.match(html, /Ala Barreiro/);
    // Verifica que grupos NÃO aparecem como unidades independentes
    assert.doesNotMatch(html, /Grupo Olhos d&#x27;Água|Grupo Olhos d'Água/);

    // Card 2: Participação da Estaca
    assert.match(html, /Participação da Estaca/);
    assert.match(html, /Participação no domingo/);
    assert.match(html, /sem ranking ou comparação/);

    // Módulos / Acesso rápido
    assert.match(html, /Acesso rápido/);
    assert.match(html, /Unidades/);
    assert.match(html, /Conselho/);
    assert.match(html, /Gestão/);
    assert.match(html, /Indicadores/);
  });

  it('resumo de serviço fornece todas as seções e dados necessários para a página', () => {
    const summary = getStakeHomeSummary(CONTAGEM_STAKE_ID, { referenceDate: '2026-09-20' });

    assert.equal(summary.stakeName, 'Estaca Contagem');
    assert.ok(summary.units.length > 0);
    assert.ok(summary.units.some(u => u.status === 'lancado' || u.status === 'pendente'));

    // Grupos não vazam
    assert.equal(summary.units.some(u => u.unitName.includes("Olhos d'Água")), false);

    // Indicadores consolidados
    assert.ok(summary.participation.currentTotal >= 0);
    assert.ok(summary.participation.differenceText.includes('pessoas'));

    // Módulos
    assert.equal(summary.futureModules.length, 4);
    assert.ok(summary.futureModules.some(m => m.title === 'Unidades'));
    assert.ok(summary.futureModules.some(m => m.title === 'Conselho'));
    assert.ok(summary.futureModules.some(m => m.title === 'Gestão'));
    assert.ok(summary.futureModules.some(m => m.title === 'Indicadores'));
  });
});
