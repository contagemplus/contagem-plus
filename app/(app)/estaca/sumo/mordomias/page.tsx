'use client';

import React, { useState, useEffect, useMemo, useCallback, useId } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Input,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  StatusChip,
  ContactActionButton,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  canAccessGestaoModule,
  canEditStakeModuleCard,
} from '@/lib/services/account-permissions';
import { db } from '@/lib/storage';
import { cn } from '@/lib/utils';
import {
  HANDBOOK_URLS,
  PRESIDENCY_GROUPS,
  OFFICIAL_CHURCH_MANUALS_RESOURCES,
  STEWARDSHIPS_HANDBOOK_UPDATED_EVENT,
  getEffectiveStewardships,
  getEffectiveHandbookSections,
  resolvePresidencySupervisors,
  resolveAllStewardshipLeaders,
  type PresidencyGroupKey,
  type StewardshipHandbookItem,
} from '@/lib/services/stake-stewardships-handbook';

type FilterTab = 'todas' | PresidencyGroupKey | 'manual_geral';

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export default function MordomiasEDesignacoesPage() {
  const { stake } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';
  const canEdit = useMemo(() => {
    void dbTick;
    return user ? canEditStakeModuleCard(user, 'conselho', 'mordomias', stakeId) : true;
  }, [user, stakeId, dbTick]);
  const canManageLeaders = useMemo(() => {
    void dbTick;
    return user ? canAccessGestaoModule(user, stakeId) : true;
  }, [user, stakeId, dbTick]);

  const searchInputId = useId();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('todas');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [refreshKey, setRefreshKey] = useState(0);

  // Atualiza automaticamente quando houver alterações em Contas, Liderança, Sumo ou Textos/Atribuições
  useEffect(() => {
    const handleUpdate = () => setRefreshKey((k) => k + 1);
    window.addEventListener(STEWARDSHIPS_HANDBOOK_UPDATED_EVENT, handleUpdate);
    const unsubscribe = db.subscribe ? db.subscribe(handleUpdate) : () => {};
    return () => {
      window.removeEventListener(STEWARDSHIPS_HANDBOOK_UPDATED_EVENT, handleUpdate);
      unsubscribe();
    };
  }, []);

  // Lista efetiva de mordomias (com atribuições e textos personalizados mesclados)
  const effectiveStewardships = useMemo(() => {
    void refreshKey;
    return getEffectiveStewardships(stakeId);
  }, [stakeId, refreshKey]);

  // Lista efetiva dos capítulos do Manual Geral (com textos personalizados mesclados)
  const effectiveHandbookSections = useMemo(() => {
    void refreshKey;
    return getEffectiveHandbookSections(stakeId);
  }, [stakeId, refreshKey]);

  // Resolve os 3 líderes da Presidência da Estaca (Presidente, 1º e 2º Conselheiros)
  const presidencySupervisors = useMemo(() => {
    void refreshKey;
    return resolvePresidencySupervisors(stakeId);
  }, [stakeId, refreshKey]);

  // Resolve automaticamente os líderes responsáveis por cada uma das 20 mordomias
  const leadersByStewardship = useMemo(() => {
    void refreshKey;
    return resolveAllStewardshipLeaders(stakeId);
  }, [stakeId, refreshKey]);

  // Contagens por grupo da Presidência
  const statsByGroup = useMemo(() => {
    const map: Record<PresidencyGroupKey, { total: number; assigned: number }> = {
      presidente: { total: 0, assigned: 0 },
      primeiro_conselheiro: { total: 0, assigned: 0 },
      segundo_conselheiro: { total: 0, assigned: 0 },
    };
    for (const item of effectiveStewardships) {
      map[item.presidencyGroup].total += 1;
      const leaders = leadersByStewardship.get(item.id) || [];
      if (leaders.length > 0) {
        map[item.presidencyGroup].assigned += 1;
      }
    }
    return map;
  }, [effectiveStewardships, leadersByStewardship]);

  const query = normalizeSearch(searchTerm);

  // Filtragem de mordomias por aba e busca textual
  const filteredStewardshipsByGroup = useMemo(() => {
    const grouped: Record<PresidencyGroupKey, StewardshipHandbookItem[]> = {
      presidente: [],
      primeiro_conselheiro: [],
      segundo_conselheiro: [],
    };

    if (filterTab === 'manual_geral') return grouped;

    for (const item of effectiveStewardships) {
      if (filterTab !== 'todas' && item.presidencyGroup !== filterTab) continue;

      if (query) {
        const supervisor = presidencySupervisors[item.presidencyGroup];
        const leaders = leadersByStewardship.get(item.id) || [];

        const searchable = [
          item.title,
          item.code,
          item.shortAcronym || '',
          item.handbookBadge,
          item.summary,
          item.purposeInHandbook,
          item.leadersToSupport,
          supervisor.roleTitle,
          supervisor.leaderName,
          ...item.matchAliases,
          ...item.howToActAsHighCouncilor,
          ...leaders.map((l) => `${l.name} ${l.unitName} ${l.callingTitle}`),
        ]
          .join(' ')
          .toLowerCase();

        if (!normalizeSearch(searchable).includes(query)) continue;
      }

      grouped[item.presidencyGroup].push(item);
    }

    return grouped;
  }, [effectiveStewardships, filterTab, query, presidencySupervisors, leadersByStewardship]);

  // Filtragem das seções do Manual Geral (na ordem oficial)
  const filteredHandbookSections = useMemo(() => {
    if (filterTab !== 'todas' && filterTab !== 'manual_geral') return [];

    if (!query) return effectiveHandbookSections;

    return effectiveHandbookSections.filter((sec) => {
      const searchable = [
        sec.chapterLabel,
        sec.title,
        sec.subtitle,
        ...(sec.relatedStewardships || []),
        ...sec.keyPoints.map((p) => `${p.heading} ${p.reference} ${p.summary}`),
      ].join(' ');
      return normalizeSearch(searchable).includes(query);
    });
  }, [effectiveHandbookSections, filterTab, query]);

  const visibleStewardshipItems = useMemo(
    () => [
      ...filteredStewardshipsByGroup.presidente,
      ...filteredStewardshipsByGroup.primeiro_conselheiro,
      ...filteredStewardshipsByGroup.segundo_conselheiro,
    ],
    [filteredStewardshipsByGroup]
  );

  // Lista de todos os IDs expansíveis atualmente visíveis para sincronizar o botão "Expandir/Recolher todos"
  const visibleExpandableIds = useMemo(() => {
    const handbookSubtopicIds = filteredHandbookSections.flatMap((section) =>
      section.renderKeyPointsAsDropdown
        ? section.keyPoints.map((_, idx) => `${section.id}::sub::${idx}`)
        : []
    );
    return [
      ...visibleStewardshipItems.map((i) => i.id),
      ...filteredHandbookSections.map((s) => s.id),
      ...handbookSubtopicIds,
    ];
  }, [visibleStewardshipItems, filteredHandbookSections]);

  const allVisibleExpanded =
    visibleExpandableIds.length > 0 &&
    visibleExpandableIds.every((id) => expandedIds.has(id));

  const toggleItem = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleToggleAllVisible = useCallback(() => {
    setExpandedIds((prev) => {
      if (allVisibleExpanded) {
        const next = new Set(prev);
        visibleExpandableIds.forEach((id) => next.delete(id));
        return next;
      }
      const next = new Set(prev);
      visibleExpandableIds.forEach((id) => next.add(id));
      return next;
    });
  }, [allVisibleExpanded, visibleExpandableIds]);

  const visibleGroups = PRESIDENCY_GROUPS.filter((g) => {
    if (filterTab === 'manual_geral') return false;
    if (filterTab !== 'todas' && filterTab !== g.key) return false;
    if (query && filteredStewardshipsByGroup[g.key].length === 0) return false;
    return true;
  });

  const hasAnyVisibleResult =
    visibleStewardshipItems.length > 0 || filteredHandbookSections.length > 0;

  return (
    <div
      className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto"
      id="stake-mordomias-container"
    >
      {/* 1. CABEÇALHO & AÇÕES RÁPIDAS */}
      <header className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />

        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-management">
              Mordomias e Designações
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant max-w-2xl leading-relaxed">
              Divisão das mordomias da Estaca sob a Presidência, líderes designados do Sumo
              Conselho e guia prático de estudo no Manual Geral da Igreja.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
            <a
              href={HANDBOOK_URLS.cap6}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Abrir Manual Geral Capítulo 6 — Sumo Conselho (abre em nova aba)"
              className="no-underline w-full sm:w-auto"
            >
              <SecondaryButton iconLeft="menu_book" className="min-h-[44px] w-full sm:w-auto justify-center">
                <span>Manual Geral · Cap. 6</span>
              </SecondaryButton>
            </a>

            {canManageLeaders && (
              <Link href="/estaca/gestao/contas/editar" className="no-underline w-full sm:w-auto">
                <SecondaryButton iconLeft="manage_accounts" className="min-h-[44px] w-full sm:w-auto justify-center">
                  <span>Gerenciar líderes</span>
                </SecondaryButton>
              </Link>
            )}

            {canEdit && (
              <Link href="/estaca/sumo/mordomias/editar" className="no-underline w-full sm:w-auto">
                <PrimaryButton iconLeft="edit_document" className="min-h-[44px] w-full sm:w-auto justify-center">
                  <span>Editar mordomias e textos</span>
                </PrimaryButton>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* 2. PAINEL DOS 3 PILARES DA PRESIDÊNCIA DA ESTACA */}
      <section aria-label="Divisão das mordomias por líder da Presidência da Estaca">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PRESIDENCY_GROUPS.map((group) => {
            const supervisor = presidencySupervisors[group.key];
            const stats = statsByGroup[group.key];
            const isSelected = filterTab === group.key;

            return (
              <button
                key={group.key}
                type="button"
                onClick={() =>
                  setFilterTab((prev) => (prev === group.key ? 'todas' : group.key))
                }
                aria-pressed={isSelected}
                className={cn(
                  'w-full text-left p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                  isSelected
                    ? 'bg-management/8 border-management shadow-xs'
                    : 'bg-surface border-outline-variant/60 hover:border-management/50 hover:bg-surface-container-low/40'
                )}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={cn(
                      'w-10 h-10 rounded-full flex items-center justify-center shrink-0',
                      isSelected
                        ? 'bg-management text-white'
                        : 'bg-management/10 text-management'
                    )}
                  >
                    <MaterialSymbol name={group.icon} size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-semibold text-on-surface-variant block">
                      {group.roleTitle}
                    </span>
                    <span className="font-bold text-sm sm:text-base text-on-surface block truncate mt-0.5">
                      {supervisor.leaderName}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/40 text-xs">
                  <span className="font-semibold text-on-surface-variant">
                    {stats.total} mordomias
                  </span>
                  <StatusChip
                    size="sm"
                    label={`${stats.assigned}/${stats.total} designadas`}
                    variant={
                      stats.assigned === stats.total
                        ? 'success'
                        : stats.assigned > 0
                        ? 'info'
                        : 'neutral'
                    }
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. BARRA DE BUSCA, CONTROLE EXPANDIR/RECOLHER E ABAS */}
      <div className="space-y-3 pt-1">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <label htmlFor={searchInputId} className="sr-only">
              Buscar mordomia, líder responsável, sigla ou seção do Manual Geral
            </label>
            <Input
              id={searchInputId}
              type="text"
              placeholder="Buscar mordomia, líder, THF, MAS, 23.5.3, 34.7.2..."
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

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleAllVisible}
              aria-expanded={allVisibleExpanded}
              disabled={visibleExpandableIds.length === 0}
              className="min-h-[44px] text-xs font-bold text-primary hover:bg-primary/8 px-3 py-2 rounded-xl border border-outline-variant/50 bg-surface transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <MaterialSymbol
                name={allVisibleExpanded ? 'unfold_less' : 'unfold_more'}
                size={18}
              />
              <span>{allVisibleExpanded ? 'Recolher todos' : 'Expandir todos'}</span>
            </button>
          </div>
        </div>

        {/* Abas de filtro rápido */}
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
          role="group"
          aria-label="Filtrar por Presidência da Estaca ou Manual Geral"
        >
          {(
            [
              { key: 'todas', label: `Todas (${effectiveStewardships.length})` },
              { key: 'presidente', label: `Presidente da Estaca (${statsByGroup.presidente.total})` },
              {
                key: 'primeiro_conselheiro',
                label: `1º Conselheiro (${statsByGroup.primeiro_conselheiro.total})`,
              },
              {
                key: 'segundo_conselheiro',
                label: `2º Conselheiro (${statsByGroup.segundo_conselheiro.total})`,
              },
              { key: 'manual_geral', label: 'Manual Geral (Ordem Oficial)' },
            ] as { key: FilterTab; label: string }[]
          ).map((tab) => {
            const active = filterTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key)}
                aria-pressed={active}
                className={cn(
                  'min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  active
                    ? tab.key === 'manual_geral'
                      ? 'bg-management text-white shadow-xs'
                      : 'bg-primary text-on-primary shadow-xs'
                    : 'bg-surface border border-outline-variant/60 text-on-surface-variant hover:bg-surface-container-low'
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Estado vazio de busca */}
      {!hasAnyVisibleResult && (
        <div className="p-8 text-center bg-surface border border-outline-variant/50 rounded-2xl space-y-2">
          <div className="w-12 h-12 rounded-full bg-surface-container-low text-on-surface-variant flex items-center justify-center mx-auto">
            <MaterialSymbol name="search_off" size={26} />
          </div>
          <p className="font-bold text-on-surface">Nenhuma mordomia ou seção encontrada</p>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Tente outro termo de busca ou altere o filtro acima.
          </p>
          <SecondaryButton
            onClick={() => {
              setSearchTerm('');
              setFilterTab('todas');
            }}
            className="mt-2"
          >
            Limpar filtros
          </SecondaryButton>
        </div>
      )}

      {/* 4. MORDOMIAS DIVIDIDAS PELOS 3 LÍDERES DA PRESIDÊNCIA DA ESTACA */}
      {visibleGroups.map((group) => {
        const supervisor = presidencySupervisors[group.key];
        const items = filteredStewardshipsByGroup[group.key];
        const headingId = `group-heading-${group.key}`;

        return (
          <section
            key={group.key}
            aria-labelledby={headingId}
            className="space-y-3 pt-2"
          >
            {/* Cabeçalho do Grupo da Presidência */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-management/12 text-management flex items-center justify-center shrink-0">
                  <MaterialSymbol name={group.icon} size={19} />
                </div>
                <div>
                  <h2
                    id={headingId}
                    className="text-base sm:text-lg font-bold text-on-surface leading-tight"
                  >
                    {group.roleTitle}
                    <span className="font-medium text-on-surface-variant"> — </span>
                    <span className="text-management">{supervisor.leaderName}</span>
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Supervisão da Presidência da Estaca · {items.length} mordomia(s)
                  </p>
                </div>
              </div>

              {supervisor.phone && (
                <ContactActionButton
                  phone={supervisor.phone}
                  label="Contato"
                  className="w-fit"
                />
              )}
            </div>

            {/* Lista de Mordomias (Acordeões acessíveis) */}
            <div className="space-y-2.5">
              {items.map((item) => {
                const isExpanded = expandedIds.has(item.id);
                const leaders = leadersByStewardship.get(item.id) || [];
                const hasLeader = leaders.length > 0;

                return (
                  <div
                    key={item.id}
                    id={`stewardship-card-${item.id}`}
                    className="bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-xs hover:border-outline-variant transition-all"
                  >
                    <h3 className="m-0">
                      <button
                        type="button"
                        onClick={() => toggleItem(item.id)}
                        aria-expanded={isExpanded}
                        className="w-full flex items-center justify-between gap-3 p-3.5 sm:p-4 text-left hover:bg-surface-container-low/40 active:bg-surface-container-low transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                            <MaterialSymbol name={item.icon} size={20} />
                          </div>

                          <div className="flex flex-col min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm sm:text-base text-on-surface">
                                {item.title}
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container-low text-on-surface-variant border border-outline-variant/40">
                                {item.handbookBadge}
                              </span>
                            </div>

                            {/* Resumo do Líder Responsável diretamente no cabeçalho */}
                            <div className="text-xs mt-1 leading-snug">
                              {hasLeader ? (
                                <span className="text-primary font-semibold">
                                  Responsável:{' '}
                                  {leaders
                                    .map((l) => `${l.name} (${l.unitName})`)
                                    .join(', ')}
                                </span>
                              ) : (
                                <span className="text-on-warning-container font-medium">
                                  Sem líder designado em Contas
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {hasLeader ? (
                            <StatusChip
                              size="sm"
                              variant="success"
                              icon="check"
                              label="Designado"
                              className="hidden sm:inline-flex"
                            />
                          ) : (
                            <StatusChip
                              size="sm"
                              variant="warning"
                              icon="person_add"
                              label="Em aberto"
                              className="hidden sm:inline-flex"
                            />
                          )}

                          <MaterialSymbol
                            name={isExpanded ? 'expand_less' : 'expand_more'}
                            size={22}
                            className="text-on-surface-variant"
                          />
                        </div>
                      </button>
                    </h3>

                    {isExpanded && (
                      <div className="p-4 sm:p-5 pt-3 space-y-4 border-t border-outline-variant/30 bg-surface-container-lowest/40">
                        {/* Bloco 1: Líder Responsável (puxado de Contas / Sumo) + Supervisão */}
                        <div className="rounded-xl border border-outline-variant/50 bg-surface p-3.5 sm:p-4 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                              <MaterialSymbol
                                name="assignment_ind"
                                size={17}
                                className="text-primary"
                              />
                              <span>Líder responsável pela mordomia</span>
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              Supervisão:{' '}
                              <strong className="text-on-surface">
                                {supervisor.roleTitle} ({supervisor.leaderName})
                              </strong>
                            </span>
                          </div>

                          {hasLeader ? (
                            <div className="space-y-2">
                              {leaders.map((leader) => (
                                <div
                                  key={leader.id}
                                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/40"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                                      {leader.name.slice(0, 2).toUpperCase()}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-bold text-sm text-on-surface truncate">
                                        {leader.name}
                                      </p>
                                      <p className="text-xs text-on-surface-variant truncate">
                                        {leader.callingTitle} · {leader.unitName} ·{' '}
                                        <span className="text-primary font-medium">
                                          {leader.scopeLabel}
                                        </span>
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    {leader.phone ? (
                                      <ContactActionButton
                                        phone={leader.phone}
                                        label="WhatsApp"
                                      />
                                    ) : (
                                      <StatusChip
                                        size="sm"
                                        variant="neutral"
                                        label="Sem telefone"
                                      />
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="p-3 rounded-xl bg-warning-container text-on-warning-container border border-warning-border text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                              <div className="flex items-start gap-2">
                                <MaterialSymbol
                                  name="person_off"
                                  size={18}
                                  className="shrink-0 mt-0.5"
                                />
                                <span>
                                  Nenhum líder designado para <strong>{item.title}</strong>.{' '}
                                  {item.isAuditorStewardship
                                    ? 'Ative a opção "Faz parte da Auditoria da Estaca?" na edição da conta do líder.'
                                    : 'Selecione esta mordomia no perfil do Sumo Conselheiro em Contas.'}
                                </span>
                              </div>
                              <Link
                                href="/estaca/gestao/contas/editar"
                                className="inline-flex items-center gap-1 font-bold underline shrink-0"
                              >
                                <span>Designar em Contas</span>
                                <MaterialSymbol name="arrow_forward" size={15} />
                              </Link>
                            </div>
                          )}
                        </div>

                        {/* Bloco 2: Propósito no Manual Geral & Líderes a Apoiar */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="md:col-span-2 p-3.5 rounded-xl border border-outline-variant/40 bg-surface space-y-1.5">
                            <p className="text-xs font-bold text-management flex items-center gap-1.5">
                              <MaterialSymbol name="menu_book" size={16} />
                              <span>Diretriz do Manual Geral</span>
                            </p>
                            <p className="text-xs sm:text-sm text-on-surface leading-relaxed">
                              {item.purposeInHandbook}
                            </p>
                          </div>

                          <div className="p-3.5 rounded-xl border border-outline-variant/40 bg-surface space-y-1.5">
                            <p className="text-xs font-bold text-primary flex items-center gap-1.5">
                              <MaterialSymbol name="groups" size={16} />
                              <span>Quem apoiar e fortalecer</span>
                            </p>
                            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                              {item.leadersToSupport}
                            </p>
                          </div>
                        </div>

                        {/* Bloco 3: Como atuar como Sumo Conselheiro & Perguntas úteis */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/40 bg-surface space-y-2">
                            <p className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                              <MaterialSymbol
                                name="task_alt"
                                size={16}
                                className="text-management"
                              />
                              <span>Como atuar como Sumo Conselheiro</span>
                            </p>
                            <ul className="space-y-1.5 text-xs sm:text-sm text-on-surface-variant">
                              {item.howToActAsHighCouncilor.map((step, idx) => (
                                <li key={idx} className="flex items-start gap-2 leading-relaxed">
                                  <MaterialSymbol
                                    name="chevron_right"
                                    size={16}
                                    className="text-management shrink-0 mt-0.5"
                                  />
                                  <span>{step}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/40 bg-surface space-y-2">
                            <p className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                              <MaterialSymbol
                                name="help_outline"
                                size={16}
                                className="text-primary"
                              />
                              <span>Perguntas úteis para acompanhamento</span>
                            </p>
                            <ul className="space-y-1.5 text-xs sm:text-sm text-on-surface-variant">
                              {item.followUpQuestions.map((question, idx) => (
                                <li key={idx} className="flex items-start gap-2 leading-relaxed">
                                  <span className="font-bold text-primary shrink-0">•</span>
                                  <span>{question}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        {/* Bloco 4: Botões diretos para o Manual Geral */}
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2 border-t border-outline-variant/30">
                          <span className="text-xs font-semibold text-on-surface-variant flex items-center gap-1.5">
                            <MaterialSymbol name="auto_stories" size={16} className="text-management" />
                            <span>Estude diretamente nos manuais oficiais:</span>
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {item.handbookLinks.map((link) => (
                              <a
                                key={`${item.id}-${link.label}`}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Abrir ${link.label} (${link.reference}) para ${item.title} (abre em nova aba)`}
                                className={cn(
                                  'inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                                  link.sourceType === 'manual_oficial'
                                    ? 'bg-surface border border-outline-variant/70 text-on-surface hover:border-primary hover:text-primary'
                                    : 'bg-management/10 text-management border border-management/25 hover:bg-management hover:text-white'
                                )}
                              >
                                <MaterialSymbol name="open_in_new" size={15} />
                                <span>
                                  {link.label} ({link.reference})
                                </span>
                              </a>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* 5. GUIA DO MANUAL GERAL NA ORDEM OFICIAL (INCLUINDO SEÇÕES 1, 4 E 6) */}
      {(filterTab === 'todas' || filterTab === 'manual_geral') &&
        filteredHandbookSections.length > 0 && (
          <section
            aria-labelledby="heading-guia-manual-geral"
            className="space-y-4 pt-4 border-t border-outline-variant/40 mt-2"
            id="section-manual-geral-ordem"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 px-1">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-management text-white flex items-center justify-center shrink-0">
                  <MaterialSymbol name="local_library" size={20} />
                </div>
                <div className="space-y-1">
                  <h2
                    id="heading-guia-manual-geral"
                    className="text-lg sm:text-xl font-extrabold text-on-surface tracking-tight"
                  >
                    Guia de Estudo do Manual Geral (na Ordem Oficial)
                  </h2>
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-2xl leading-relaxed">
                    Trechos essenciais das seções 1, 4 e 6 e demais capítulos pertinentes aos
                    membros do Sumo Conselho para apoiar seu chamado e ajudar outras pessoas.
                  </p>
                </div>
              </div>

              <a
                href={HANDBOOK_URLS.handbooksHub}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir Biblioteca Oficial de Manuais e Chamados da Igreja (abre em nova aba)"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold bg-surface border border-management/30 text-management hover:bg-management hover:text-white transition-colors no-underline shrink-0 w-fit"
              >
                <MaterialSymbol name="open_in_new" size={16} />
                <span>Portal de Manuais e Chamados</span>
              </a>
            </div>

            {/* Legenda rápida de siglas oficiais */}
            <div className="p-3 sm:p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/40 text-xs text-on-surface-variant flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <strong className="text-on-surface">MAS</strong> = Membros Adultos Solteiros
              </span>
              <span>
                <strong className="text-on-surface">JAS</strong> = Jovens Adultos Solteiros
              </span>
              <span>
                <strong className="text-on-surface">THF</strong> = Templo e História da Família
              </span>
              <span>
                <strong className="text-on-surface">ORM</strong> = Organizações dos Rapazes e Moças
              </span>
              <span>
                <strong className="text-on-surface">ECA</strong> = Auditoria da Estaca
              </span>
            </div>

            {/* Acordeões na ordem oficial do Manual Geral */}
            <div className="space-y-2.5">
              {filteredHandbookSections.map((section) => {
                const isExpanded = expandedIds.has(section.id);

                return (
                  <div
                    key={section.id}
                    id={`handbook-section-${section.id}`}
                    className="bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-xs hover:border-outline-variant transition-all"
                  >
                    <h3 className="m-0">
                      <button
                        type="button"
                        onClick={() => toggleItem(section.id)}
                        aria-expanded={isExpanded}
                        className="w-full flex items-center justify-between gap-3 p-3.5 sm:p-4 text-left hover:bg-surface-container-low/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={cn(
                              'w-10 h-10 rounded-full flex items-center justify-center shrink-0 font-bold text-xs',
                              section.isCoreFoundation
                                ? 'bg-management/12 text-management border border-management/25'
                                : 'bg-primary/10 text-primary border border-primary/20'
                            )}
                          >
                            <MaterialSymbol name={section.icon} size={20} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-extrabold text-management">
                                {section.chapterLabel}
                              </span>
                              {section.isCoreFoundation && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-management/10 text-management">
                                  Fundamento essencial
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-sm sm:text-base text-on-surface block mt-0.5">
                              {section.title}
                            </span>
                            <span className="text-xs text-on-surface-variant block mt-0.5">
                              {section.subtitle}
                            </span>
                          </div>
                        </div>

                        <MaterialSymbol
                          name={isExpanded ? 'expand_less' : 'expand_more'}
                          size={22}
                          className="text-on-surface-variant shrink-0"
                        />
                      </button>
                    </h3>

                    {isExpanded && (
                      <div className="p-4 sm:p-5 pt-3 space-y-4 border-t border-outline-variant/30 bg-surface-container-lowest/40">
                        {section.renderKeyPointsAsDropdown ? (
                          <div className="space-y-2">
                            {section.keyPoints.map((point, idx) => {
                              const subId = `${section.id}::sub::${idx}`;
                              const isSubExpanded = expandedIds.has(subId);
                              return (
                                <div
                                  key={subId}
                                  id={`handbook-subtopic-${section.id}-${idx}`}
                                  className="rounded-xl border border-outline-variant/50 bg-surface overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={() => toggleItem(subId)}
                                    aria-expanded={isSubExpanded}
                                    className="w-full flex items-center justify-between gap-3 p-3.5 min-h-[44px] text-left hover:bg-surface-container-low/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                                  >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                      <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container text-xs font-bold flex items-center justify-center shrink-0">
                                        {idx + 1}
                                      </span>
                                      <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="font-bold text-xs sm:text-sm text-on-surface">
                                          {point.heading}
                                        </span>
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-info-container text-on-info-container shrink-0">
                                          {point.reference}
                                        </span>
                                      </div>
                                    </div>
                                    <MaterialSymbol
                                      name={isSubExpanded ? 'expand_less' : 'expand_more'}
                                      size={20}
                                      className="text-on-surface-variant shrink-0"
                                    />
                                  </button>
                                  {isSubExpanded && (
                                    <div className="px-4 pb-4 pt-3 border-t border-outline-variant/30 bg-surface-container-lowest/60">
                                      <div className="text-xs sm:text-sm text-on-surface leading-relaxed whitespace-pre-line">
                                        {point.summary}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {section.keyPoints.map((point, idx) => (
                              <div
                                key={idx}
                                className="p-3.5 rounded-xl border border-outline-variant/40 bg-surface space-y-1"
                              >
                                <div className="flex items-baseline justify-between gap-2">
                                  <p className="font-bold text-xs sm:text-sm text-on-surface">
                                    {point.heading}
                                  </p>
                                  <span className="text-[11px] font-bold text-management shrink-0">
                                    {point.reference}
                                  </span>
                                </div>
                                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                                  {point.summary}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {section.relatedStewardships &&
                          section.relatedStewardships.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap text-xs">
                              <span className="font-semibold text-on-surface-variant">
                                Mordomias relacionadas:
                              </span>
                              {section.relatedStewardships.map((st) => (
                                <span
                                  key={st}
                                  className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold"
                                >
                                  {st}
                                </span>
                              ))}
                            </div>
                          )}

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/30">
                          {section.handbookLinks.map((link) => (
                            <a
                              key={`${section.id}-${link.label}`}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Abrir ${link.label} (${link.reference}) no Manual Geral (abre em nova aba)`}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold bg-management/10 text-management border border-management/25 hover:bg-management hover:text-white transition-colors no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <MaterialSymbol name="open_in_new" size={15} />
                              <span>{link.label}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Outros Manuais Aprovados da Igreja */}
            <div className="pt-2 space-y-2.5">
              <h3 className="text-sm font-bold text-on-surface px-1">
                Outros Manuais e Recursos Aprovados pela Igreja
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {OFFICIAL_CHURCH_MANUALS_RESOURCES.map((res) => (
                  <a
                    key={res.id}
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir ${res.title} no site oficial da Igreja (abre em nova aba)`}
                    className="group p-4 rounded-2xl bg-surface border border-outline-variant/60 hover:border-management transition-all flex items-start gap-3 no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div className="w-10 h-10 rounded-full bg-management/10 text-management group-hover:bg-management group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                      <MaterialSymbol name={res.icon} size={20} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-on-surface group-hover:text-management transition-colors">
                          {res.title}
                        </span>
                        <MaterialSymbol
                          name="open_in_new"
                          size={16}
                          className="text-on-surface-variant group-hover:text-management shrink-0"
                        />
                      </div>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        {res.description}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}
    </div>
  );
}
