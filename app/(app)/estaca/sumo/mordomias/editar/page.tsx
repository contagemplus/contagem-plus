'use client';

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  ConfirmDialog,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  StatusChip,
  TextArea,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';
import {
  GENERAL_HANDBOOK_ORDER_SECTIONS,
  OFFICIAL_STEWARDSHIPS,
  PRESIDENCY_GROUPS,
  STEWARDSHIPS_HANDBOOK_UPDATED_EVENT,
  getEffectiveHandbookSections,
  getEffectiveStewardships,
  hasHandbookSectionOverride,
  hasStewardshipOverride,
  resetAllStewardshipHandbookOverrides,
  resetSingleHandbookSectionOverride,
  resetSingleStewardshipOverride,
  resolvePresidencySupervisors,
  saveHandbookSectionOverride,
  saveStewardshipOverride,
  saveStewardshipPresidencyAssignments,
  type GeneralHandbookOrderSection,
  type PresidencyGroupKey,
} from '@/lib/services/stake-stewardships-handbook';
import { cn } from '@/lib/utils';

type EditorTab = 'atribuicao' | 'mordomias' | 'manual';
type GroupFilter = 'todas' | PresidencyGroupKey;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export default function EditarMordomiasEGuiaPage() {
  const { stake } = useStakeScope();
  const stakeId = stake?.id || 's1';

  const assignmentSearchId = useId();
  const stewardshipPresidencySelectId = useId();

  const [activeTab, setActiveTab] = useState<EditorTab>('atribuicao');
  const [refreshKey, setRefreshKey] = useState(0);
  const [showResetAllConfirm, setShowResetAllConfirm] = useState(false);

  // Dados efetivos sincronizados (padrão + customizações)
  const effectiveStewardships = useMemo(() => {
    void refreshKey;
    return getEffectiveStewardships(stakeId);
  }, [stakeId, refreshKey]);

  const effectiveHandbookSections = useMemo(() => {
    void refreshKey;
    return getEffectiveHandbookSections(stakeId);
  }, [stakeId, refreshKey]);

  const supervisors = useMemo(() => {
    void refreshKey;
    return resolvePresidencySupervisors(stakeId);
  }, [stakeId, refreshKey]);

  // =========================================================================
  // ABA 1: ATRIBUIÇÃO DE MORDOMIAS À LIDERANÇA DA ESTACA (PRESIDÊNCIA)
  // =========================================================================
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [draftAssignments, setDraftAssignments] = useState<
    Record<string, PresidencyGroupKey>
  >(() => {
    const initial: Record<string, PresidencyGroupKey> = {};
    for (const item of getEffectiveStewardships(stakeId)) {
      initial[item.id] = item.presidencyGroup;
    }
    return initial;
  });
  const [isSavingAssignments, setIsSavingAssignments] = useState(false);

  // =========================================================================
  // ABA 2: TEXTOS DAS MORDOMIAS
  // =========================================================================
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('todas');
  const [selectedStewardshipId, setSelectedStewardshipId] = useState<string>(
    () => OFFICIAL_STEWARDSHIPS[0]?.id || 'mord_sociedade_socorro'
  );
  const [stPresidencyGroup, setStPresidencyGroup] =
    useState<PresidencyGroupKey>('presidente');
  const [stTitle, setStTitle] = useState('');
  const [stBadge, setStBadge] = useState('');
  const [stSummary, setStSummary] = useState('');
  const [stPurpose, setStPurpose] = useState('');
  const [stLeadersToSupport, setStLeadersToSupport] = useState('');
  const [stHowToAct, setStHowToAct] = useState('');
  const [stQuestions, setStQuestions] = useState('');
  const [isSavingStewardship, setIsSavingStewardship] = useState(false);

  // =========================================================================
  // ABA 3: TEXTOS DO MANUAL GERAL (ORDEM OFICIAL)
  // =========================================================================
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    () => GENERAL_HANDBOOK_ORDER_SECTIONS[0]?.id || 'gh_cap_1'
  );
  const [secTitle, setSecTitle] = useState('');
  const [secSubtitle, setSecSubtitle] = useState('');
  const [secKeyPoints, setSecKeyPoints] = useState<
    GeneralHandbookOrderSection['keyPoints']
  >([]);
  const [isSavingSection, setIsSavingSection] = useState(false);

  // Ouve eventos globais de atualização (inclusive em outras abas ou após reset)
  useEffect(() => {
    const handleUpdate = () => setRefreshKey((k) => k + 1);
    window.addEventListener(STEWARDSHIPS_HANDBOOK_UPDATED_EVENT, handleUpdate);
    return () => {
      window.removeEventListener(STEWARDSHIPS_HANDBOOK_UPDATED_EVENT, handleUpdate);
    };
  }, []);

  // Sincroniza rascunho de atribuições quando stakeId ou overrides mudarem
  useEffect(() => {
    const next: Record<string, PresidencyGroupKey> = {};
    for (const item of effectiveStewardships) {
      next[item.id] = item.presidencyGroup;
    }
    setDraftAssignments(next);
  }, [effectiveStewardships]);

  const currentStewardship = useMemo(
    () =>
      effectiveStewardships.find((item) => item.id === selectedStewardshipId) ||
      effectiveStewardships[0],
    [effectiveStewardships, selectedStewardshipId]
  );

  // Popula formulário da Aba 2 ao trocar a mordomia selecionada ou salvar
  const loadStewardshipForm = useCallback(
    (stewardshipId: string) => {
      const target =
        getEffectiveStewardships(stakeId).find((i) => i.id === stewardshipId) ||
        OFFICIAL_STEWARDSHIPS[0];
      if (!target) return;
      setStPresidencyGroup(target.presidencyGroup);
      setStTitle(target.title);
      setStBadge(target.handbookBadge);
      setStSummary(target.summary);
      setStPurpose(target.purposeInHandbook);
      setStLeadersToSupport(target.leadersToSupport);
      setStHowToAct(target.howToActAsHighCouncilor.join('\n'));
      setStQuestions(target.followUpQuestions.join('\n'));
    },
    [stakeId]
  );

  useEffect(() => {
    loadStewardshipForm(selectedStewardshipId);
  }, [selectedStewardshipId, refreshKey, loadStewardshipForm]);

  const currentSection = useMemo(
    () =>
      effectiveHandbookSections.find((s) => s.id === selectedSectionId) ||
      effectiveHandbookSections[0],
    [effectiveHandbookSections, selectedSectionId]
  );

  const loadSectionForm = useCallback(
    (sectionId: string) => {
      const target =
        getEffectiveHandbookSections(stakeId).find((s) => s.id === sectionId) ||
        GENERAL_HANDBOOK_ORDER_SECTIONS[0];
      if (!target) return;
      setSecTitle(target.title);
      setSecSubtitle(target.subtitle);
      setSecKeyPoints(target.keyPoints.map((kp) => ({ ...kp })));
    },
    [stakeId]
  );

  useEffect(() => {
    loadSectionForm(selectedSectionId);
  }, [selectedSectionId, refreshKey, loadSectionForm]);

  // =========================================================================
  // CONTAGENS E FILTROS DA ABA 1
  // =========================================================================
  const draftCounts = useMemo(() => {
    const counts: Record<PresidencyGroupKey, number> = {
      presidente: 0,
      primeiro_conselheiro: 0,
      segundo_conselheiro: 0,
    };
    for (const item of effectiveStewardships) {
      const assigned = draftAssignments[item.id] || item.presidencyGroup;
      counts[assigned] += 1;
    }
    return counts;
  }, [effectiveStewardships, draftAssignments]);

  const filteredAssignmentItems = useMemo(() => {
    const q = normalizeText(assignmentSearch);
    if (!q) return effectiveStewardships;
    return effectiveStewardships.filter((item) => {
      const currentAssigned = draftAssignments[item.id] || item.presidencyGroup;
      const supervisor = supervisors[currentAssigned];
      const text = normalizeText(
        `${item.title} ${item.code} ${item.handbookBadge} ${supervisor.roleTitle} ${supervisor.leaderName}`
      );
      return text.includes(q);
    });
  }, [effectiveStewardships, assignmentSearch, draftAssignments, supervisors]);

  const defaultAssignmentsMap = useMemo(() => {
    const map: Record<string, PresidencyGroupKey> = {};
    for (const base of OFFICIAL_STEWARDSHIPS) {
      map[base.id] = base.presidencyGroup;
    }
    return map;
  }, []);

  const hasUnsavedAssignmentChanges = useMemo(() => {
    return effectiveStewardships.some(
      (item) => (draftAssignments[item.id] || item.presidencyGroup) !== item.presidencyGroup
    );
  }, [effectiveStewardships, draftAssignments]);

  // =========================================================================
  // HANDLERS DE SALVAMENTO E RESTAURAÇÃO
  // =========================================================================
  const handleSaveAssignments = () => {
    setIsSavingAssignments(true);
    try {
      saveStewardshipPresidencyAssignments(stakeId, draftAssignments);
      setRefreshKey((k) => k + 1);
      toast.success('Atribuição das mordomias à Presidência salva com sucesso!');
    } catch {
      toast.error('Erro ao salvar a distribuição das mordomias.');
    } finally {
      setIsSavingAssignments(false);
    }
  };

  const handleResetAssignmentsToDefault = () => {
    saveStewardshipPresidencyAssignments(stakeId, defaultAssignmentsMap);
    setDraftAssignments(defaultAssignmentsMap);
    setRefreshKey((k) => k + 1);
    toast.success('Atribuições à Presidência restauradas para o padrão original.');
  };

  const handleSaveStewardship = () => {
    if (!currentStewardship) return;
    setIsSavingStewardship(true);
    try {
      saveStewardshipOverride(stakeId, currentStewardship.id, {
        presidencyGroup: stPresidencyGroup,
        title: stTitle.trim() || currentStewardship.title,
        handbookBadge: stBadge.trim() || currentStewardship.handbookBadge,
        summary: stSummary.trim() || currentStewardship.summary,
        purposeInHandbook: stPurpose.trim() || currentStewardship.purposeInHandbook,
        leadersToSupport: stLeadersToSupport.trim() || currentStewardship.leadersToSupport,
        howToActAsHighCouncilor: stHowToAct
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        followUpQuestions: stQuestions
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      });
      setRefreshKey((k) => k + 1);
      toast.success(`Mordomia "${stTitle.trim() || currentStewardship.title}" salva com sucesso!`);
    } catch {
      toast.error('Erro ao salvar alterações da mordomia.');
    } finally {
      setIsSavingStewardship(false);
    }
  };

  const handleResetCurrentStewardship = () => {
    if (!currentStewardship) return;
    resetSingleStewardshipOverride(stakeId, currentStewardship.id);
    setRefreshKey((k) => k + 1);
    loadStewardshipForm(currentStewardship.id);
    toast.success(`"${currentStewardship.title}" restaurada para o padrão original.`);
  };

  const handleSaveSection = () => {
    if (!currentSection) return;
    setIsSavingSection(true);
    try {
      saveHandbookSectionOverride(stakeId, currentSection.id, {
        title: secTitle.trim() || currentSection.title,
        subtitle: secSubtitle.trim() || currentSection.subtitle,
        keyPoints: secKeyPoints
          .map((kp) => ({
            heading: kp.heading.trim(),
            reference: kp.reference.trim(),
            summary: kp.summary.trim(),
          }))
          .filter((kp) => kp.heading || kp.summary),
      });
      setRefreshKey((k) => k + 1);
      toast.success(`${currentSection.chapterLabel} atualizado com sucesso!`);
    } catch {
      toast.error('Erro ao salvar alterações do capítulo.');
    } finally {
      setIsSavingSection(false);
    }
  };

  const handleResetCurrentSection = () => {
    if (!currentSection) return;
    resetSingleHandbookSectionOverride(stakeId, currentSection.id);
    setRefreshKey((k) => k + 1);
    loadSectionForm(currentSection.id);
    toast.success(`${currentSection.chapterLabel} restaurado para o padrão original.`);
  };

  const handleResetAll = () => {
    resetAllStewardshipHandbookOverrides(stakeId);
    setShowResetAllConfirm(false);
    setRefreshKey((k) => k + 1);
    toast.success(
      'Todas as atribuições e textos de Mordomias e Designações voltaram ao padrão original.'
    );
  };

  const filteredStewardshipChips = useMemo(() => {
    if (groupFilter === 'todas') return effectiveStewardships;
    return effectiveStewardships.filter((i) => i.presidencyGroup === groupFilter);
  }, [effectiveStewardships, groupFilter]);

  const presidencySelectOptions = useMemo(
    () =>
      PRESIDENCY_GROUPS.map((group) => ({
        value: group.key,
        label: `${group.roleTitle} — ${supervisors[group.key].leaderName}`,
      })),
    [supervisors]
  );

  return (
    <CouncilEditGuard cardId="mordomias" backHref="/estaca/sumo/mordomias">
      <div
        className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto"
        id="stake-mordomias-editor-container"
      >
      {/* 1. CABEÇALHO & RESTAURAÇÃO GERAL */}
      <header className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo/mordomias" />

        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-management">
              Editar Mordomias e Guia
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant max-w-2xl leading-relaxed">
              Escolha a qual líder da Presidência da Estaca cada mordomia pertence, edite as
              orientações práticas ou restaure os textos para o padrão original.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <SecondaryButton
              iconLeft="restart_alt"
              onClick={() => setShowResetAllConfirm(true)}
              className="min-h-[44px] w-full sm:w-auto justify-center text-xs bg-error-container/60 text-on-error-container border border-error-border hover:bg-error-container"
            >
              Restaurar Padrão Geral
            </SecondaryButton>
          </div>
        </div>
      </header>

      {/* 2. ABAS PRINCIPAIS DE EDIÇÃO */}
      <nav
        aria-label="Modos de edição de Mordomias e Designações"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2"
      >
        {(
          [
            {
              key: 'atribuicao',
              label: 'Atribuição à Presidência',
              icon: 'supervisor_account',
            },
            {
              key: 'mordomias',
              label: 'Textos das Mordomias',
              icon: 'edit_note',
            },
            {
              key: 'manual',
              label: 'Textos do Manual Geral',
              icon: 'menu_book',
            },
          ] as { key: EditorTab; label: string; icon: string }[]
        ).map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              aria-pressed={isActive}
              className={cn(
                'min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isActive
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'bg-surface border border-outline-variant/60 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
              )}
            >
              <MaterialSymbol name={tab.icon} size={18} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* =================================================================== */}
      {/* ABA 1: ATRIBUIÇÃO DE MORDOMIAS À PRESIDÊNCIA DA ESTACA              */}
      {/* =================================================================== */}
      {activeTab === 'atribuicao' && (
        <section
          aria-label="Atribuição de mordomias por líder da Presidência da Estaca"
          className="space-y-4"
        >
          {/* Resumo ao vivo da distribuição entre os 3 líderes */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {PRESIDENCY_GROUPS.map((group) => {
              const supervisor = supervisors[group.key];
              const count = draftCounts[group.key];
              return (
                <Card key={group.key} className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name={group.icon} size={20} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface-variant">
                        {group.roleTitle}
                      </p>
                      <p className="text-sm font-bold text-on-surface truncate">
                        {supervisor.leaderName}
                      </p>
                    </div>
                  </div>
                  <StatusChip
                    size="sm"
                    variant="info"
                    label={`${count} mordomia${count === 1 ? '' : 's'}`}
                  />
                </Card>
              );
            })}
          </div>

          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-outline-variant/40 pb-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  Distribuição das {effectiveStewardships.length} Mordomias
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Selecione o líder da Presidência da Estaca responsável por cada mordomia e salve a
                  distribuição.
                </p>
              </div>
              <div className="w-full sm:max-w-xs">
                <label htmlFor={assignmentSearchId} className="sr-only">
                  Filtrar mordomia para atribuição
                </label>
                <Input
                  id={assignmentSearchId}
                  type="text"
                  placeholder="Filtrar mordomia..."
                  value={assignmentSearch}
                  onChange={(e) => setAssignmentSearch(e.target.value)}
                  iconLeft={<MaterialSymbol name="search" size={18} />}
                  iconRight={
                    assignmentSearch ? (
                      <button
                        type="button"
                        onClick={() => setAssignmentSearch('')}
                        aria-label="Limpar filtro"
                        className="w-9 h-9 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors leading-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <MaterialSymbol name="close" size={16} className="leading-none" />
                      </button>
                    ) : undefined
                  }
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredAssignmentItems.map((item) => {
                const selectedGroup = draftAssignments[item.id] || item.presidencyGroup;
                const baseGroup =
                  OFFICIAL_STEWARDSHIPS.find((b) => b.id === item.id)?.presidencyGroup ||
                  item.presidencyGroup;
                const isChangedFromDefault = selectedGroup !== baseGroup;

                return (
                  <div
                    key={item.id}
                    className="p-3 sm:p-3.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                        <MaterialSymbol name={item.icon} size={20} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-on-surface">
                            {item.title}
                          </span>
                          {isChangedFromDefault && (
                            <StatusChip size="sm" variant="info" label="Alterada" />
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          {item.handbookBadge}
                        </p>
                      </div>
                    </div>

                    <div className="w-full sm:w-72 shrink-0">
                      <Select
                        aria-label={`Líder da Presidência responsável por ${item.title}`}
                        value={selectedGroup}
                        onChange={(e) => {
                          const value = e.target.value as PresidencyGroupKey;
                          setDraftAssignments((prev) => ({
                            ...prev,
                            [item.id]: value,
                          }));
                        }}
                        options={presidencySelectOptions}
                      />
                    </div>
                  </div>
                );
              })}

              {filteredAssignmentItems.length === 0 && (
                <div className="p-6 text-center text-sm text-on-surface-variant">
                  Nenhuma mordomia encontrada para &quot;{assignmentSearch}&quot;.
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-outline-variant/40">
              <SecondaryButton
                iconLeft="undo"
                onClick={handleResetAssignmentsToDefault}
                className="min-h-[44px] w-full sm:w-auto justify-center text-xs sm:text-sm"
              >
                Restaurar atribuição padrão
              </SecondaryButton>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                {hasUnsavedAssignmentChanges && (
                  <StatusChip
                    size="sm"
                    variant="warning"
                    icon="edit"
                    label="Alterações não salvas"
                    className="self-center"
                  />
                )}
                <PrimaryButton
                  iconLeft="save"
                  onClick={handleSaveAssignments}
                  isLoading={isSavingAssignments}
                  className="min-h-[44px] w-full sm:w-auto justify-center"
                >
                  Salvar distribuição
                </PrimaryButton>
              </div>
            </div>
          </Card>
        </section>
      )}

      {/* =================================================================== */}
      {/* ABA 2: TEXTOS DAS MORDOMIAS (SEMELHANTE A /guia-atuacao/editar)     */}
      {/* =================================================================== */}
      {activeTab === 'mordomias' && currentStewardship && (
        <section aria-label="Edição de textos das mordomias" className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-outline-variant/40 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'todas', label: `Todas (${effectiveStewardships.length})` },
                    { key: 'presidente', label: 'Presidente' },
                    { key: 'primeiro_conselheiro', label: '1º Conselheiro' },
                    { key: 'segundo_conselheiro', label: '2º Conselheiro' },
                  ] as { key: GroupFilter; label: string }[]
                ).map((f) => {
                  const active = groupFilter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setGroupFilter(f.key)}
                      aria-pressed={active}
                      className={cn(
                        'min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                        active
                          ? 'bg-primary text-on-primary'
                          : 'bg-neutral-container text-on-neutral-container hover:bg-surface-container'
                      )}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-semibold text-on-surface-variant">
                Selecionada:{' '}
                <strong className="text-on-surface">{currentStewardship.title}</strong>
              </span>
            </div>

            {/* Chips de seleção das mordomias */}
            <div className="flex flex-wrap gap-2">
              {filteredStewardshipChips.map((item) => {
                const isSelected = item.id === currentStewardship.id;
                const isCustomized = hasStewardshipOverride(stakeId, item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedStewardshipId(item.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      'min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all border flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isSelected
                        ? 'bg-info-container border-management text-on-info-container font-bold ring-2 ring-management/25'
                        : 'bg-surface border-outline-variant/60 hover:bg-surface-container-low text-on-surface-variant'
                    )}
                  >
                    <MaterialSymbol name={item.icon} size={16} />
                    <span>{item.title}</span>
                    {isCustomized && (
                      <span
                        className="w-2 h-2 rounded-full bg-management shrink-0"
                        title="Possui personalização"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/40 pb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusChip variant="info" size="sm" label={stBadge || currentStewardship.handbookBadge} />
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  Editando: {stTitle || currentStewardship.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleResetCurrentStewardship}
                className="min-h-[40px] px-2 text-xs font-semibold text-on-error-container hover:underline flex items-center gap-1 cursor-pointer self-start sm:self-auto"
              >
                <MaterialSymbol name="undo" size={16} />
                <span>Restaurar esta mordomia ao padrão</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                id={stewardshipPresidencySelectId}
                label="Líder da Presidência Responsável"
                value={stPresidencyGroup}
                onChange={(e) => setStPresidencyGroup(e.target.value as PresidencyGroupKey)}
                options={presidencySelectOptions}
              />

              <Input
                label="Referência no Manual Geral"
                value={stBadge}
                onChange={(e) => setStBadge(e.target.value)}
              />
            </div>

            <Input
              label="Título da Mordomia"
              value={stTitle}
              onChange={(e) => setStTitle(e.target.value)}
            />

            <TextArea
              label="Resumo Curto"
              value={stSummary}
              onChange={(e) => setStSummary(e.target.value)}
              rows={2}
            />

            <TextArea
              label="Diretriz do Manual Geral"
              value={stPurpose}
              onChange={(e) => setStPurpose(e.target.value)}
              rows={4}
            />

            <TextArea
              label="Quem Apoiar e Fortalecer"
              value={stLeadersToSupport}
              onChange={(e) => setStLeadersToSupport(e.target.value)}
              rows={2}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <TextArea
                label="Como Atuar como Sumo Conselheiro (1 orientação por linha)"
                value={stHowToAct}
                onChange={(e) => setStHowToAct(e.target.value)}
                rows={5}
              />

              <TextArea
                label="Perguntas Úteis para Acompanhamento (1 pergunta por linha)"
                value={stQuestions}
                onChange={(e) => setStQuestions(e.target.value)}
                rows={5}
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-outline-variant/40">
              <Link href="/estaca/sumo/mordomias" className="no-underline w-full sm:w-auto">
                <SecondaryButton className="w-full sm:w-auto justify-center min-h-[44px]">
                  Voltar
                </SecondaryButton>
              </Link>
              <PrimaryButton
                iconLeft="save"
                onClick={handleSaveStewardship}
                isLoading={isSavingStewardship}
                className="w-full sm:w-auto justify-center min-h-[44px]"
              >
                Salvar Alterações
              </PrimaryButton>
            </div>
          </Card>
        </section>
      )}

      {/* =================================================================== */}
      {/* ABA 3: TEXTOS DO GUIA DO MANUAL GERAL (ORDEM OFICIAL)               */}
      {/* =================================================================== */}
      {activeTab === 'manual' && currentSection && (
        <section aria-label="Edição de textos do Guia do Manual Geral" className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-semibold text-on-surface-variant">
                Selecione o capítulo na ordem do Manual Geral:
              </p>
              <span className="text-xs font-semibold text-on-surface">
                {currentSection.chapterLabel}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {effectiveHandbookSections.map((sec) => {
                const isSelected = sec.id === currentSection.id;
                const isCustomized = hasHandbookSectionOverride(stakeId, sec.id);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSelectedSectionId(sec.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      'min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isSelected
                        ? 'bg-info-container border-management text-on-info-container font-bold ring-2 ring-management/25'
                        : 'bg-surface border-outline-variant/60 hover:bg-surface-container-low text-on-surface-variant'
                    )}
                  >
                    <MaterialSymbol name={sec.icon} size={16} />
                    <span>{sec.chapterLabel}</span>
                    {isCustomized && (
                      <span
                        className="w-2 h-2 rounded-full bg-management shrink-0"
                        title="Possui personalização"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/40 pb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusChip variant="info" size="sm" label={currentSection.chapterLabel} />
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  Editando: {secTitle || currentSection.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleResetCurrentSection}
                className="min-h-[40px] px-2 text-xs font-semibold text-on-error-container hover:underline flex items-center gap-1 cursor-pointer self-start sm:self-auto"
              >
                <MaterialSymbol name="undo" size={16} />
                <span>Restaurar este capítulo ao padrão</span>
              </button>
            </div>

            <Input
              label="Título do Capítulo"
              value={secTitle}
              onChange={(e) => setSecTitle(e.target.value)}
            />

            <Input
              label="Subtítulo / Seções de Referência"
              value={secSubtitle}
              onChange={(e) => setSecSubtitle(e.target.value)}
            />

            <div className="space-y-3 pt-1">
              <p className="text-xs font-bold text-on-surface">
                Pontos-chave do Capítulo
              </p>
              {secKeyPoints.map((kp, index) => (
                <div
                  key={index}
                  className="p-3.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2">
                      <Input
                        label={`Título do tópico ${index + 1}`}
                        value={kp.heading}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSecKeyPoints((prev) =>
                            prev.map((item, i) =>
                              i === index ? { ...item, heading: val } : item
                            )
                          );
                        }}
                      />
                    </div>
                    <Input
                      label="Seção (ex.: 6.5.1)"
                      value={kp.reference}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSecKeyPoints((prev) =>
                          prev.map((item, i) =>
                            i === index ? { ...item, reference: val } : item
                          )
                        );
                      }}
                    />
                  </div>
                  <TextArea
                    label="Resumo"
                    value={kp.summary}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSecKeyPoints((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, summary: val } : item
                        )
                      );
                    }}
                    rows={currentSection.renderKeyPointsAsDropdown ? 7 : 3}
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-outline-variant/40">
              <Link href="/estaca/sumo/mordomias" className="no-underline w-full sm:w-auto">
                <SecondaryButton className="w-full sm:w-auto justify-center min-h-[44px]">
                  Voltar
                </SecondaryButton>
              </Link>
              <PrimaryButton
                iconLeft="save"
                onClick={handleSaveSection}
                isLoading={isSavingSection}
                className="w-full sm:w-auto justify-center min-h-[44px]"
              >
                Salvar Alterações
              </PrimaryButton>
            </div>
          </Card>
        </section>
      )}

      {/* MODAL DE CONFIRMAÇÃO PARA RESTAURAÇÃO COMPLETA */}
      <ConfirmDialog
        isOpen={showResetAllConfirm}
        title="Restaurar todo o padrão de Mordomias?"
        description="Todas as alterações manuais na atribuição da Presidência da Estaca e nos textos de mordomias e capítulos do Manual Geral serão descartadas e restauradas ao padrão oficial. Esta ação não pode ser desfeita."
        confirmText="Sim, Restaurar Padrão Original"
        cancelText="Cancelar"
        isDestructive
        onConfirm={handleResetAll}
        onCancel={() => setShowResetAllConfirm(false)}
      />
      </div>
    </CouncilEditGuard>
  );
}
