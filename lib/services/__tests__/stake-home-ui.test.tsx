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

  it('renderiza cabeçalho minimalista com Visão Geral sem eyebrow ou subtítulo redundante', () => {
    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);

    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <StakeHomePage />
      </StakeScopeProvider>
    );

    assert.match(html, /Visão Geral/);
    assert.match(html, /Dom\. /);
    assert.doesNotMatch(html, /Acompanhamento das unidades e apoio aos líderes/);
  });

  it('renderiza blocos essenciais sem redundâncias, texto repetido ou HTML interativo aninhado', () => {
    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);

    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <StakeHomePage />
      </StakeScopeProvider>
    );

    // Participação + Unidades (sem barra duplicada, sem check_circle repetitivo, sem text-on-surface-variant/60)
    assert.match(html, /Participação da Estaca/);
    assert.match(html, /Frequência das unidades/);
    assert.match(html, /grid-participacao-unidades/);
    assert.match(html, /Ala Barreiro/);
    assert.doesNotMatch(html, /Grupo Olhos d&#x27;Água|Grupo Olhos d'Água/);
    assert.doesNotMatch(html, /progress-preenchimento-estaca/);
    assert.doesNotMatch(html, /text-on-surface-variant\/60/);

    // Data de referência integrada dentro do card Participação da Estaca (não solta no header)
    const headerMatch = html.match(/<header[^>]*id="stake-home-header"[^>]*>([\s\S]*?)<\/header>/);
    assert.ok(headerMatch);
    assert.doesNotMatch(headerMatch[1], /Dom\. /);
    const heroMatch = html.match(/id="card-participacao-estaca"([\s\S]*?)id="grid-participacao-unidades"/);
    assert.ok(heroMatch);
    assert.match(heroMatch[1], /Dom\. /);

    // Acompanhamento enxuto (sem rodapé redundante "Ver totais por unidade")
    assert.match(html, /Acompanhamento das unidades/);
    assert.match(html, /Sem presença recente/);
    assert.match(html, /Redução de participação/);
    assert.match(html, /Retornos observados/);
    assert.doesNotMatch(html, /Ver totais por unidade/);
    assert.doesNotMatch(html, /sem ranking ou comparação/);
    assert.doesNotMatch(html, /0 em 0 unidades/);

    // Pontos de atenção + Agenda da Estaca unificada (sem abreviação "pend." e sem links duplicando bottom nav)
    assert.match(html, /Pontos de atenção/);
    assert.match(html, /Agenda da Estaca/);
    assert.match(html, /Reunião do Sumo Conselho/);
    assert.match(html, /\/estaca\/sumo\/reunioes/);
    assert.match(html, /Escala do 4º Domingo/);
    assert.doesNotMatch(html, /Informações importantes/);
    assert.doesNotMatch(html, /\bpend\./);
    assert.doesNotMatch(html, /href="\/estaca\/sumo">Conselho<\/a>/);

    // Aniversariantes enxuto
    assert.match(html, /Aniversariantes/);
    assert.match(html, /section-aniversariantes-estaca/);
    assert.doesNotMatch(html, /section-acesso-rapido-estaca/);

    // Acessibilidade HTML & MD3 (sem Link>Button, sem text-[11px], sem dark/amber/emerald)
    assert.doesNotMatch(html, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<button\b/);
    assert.doesNotMatch(html, /text-\[11px\]/);
    assert.doesNotMatch(html, /text-\[10px\]/);
    assert.doesNotMatch(html, /dark:/);
    assert.doesNotMatch(html, /amber-/);
    assert.doesNotMatch(html, /emerald-/);
  });

  it('resumo de serviço fornece todas as seções e composição sem duplicação', () => {
    const summary = getStakeHomeSummary(CONTAGEM_STAKE_ID, { referenceDate: '2026-09-20' });

    assert.equal(summary.stakeName, 'Estaca Contagem');
    assert.ok(summary.units.length > 0);
    assert.ok(summary.units.some(u => u.status === 'lancado' || u.status === 'pendente'));
    assert.equal(summary.units.some(u => u.unitName.includes("Olhos d'Água")), false);
    assert.ok(summary.participation.currentTotal >= 0);
    assert.ok(summary.participation.differenceText.includes('pessoas'));
    assert.ok(
      summary.units.every(
        (u) => u.delta === null || typeof u.delta === 'number'
      )
    );
    assert.equal(summary.futureModules.length, 4);

    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const html = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <StakeHomePage />
      </StakeScopeProvider>
    );

    assert.match(html, /Membros/);
    assert.match(html, /Visitantes/);
    assert.match(html, /Transmissão/);
  });
});
