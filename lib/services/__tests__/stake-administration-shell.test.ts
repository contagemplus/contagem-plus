import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import { canEnterArea, homeForRole, navigationForRole } from '../../../components/layout/navigation-items';
import StakeHome from '../../../app/(app)/estaca/inicio/page';
import SumoPage from '../../../app/(app)/estaca/sumo/page';
import GestaoPage from '../../../app/(app)/estaca/gestao/page';
import DadosPage from '../../../app/(app)/estaca/dados/page';
import { resolveStakeScope } from '../stake-scope';
import type { Stake, Unit, User } from '../../types';

const contagem: Stake = { id: 'stake_contagem', name: 'Estaca Contagem', status: 'active', createdAt: '', updatedAt: '' };
const vizinha: Stake = { ...contagem, id: 'stake_vizinha', name: 'Estaca Vizinha' };
const units: Unit[] = [
  { id: 'u1', name: 'Ala Barreiro', active: true, stakeId: contagem.id },
  { id: 'u2', name: 'Ala Vizinha', active: true, stakeId: vizinha.id },
  { id: 'u3', name: 'Ramo legado', active: true },
];
const stakeUser: User = { id: 'stake-user', username: 'estaca', role: 'estaca', stakeId: contagem.id };
const unitUser: User = { id: 'unit-user', username: 'barreiro', role: 'unidade', unitId: 'u1' };

function store(savedUser: User = stakeUser, stakes: Stake[] = [contagem, vizinha]) {
  return {
    getUser: (username: string) => username === savedUser.username ? savedUser : undefined,
    getStake: (id: string) => stakes.find(stake => stake.id === id),
    getStakes: () => stakes,
    getUnitsByStake: (stakeId: string) => units.filter(unit => unit.stakeId === stakeId),
  };
}

describe('estrutura administrativa da estaca', () => {
  it('mantém exatamente quatro destinos administrativos separados dos destinos da unidade', () => {
    const stakeLinks = navigationForRole('estaca');
    assert.deepEqual(stakeLinks.map(link => [link.label, link.href]), [
      ['Início', '/estaca/inicio'],
      ['Conselho', '/estaca/sumo'],
      ['Gestão', '/estaca/gestao'],
      ['Indicadores', '/estaca/dados'],
    ]);
    assert.deepEqual(navigationForRole('unidade').map(link => link.href), [
      '/unidade/dashboard', '/unidade/frequencia', '/unidade/membros', '/unidade/dados',
    ]);
    assert.equal(stakeLinks.some(link => navigationForRole('unidade').some(unitLink => unitLink.href === link.href)), false);
    assert.equal(homeForRole('estaca'), '/estaca/inicio');
    assert.equal(homeForRole('unidade'), '/unidade/dashboard');
  });

  it('carrega as quatro páginas com cabeçalho da Estaca obtido pelo vínculo', () => {
    const scope = resolveStakeScope(stakeUser, store());
    assert.ok(scope);
    const pages = [
      ['INÍCIO', StakeHome], ['SUMO', SumoPage], ['GESTÃO', GestaoPage], ['DADOS', DadosPage],
    ] as const;
    for (const [label, Page] of pages) {
      const html = renderToStaticMarkup(React.createElement(StakeScopeProvider, { scope }, React.createElement(Page)));
      if (label === 'INÍCIO') {
        assert.match(html, /<h1[^>]*>Visão Geral<\/h1>/);
        assert.match(html, /Frequência das unidades/);
      } else {
        assert.match(html, /Estaca Contagem/);
        if (label === 'GESTÃO') assert.match(html, /<h1[^>]*>Gestão<\/h1>/);
        else if (label === 'SUMO') assert.match(html, /<h1[^>]*>Conselho da Estaca<\/h1>/);
        else if (label === 'DADOS') assert.match(html, /<h1[^>]*>Indicadores da Estaca<\/h1>/);
      }
      assert.doesNotMatch(html, /Ala Vizinha/);
    }
  });

  it('consulta apenas unidades da Estaca vinculada, sem incluir outra Estaca ou unidade legada', () => {
    const scope = resolveStakeScope(stakeUser, store());
    assert.deepEqual(scope?.units.map(unit => unit.name), ['Ala Barreiro']);
    const html = renderToStaticMarkup(React.createElement(StakeScopeProvider, { scope: scope! }, React.createElement(StakeHome)));
    assert.match(html, /Ala Barreiro/);
    assert.doesNotMatch(html, /Ala Vizinha|Ramo legado/);
  });

  it('impede papel de unidade ou identidade inválida de adquirir escopo administrativo', () => {
    assert.equal(canEnterArea(unitUser.role, 'estaca'), false);
    assert.equal(canEnterArea(stakeUser.role, 'unidade'), false);
    assert.equal(canEnterArea(stakeUser.role, 'estaca'), true);
    assert.equal(canEnterArea(unitUser.role, 'unidade'), true);
    assert.equal(resolveStakeScope(unitUser, store(unitUser)), null);
    assert.equal(resolveStakeScope({ ...stakeUser, id: 'id-desconhecido' }, store()), null);
    assert.equal(resolveStakeScope(stakeUser, store({ ...stakeUser, role: 'unidade' })), null);
  });

  it('aceita sessão antiga apenas com estaca única; com duas exige vínculo explícito', () => {
    const legacyUser: User = { id: 'legacy', username: 'legacy', role: 'estaca' };
    assert.equal(resolveStakeScope(legacyUser, store(legacyUser, [contagem]))?.stake.id, contagem.id);
    assert.equal(resolveStakeScope(legacyUser, store(legacyUser, [contagem, vizinha])), null);
    assert.equal(resolveStakeScope({ ...legacyUser, stakeId: vizinha.id }, store(legacyUser, [contagem, vizinha])), null);
    assert.equal(resolveStakeScope(stakeUser, store(stakeUser, [{ ...contagem, status: 'inactive' }])), null);
  });
});
