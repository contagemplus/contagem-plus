'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  Input,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { canEditStakeModuleCard } from '@/lib/services/account-permissions';
import { db } from '@/lib/storage';
import { cn } from '@/lib/utils';
import {
  FOUNDATIONAL_PROCESS_DATA,
  FOUNDATIONAL_STEWARDSHIPS_DATA,
  FOUNDATIONAL_INTEGRATION_DATA,
  FOUNDATIONAL_FINAL_PRINCIPLES,
  OFFICIAL_INDICATORS,
  resolveIndicatorLeaders,
  getGuideCustomContent,
  IndicatorGuideItem,
  ResolvedIndicatorLeader,
} from '@/lib/services/stake-sumo-guide';

type FilterTab = 'todos' | 'fundamentos' | 'va' | 'rt';

export default function StakeStewardshipsPage() {
  const { stake } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';
  const canEdit = useMemo(() => {
    void dbTick;
    return user ? canEditStakeModuleCard(user, 'conselho', 'guia', stakeId) : true;
  }, [user, stakeId, dbTick]);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('todos');
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [refreshKey, setRefreshKey] = useState(0);

  // Subscribe to storage and custom guide updates
  useEffect(() => {
    const handleGuideUpdate = () => setRefreshKey((k) => k + 1);
    window.addEventListener('contagem_plus_guide_updated', handleGuideUpdate);
    const unsubscribe = db.subscribe ? db.subscribe(handleGuideUpdate) : () => {};

    return () => {
      window.removeEventListener('contagem_plus_guide_updated', handleGuideUpdate);
      unsubscribe();
    };
  }, []);

  // Recarrega lista com overrides
  const indicatorsWithCustom: IndicatorGuideItem[] = useMemo(() => {
    void refreshKey;
    const overrides = getGuideCustomContent(stakeId);
    return OFFICIAL_INDICATORS.map((base) => {
      const custom = overrides[base.id] || overrides[base.code];
      if (!custom) return base;
      return {
        ...base,
        ...custom,
        leaderAction: {
          ...base.leaderAction,
          ...(custom.leaderAction || {}),
        },
        localAction: {
          ...base.localAction,
          ...(custom.localAction || {}),
        },
        quickGuide: {
          ...base.quickGuide,
          ...(custom.quickGuide || {}),
        },
      };
    });
  }, [stakeId, refreshKey]);

  // Mapa de líderes por código do indicador
  const leadersByIndicator = useMemo(() => {
    void refreshKey;
    const map = new Map<string, ResolvedIndicatorLeader[]>();
    for (const item of indicatorsWithCustom) {
      const leaders = resolveIndicatorLeaders(stakeId, item.code);
      map.set(item.code.toUpperCase(), leaders);
    }
    return map;
  }, [stakeId, indicatorsWithCustom, refreshKey]);

  const toggleSection = useCallback((id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const expandAll = () => {
    const all = new Set<string>();
    all.add('fund_processo');
    all.add('fund_mordomias');
    all.add('fund_integracao');
    all.add('fund_principios');
    indicatorsWithCustom.forEach((i) => all.add(i.id));
    setExpandedSections(all);
  };

  const collapseAll = () => {
    setExpandedSections(new Set());
  };

  // Filtragem inteligente por busca e tabs
  const filteredIndicators = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return indicatorsWithCustom.filter((item) => {
      // Filtro de aba
      if (filterTab === 'va' && item.type !== 'VA') return false;
      if (filterTab === 'rt' && item.type !== 'RT') return false;
      if (filterTab === 'fundamentos') return false;

      // Filtro de busca textual
      if (!q) return true;

      const codeMatch = item.code.toLowerCase().includes(q);
      const titleMatch = item.title.toLowerCase().includes(q);
      const objectiveMatch = item.objective.toLowerCase().includes(q);
      const definitionMatch = item.definition.toLowerCase().includes(q);

      // Busca por líderes atribuídos
      const leaders = leadersByIndicator.get(item.code.toUpperCase()) || [];
      const leaderMatch = leaders.some(
        (l) => l.name.toLowerCase().includes(q) || l.unitName.toLowerCase().includes(q)
      );

      return codeMatch || titleMatch || objectiveMatch || definitionMatch || leaderMatch;
    });
  }, [indicatorsWithCustom, leadersByIndicator, filterTab, searchTerm]);

  // Exibição dos blocos fundamentais
  const showFoundational =
    (filterTab === 'todos' || filterTab === 'fundamentos') &&
    (!searchTerm ||
      FOUNDATIONAL_PROCESS_DATA.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      FOUNDATIONAL_STEWARDSHIPS_DATA.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      FOUNDATIONAL_INTEGRATION_DATA.title.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="flex flex-col gap-5 pb-14 w-full max-w-5xl mx-auto">
      {/* 1. CABEÇALHO & RETORNO */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
              Mordomias e Acompanhamento
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              Responsabilidades dos líderes e acompanhamento das unidades (Guia de Atuação do Sumo Conselho).
            </p>
          </div>

          {canEdit && (
            <div className="flex items-center gap-2 shrink-0">
              <Link href="/estaca/sumo/guia-atuacao/editar">
                <PrimaryButton iconLeft="edit_document">
                  <span className="hidden sm:inline">Editar textos do Guia</span>
                  <span className="sm:hidden">Editar textos</span>
                </PrimaryButton>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* 2. BARRA DE BUSCA, ABAS E CONTROLES DE EXPANSÃO */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-md">
          <Input
            type="text"
            placeholder="Buscar por líder, unidade, VA1, RT5, palavra..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            iconLeft={<MaterialSymbol name="search" size={20} />}
            iconRight={
              searchTerm ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors leading-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label="Limpar busca"
                >
                  <MaterialSymbol name="close" size={18} className="leading-none" />
                </button>
              ) : undefined
            }
            className="w-full bg-surface"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={expandAll}
            className="min-h-[44px] text-xs font-bold text-primary hover:underline px-2.5 py-2 rounded-lg transition-colors flex items-center gap-1 active:scale-95"
          >
            <MaterialSymbol name="unfold_more" size={16} />
            <span>Expandir todos</span>
          </button>
          <span className="text-outline-variant">•</span>
          <button
            type="button"
            onClick={collapseAll}
            className="min-h-[44px] text-xs font-bold text-on-surface-variant hover:underline px-2.5 py-2 rounded-lg transition-colors flex items-center gap-1 active:scale-95"
          >
            <MaterialSymbol name="unfold_less" size={16} />
            <span>Recolher todos</span>
          </button>
        </div>
      </div>

      {/* Tabs de Filtro Rápido */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setFilterTab('todos')}
          className={cn(
            'min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 flex items-center justify-center select-none active:scale-95',
            filterTab === 'todos'
              ? 'bg-primary text-on-primary shadow-xs'
              : 'bg-surface border border-outline-variant/60 text-on-surface-variant hover:bg-surface-container-low'
          )}
        >
          Todos os Tópicos
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('fundamentos')}
          className={cn(
            'min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 flex items-center justify-center select-none active:scale-95',
            filterTab === 'fundamentos'
              ? 'bg-primary text-on-primary shadow-xs'
              : 'bg-surface border border-outline-variant/60 text-on-surface-variant hover:bg-surface-container-low'
          )}
        >
          Fundamentos Principais
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('va')}
          className={cn(
            'min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 flex items-center justify-center select-none active:scale-95',
            filterTab === 'va'
              ? 'bg-primary text-on-primary shadow-xs'
              : 'bg-surface border border-outline-variant/60 text-on-surface-variant hover:bg-surface-container-low'
          )}
        >
          Visão da Área (VA1 – VA7)
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('rt')}
          className={cn(
            'min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 flex items-center justify-center select-none active:scale-95',
            filterTab === 'rt'
              ? 'bg-management text-white shadow-xs'
              : 'bg-surface border border-outline-variant/60 text-on-surface-variant hover:bg-surface-container-low'
          )}
        >
          Relatório Trimestral (RT1 – RT9)
        </button>
      </div>

      {/* 3. TÓPICOS PRINCIPAIS QUE VÊM ANTES DO VA E RT */}
      {showFoundational && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 px-1">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <h2 className="text-sm font-bold tracking-wider uppercase text-on-surface-variant">
              Tópicos Principais do Guia de Atuação
            </h2>
          </div>

          {/* 3.1 VISÃO DE PROCESSO DA ESTACA CONTAGEM */}
          <div className="bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-xs transition-all">
            <button
              type="button"
              onClick={() => toggleSection('fund_processo')}
              className="w-full flex items-center justify-between p-4 text-left hover:bg-surface-container-low/50 transition-colors select-none"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <MaterialSymbol name="filter_alt" size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-on-surface">
                    {FOUNDATIONAL_PROCESS_DATA.title}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {FOUNDATIONAL_PROCESS_DATA.subtitle}
                  </p>
                </div>
              </div>
              <MaterialSymbol
                name={expandedSections.has('fund_processo') ? 'expand_less' : 'expand_more'}
                size={22}
                className="text-on-surface-variant"
              />
            </button>

            {expandedSections.has('fund_processo') && (
              <div className="p-4 sm:p-5 pt-1 space-y-4 border-t border-outline-variant/30">
                <p className="text-sm text-on-surface leading-relaxed">
                  {FOUNDATIONAL_PROCESS_DATA.intro}
                </p>

                {/* Tabela do Funil 3x */}
                <div className="overflow-x-auto rounded-xl border border-outline-variant/60 bg-surface-container-lowest">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-surface-container-low border-b border-outline-variant/40 text-on-surface font-bold">
                        <th className="p-3">Resultado Desejado</th>
                        <th className="p-3">Etapa Intermediária</th>
                        <th className="p-3">Base de Trabalho</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {FOUNDATIONAL_PROCESS_DATA.table.map((row, idx) => (
                        <tr key={idx} className="hover:bg-surface-container-low/30">
                          <td className="p-3 font-semibold text-primary">{row.desiredResult}</td>
                          <td className="p-3 text-on-surface">{row.intermediateStep}</td>
                          <td className="p-3 font-medium text-management">{row.workBase}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs sm:text-sm text-on-surface flex items-start gap-2.5">
                  <MaterialSymbol name="lightbulb" size={20} className="text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-primary">Princípio de Planejamento:</p>
                    <p className="text-on-surface-variant mt-0.5">{FOUNDATIONAL_PROCESS_DATA.note}</p>
                  </div>
                </div>
                <p className="text-[11px] text-on-surface-variant/70 italic">
                  * {FOUNDATIONAL_PROCESS_DATA.footnote}
                </p>
              </div>
            )}
          </div>

          {/* 3.2 MORDOMIAS DE UNIDADE E QUÓRUM */}
          <div className="bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-xs transition-all">
            <button
              type="button"
              onClick={() => toggleSection('fund_mordomias')}
              className="w-full flex items-center justify-between p-4 text-left hover:bg-surface-container-low/50 transition-colors select-none"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-management/10 text-management flex items-center justify-center shrink-0">
                  <MaterialSymbol name="shield_person" size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-on-surface">
                    {FOUNDATIONAL_STEWARDSHIPS_DATA.title}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {FOUNDATIONAL_STEWARDSHIPS_DATA.subtitle}
                  </p>
                </div>
              </div>
              <MaterialSymbol
                name={expandedSections.has('fund_mordomias') ? 'expand_less' : 'expand_more'}
                size={22}
                className="text-on-surface-variant"
              />
            </button>

            {expandedSections.has('fund_mordomias') && (
              <div className="p-4 sm:p-5 pt-1 space-y-4 border-t border-outline-variant/30">
                <p className="text-sm text-on-surface leading-relaxed">
                  {FOUNDATIONAL_STEWARDSHIPS_DATA.intro}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {FOUNDATIONAL_STEWARDSHIPS_DATA.stewardships.map((stew, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border border-outline-variant/50 bg-surface-container-lowest space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
                          <MaterialSymbol
                            name={idx === 0 ? 'church' : 'group_work'}
                            size={18}
                          />
                        </span>
                        <h4 className="font-bold text-sm text-on-surface">{stew.title}</h4>
                      </div>

                      <div className="text-xs text-on-surface-variant">
                        <span className="font-semibold text-on-surface">Propósito: </span>
                        {stew.purpose}
                      </div>

                      <div className="text-xs text-on-surface-variant">
                        <span className="font-semibold text-on-surface">Líder principal: </span>
                        <span className="text-primary font-medium">{stew.mainLeader}</span>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <p className="text-xs font-semibold text-on-surface uppercase tracking-wide">
                          Atuações do Sumo Conselheiro:
                        </p>
                        <ul className="space-y-1 text-xs text-on-surface-variant">
                          {stew.actions.map((act, aIdx) => (
                            <li key={aIdx} className="flex items-start gap-1.5">
                              <MaterialSymbol
                                name="check_circle"
                                size={14}
                                className="text-primary shrink-0 mt-0.5"
                              />
                              <span>{act}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3.3 INTEGRAÇÃO ENTRE AS MORDOMIAS */}
          <div className="bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-xs transition-all">
            <button
              type="button"
              onClick={() => toggleSection('fund_integracao')}
              className="w-full flex items-center justify-between p-4 text-left hover:bg-surface-container-low/50 transition-colors select-none"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-info-container text-info-deep flex items-center justify-center shrink-0">
                  <MaterialSymbol name="hub" size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-on-surface">
                    {FOUNDATIONAL_INTEGRATION_DATA.title}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {FOUNDATIONAL_INTEGRATION_DATA.subtitle}
                  </p>
                </div>
              </div>
              <MaterialSymbol
                name={expandedSections.has('fund_integracao') ? 'expand_less' : 'expand_more'}
                size={22}
                className="text-on-surface-variant"
              />
            </button>

            {expandedSections.has('fund_integracao') && (
              <div className="p-4 sm:p-5 pt-1 space-y-4 border-t border-outline-variant/30">
                <p className="text-sm text-on-surface leading-relaxed">
                  {FOUNDATIONAL_INTEGRATION_DATA.intro}
                </p>
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  {FOUNDATIONAL_INTEGRATION_DATA.correlationIntro}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  {/* Tabela de Correlação */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-on-surface uppercase tracking-wide flex items-center gap-1.5">
                      <MaterialSymbol name="compare_arrows" size={16} className="text-primary" />
                      <span>Visão da Área e RTs Relacionados</span>
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-surface-container-low text-on-surface font-bold border-b border-outline-variant/40">
                            <th className="p-2.5">Visão da Área</th>
                            <th className="p-2.5">RTs Relacionados</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/20">
                          {FOUNDATIONAL_INTEGRATION_DATA.correlationTable.map((row, idx) => (
                            <tr key={idx} className="hover:bg-surface-container-low/30">
                              <td className="p-2.5 font-medium text-on-surface">
                                <span className="font-bold text-primary mr-1">{row.va}</span> - {row.vaTitle}
                              </td>
                              <td className="p-2.5 font-semibold text-management">{row.relatedRts}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Tabela de Mordomia Principal */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-on-surface uppercase tracking-wide flex items-center gap-1.5">
                      <MaterialSymbol name="assignment_ind" size={16} className="text-management" />
                      <span>Mordomia Principal de Cada Indicador</span>
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-surface-container-low text-on-surface font-bold border-b border-outline-variant/40">
                            <th className="p-2.5">Indicador</th>
                            <th className="p-2.5">Mordomia Principal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/20">
                          {FOUNDATIONAL_INTEGRATION_DATA.principalTable.map((row, idx) => (
                            <tr key={idx} className="hover:bg-surface-container-low/30">
                              <td className="p-2.5 font-medium text-on-surface">{row.indicator}</td>
                              <td className="p-2.5 font-semibold text-primary">{row.principalStewardship}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. DROPDOWNS DOS INDICADORES: VA1 A VA7 E RT1 A RT9 */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center gap-2 px-1">
          <span className="w-2.5 h-2.5 rounded-full bg-management" />
          <h2 className="text-sm font-bold tracking-wider uppercase text-on-surface-variant">
            INDICADORES DO GUIA DE ATUAÇÃO
          </h2>
        </div>

        {filteredIndicators.length === 0 ? (
          <div className="p-8 text-center bg-surface border border-outline-variant/50 rounded-2xl">
            <MaterialSymbol name="search_off" size={36} className="text-on-surface-variant mb-2" />
            <p className="font-semibold text-on-surface">Nenhum indicador encontrado</p>
            <p className="text-xs text-on-surface-variant mt-1">
              Tente pesquisar por outro termo ou mude o filtro das abas.
            </p>
            {searchTerm && (
              <SecondaryButton onClick={() => setSearchTerm('')} className="mt-3">
                Limpar busca
              </SecondaryButton>
            )}
          </div>
        ) : (
          filteredIndicators.map((item) => {
            const isExpanded = expandedSections.has(item.id);
            const leaders = leadersByIndicator.get(item.code.toUpperCase()) || [];
            const hasLeader = leaders.length > 0;
            const isVa = item.type === 'VA';

            return (
              <div
                key={item.id}
                data-open={isExpanded ? 'true' : 'false'}
                className="t-acc bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-xs hover:border-outline-variant transition-colors"
              >
                {/* Cabeçalho Acordeão do Indicador */}
                <button
                  type="button"
                  onClick={() => toggleSection(item.id)}
                  aria-expanded={isExpanded}
                  className="w-full flex items-center justify-between p-3.5 sm:p-4 text-left hover:bg-surface-container-low/40 active:bg-surface-container-low transition-colors select-none cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0',
                        isVa
                          ? 'bg-primary/10 text-primary border border-primary/20'
                          : 'bg-management/15 text-management border border-management/20'
                      )}
                    >
                      {item.code}
                    </div>

                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-sm sm:text-base text-on-surface truncate">
                          {item.code} – {item.title}
                        </h3>
                      </div>

                      {/* Resumo do Líder ou Em Aberto no Cabeçalho */}
                      <div className="text-xs text-on-surface-variant truncate mt-0.5">
                        {hasLeader ? (
                          <span className="text-primary font-semibold">
                            {leaders.map((l) => `${l.name} (${l.unitName})`).join(', ')}
                          </span>
                        ) : (
                          <span className="text-on-warning-container font-medium">
                            Não há responsável designado
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {hasLeader ? (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-on-success-container bg-success-container border border-success-border/70 px-2.5 py-0.5 rounded-full">
                        <MaterialSymbol name="check" size={14} />
                        <span>Designado</span>
                      </span>
                    ) : (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-on-warning-container bg-warning-container border border-warning-border/80 px-2.5 py-0.5 rounded-full">
                        <MaterialSymbol name="help_outline" size={14} />
                        <span>Sem responsável</span>
                      </span>
                    )}

                    <span className="t-acc-chevron text-on-surface-variant" aria-hidden="true">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 6.5L8 10.5L12 6.5" />
                      </svg>
                    </span>
                  </div>
                </button>

                {/* Conteúdo do Dropdown (21-accordion: 0fr -> 1fr) */}
                <div className="t-acc-panel" aria-hidden={!isExpanded}>
                  <div className="t-acc-panel-inner">
                    <div className="p-4 sm:p-6 pt-2 space-y-5 border-t border-outline-variant/30">
                    {/* 1. SEÇÃO DE LÍDER RESPONSÁVEL (BUSCADO AUTOMATICAMENTE DA GESTÃO) */}
                    <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3.5 sm:p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1">
                          <MaterialSymbol name="assignment_ind" size={16} className="text-primary" />
                          <span>Líder do Sumo Conselho Responsável</span>
                        </span>
                      </div>

                      {hasLeader ? (
                        <div className="space-y-2 pt-1">
                          {leaders.map((leader) => (
                            <div
                              key={leader.id}
                              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-2.5 rounded-lg bg-surface border border-outline-variant/40"
                            >
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <span className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                                  {leader.name.slice(0, 2).toUpperCase()}
                                </span>
                                <div>
                                  <span className="font-bold text-sm text-on-surface">
                                    {leader.name}
                                  </span>
                                  <span className="mx-1.5 text-on-surface-variant/60">•</span>
                                  <span className="text-xs font-semibold text-on-surface">
                                    {leader.unitName}
                                  </span>
                                  <span className="mx-1.5 text-on-surface-variant/60">•</span>
                                  <span className="text-xs text-primary font-medium">
                                    {leader.scopeLabel}
                                  </span>
                                </div>
                              </div>

                              {/* Botão de Atalho para WhatsApp (MD3 Alto Contraste) */}
                              {leader.whatsappUrl ? (
                                <a
                                  href={leader.whatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold bg-success-container text-on-success-container border border-success-border/70 hover:bg-success-border/45 active:scale-95 transition-all shrink-0 no-underline"
                                  title={`Conversar com ${leader.name} no WhatsApp`}
                                >
                                  <MaterialSymbol name="chat" size={17} className="text-on-success-container" />
                                  <span>WhatsApp</span>
                                </a>
                              ) : (
                                <span className="text-xs text-on-surface-variant italic">
                                  Sem telefone registrado
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-warning-container border border-warning-border text-xs sm:text-sm text-on-warning-container flex items-center gap-2">
                          <MaterialSymbol name="person_off" size={18} className="text-on-warning-container shrink-0" />
                          <span>Não há responsável designado para este indicador.</span>
                        </div>
                      )}
                    </div>

                    {/* 2. OBJETIVO E DEFINIÇÃO EXTRAÍDOS DO PDF */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-xl border border-outline-variant/40 bg-surface-container-low space-y-1">
                        <p className="text-xs font-bold uppercase tracking-wide text-primary flex items-center gap-1">
                          <MaterialSymbol name="flag" size={16} />
                          <span>Objetivo</span>
                        </p>
                        <p className="text-xs sm:text-sm text-on-surface leading-relaxed">
                          {item.objective}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl border border-outline-variant/40 bg-surface-container-low space-y-1">
                        <p className="text-xs font-bold uppercase tracking-wide text-management flex items-center gap-1">
                          <MaterialSymbol name="description" size={16} />
                          <span>Definição</span>
                        </p>
                        <p className="text-xs sm:text-sm text-on-surface leading-relaxed">
                          {item.definition}
                        </p>
                      </div>
                    </div>

                    {/* SEÇÃO ESPECIAL RT1: CLASSIFICAÇÃO DAS FAMÍLIAS */}
                    {item.familyClassification && item.familyClassification.length > 0 && (
                      <div className="space-y-2 rounded-xl border border-outline-variant/50 p-4 bg-surface-container-lowest">
                        <h4 className="text-xs font-bold text-on-surface uppercase tracking-wide flex items-center gap-1.5">
                          <MaterialSymbol name="family_restroom" size={16} className="text-primary" />
                          <span>Classificação das Famílias (RT1)</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                          {item.familyClassification.map((fam, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-lg border border-outline-variant/30 bg-surface text-xs"
                            >
                              <span className="font-extrabold text-primary">{fam.classification}</span>
                              <p className="text-on-surface-variant mt-0.5">{fam.nextFocus}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* SEÇÃO ESPECIAL RT2: STATUS E GRUPOS DE ACOMPANHAMENTO */}
                    {item.statusAndGroups && item.statusAndGroups.length > 0 && (
                      <div className="space-y-2 rounded-xl border border-outline-variant/50 p-4 bg-surface-container-lowest">
                        <h4 className="text-xs font-bold text-on-surface uppercase tracking-wide flex items-center gap-1.5">
                          <MaterialSymbol name="domain_verification" size={16} className="text-management" />
                          <span>Status e Grupos de Acompanhamento (RT2)</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                          {item.statusAndGroups.map((grp, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-lg border border-outline-variant/30 bg-surface text-xs"
                            >
                              <span className="font-extrabold text-management">{grp.statusOrGroup}</span>
                              <p className="text-on-surface-variant mt-0.5">{grp.description}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 3. TABELA DE CONSULTA */}
                    <div className="overflow-x-auto rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-surface-container-low text-on-surface font-bold border-b border-outline-variant/40">
                            <th className="p-2.5">Item</th>
                            <th className="p-2.5">Referência do Guia</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/20">
                          <tr>
                            <td className="p-2.5 font-semibold text-on-surface">Mordomia responsável</td>
                            <td className="p-2.5 text-primary font-bold">{item.consultationTable.responsibleStewardship}</td>
                          </tr>
                          <tr>
                            <td className="p-2.5 font-semibold text-on-surface">Indicadores relacionados</td>
                            <td className="p-2.5 text-on-surface">{item.consultationTable.relatedIndicators}</td>
                          </tr>
                          {item.consultationTable.involvedStewardships && (
                            <tr>
                              <td className="p-2.5 font-semibold text-on-surface">Mordomias envolvidas</td>
                              <td className="p-2.5 text-on-surface-variant">{item.consultationTable.involvedStewardships}</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* 4. ATUAÇÃO DO RESPONSÁVEL E LÍDER LOCAL */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Atuação do Responsável Estratégico */}
                      <div className="p-4 rounded-xl border border-outline-variant/50 bg-surface-container-lowest space-y-2">
                        <div className="flex items-center gap-2">
                          <MaterialSymbol name="psychology" size={18} className="text-primary" />
                          <h4 className="font-bold text-xs sm:text-sm text-on-surface">
                            Atuação do Responsável pelo {item.code}
                          </h4>
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          <span className="font-semibold text-on-surface">Objetivo: </span>
                          {item.leaderAction.objective}
                        </p>
                        <div className="space-y-1 pt-1">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface">
                            Principais responsabilidades:
                          </p>
                          <ul className="space-y-1 text-xs text-on-surface-variant">
                            {item.leaderAction.responsibilities.map((resp, rIdx) => (
                              <li key={rIdx} className="flex items-start gap-1.5">
                                <MaterialSymbol name="arrow_right" size={16} className="text-primary shrink-0" />
                                <span>{resp}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* Atuação do Responsável Local */}
                      <div className="p-4 rounded-xl border border-outline-variant/50 bg-surface-container-lowest space-y-2">
                        <div className="flex items-center gap-2">
                          <MaterialSymbol name="location_away" size={18} className="text-management" />
                          <h4 className="font-bold text-xs sm:text-sm text-on-surface">
                            Atuação na Unidade / Quórum
                          </h4>
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          <span className="font-semibold text-on-surface">Principal líder a fortalecer: </span>
                          <span className="font-bold text-management">{item.localAction.mainLeaderToStrengthen}</span>
                        </p>
                        <div className="space-y-1 pt-1">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface">
                            O que observar:
                          </p>
                          <ul className="space-y-1 text-xs text-on-surface-variant">
                            {item.localAction.whatToObserve.map((obs, oIdx) => (
                              <li key={oIdx} className="flex items-start gap-1.5">
                                <MaterialSymbol name="visibility" size={14} className="text-management shrink-0 mt-0.5" />
                                <span>{obs}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* 5. PERGUNTAS DE ACOMPANHAMENTO & AÇÕES SUGERIDAS */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Perguntas */}
                      <div className="p-4 rounded-xl border border-outline-variant/40 bg-surface space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-on-surface flex items-center gap-1.5">
                          <MaterialSymbol name="help" size={16} className="text-primary" />
                          <span>Perguntas para acompanhamento</span>
                        </p>
                        <ul className="space-y-1.5 text-xs text-on-surface-variant">
                          {item.questions.map((q, qIdx) => (
                            <li key={qIdx} className="flex items-start gap-1.5">
                              <span className="font-bold text-primary shrink-0">•</span>
                              <span>{q}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Ações sugeridas */}
                      <div className="p-4 rounded-xl border border-outline-variant/40 bg-surface space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-on-surface flex items-center gap-1.5">
                          <MaterialSymbol name="task_alt" size={16} className="text-management" />
                          <span>Ações sugeridas</span>
                        </p>
                        <ul className="space-y-1.5 text-xs text-on-surface-variant">
                          {item.actions.map((act, aIdx) => (
                            <li key={aIdx} className="flex items-start gap-1.5">
                              <MaterialSymbol name="done" size={14} className="text-management shrink-0 mt-0.5" />
                              <span>{act}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* 6. COMUNICAÇÃO ESPERADA & RESULTADO ESPERADO */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-1">
                        <span className="font-bold text-on-surface flex items-center gap-1">
                          <MaterialSymbol name="forum" size={16} className="text-primary" />
                          <span>Comunicação esperada:</span>
                        </span>
                        <p className="text-on-surface-variant leading-relaxed">
                          {item.expectedCommunication}
                        </p>
                      </div>

                      <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 space-y-1">
                        <span className="font-bold text-primary flex items-center gap-1">
                          <MaterialSymbol name="verified" size={16} />
                          <span>Resultado esperado:</span>
                        </span>
                        <p className="text-on-surface leading-relaxed font-medium">
                          {item.expectedResult}
                        </p>
                      </div>
                    </div>

                    {/* 7. GUIA DE CONSULTA RÁPIDA (SÍNTESE) */}
                    <div className="rounded-xl border border-outline-variant/50 overflow-hidden text-xs">
                      <div className="bg-surface-container-low px-3 py-2 font-bold text-on-surface border-b border-outline-variant/30 flex items-center justify-between">
                        <span>Guia de Consulta Rápida — {item.code}</span>
                        <span className="text-[11px] text-on-surface-variant font-normal">Síntese Prática</span>
                      </div>
                      <div className="p-3 bg-surface-container-lowest space-y-1.5 text-on-surface-variant">
                        <p><b className="text-on-surface">Responsável Estratégico: </b>{item.quickGuide.strategicLeader}</p>
                        <p><b className="text-on-surface">Responsável Local: </b>{item.quickGuide.localStrengtheningLeader}</p>
                        <p><b className="text-on-surface">Líder a Fortalecer: </b>{item.quickGuide.mainLeaderToStrengthen}</p>
                        <p><b className="text-on-surface">Síntese da Atuação: </b>{item.quickGuide.synthesis}</p>
                      </div>
                    </div>
                  </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 5. PRINCÍPIOS FINAIS DE ACOMPANHAMENTO (Páginas 57 a 58 do PDF) */}
      <div className="bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-xs mt-3">
        <button
          type="button"
          onClick={() => toggleSection('fund_principios')}
          className="w-full flex items-center justify-between p-4 text-left hover:bg-surface-container-low/50 transition-colors select-none"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <MaterialSymbol name="auto_awesome" size={22} />
            </div>
            <div>
              <h3 className="font-bold text-base text-on-surface">
                {FOUNDATIONAL_FINAL_PRINCIPLES.title}
              </h3>
              <p className="text-xs text-on-surface-variant">
                {FOUNDATIONAL_FINAL_PRINCIPLES.subtitle}
              </p>
            </div>
          </div>
          <MaterialSymbol
            name={expandedSections.has('fund_principios') ? 'expand_less' : 'expand_more'}
            size={22}
            className="text-on-surface-variant"
          />
        </button>

        {expandedSections.has('fund_principios') && (
          <div className="p-4 sm:p-5 pt-1 space-y-3 border-t border-outline-variant/30">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FOUNDATIONAL_FINAL_PRINCIPLES.principles.map((pr, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest space-y-1 text-xs"
                >
                  <p className="font-bold text-on-surface text-sm">{pr.title}</p>
                  <p className="text-on-surface-variant leading-relaxed">{pr.desc}</p>
                  <p className="text-[10px] text-primary/80 pt-1 italic">{pr.ref}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
