'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  Input,
  TextArea,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  toast,
  ConfirmDialog,
  RouteLoadingView,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';
import {
  OFFICIAL_INDICATORS,
  IndicatorGuideItem,
  getGuideCustomContent,
  removeGuideSectionOverrides,
  saveGuideCustomContent,
  resetGuideCustomContent,
} from '@/lib/services/stake-sumo-guide';
import { cn } from '@/lib/utils';

export default function EditarTextosGuiaPage() {
  const { stake } = useStakeScope();
  const stakeId = stake?.id || 's1';

  const [selectedId, setSelectedId] = useState<string>('va1');
  const [activeTab, setActiveTab] = useState<'VA' | 'RT'>('VA');
  const [mounted, setMounted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showResetAllConfirm, setShowResetAllConfirm] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [definition, setDefinition] = useState('');
  const [leaderObjective, setLeaderObjective] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [localLeader, setLocalLeader] = useState('');
  const [whatToObserve, setWhatToObserve] = useState('');
  const [questions, setQuestions] = useState('');
  const [actions, setActions] = useState('');
  const [expectedCommunication, setExpectedCommunication] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [synthesis, setSynthesis] = useState('');

  const currentIndicator = OFFICIAL_INDICATORS.find((i) => i.id === selectedId) || OFFICIAL_INDICATORS[0];

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load content for selected indicator (including existing overrides)
  useEffect(() => {
    if (!currentIndicator) return;
    const overrides = getGuideCustomContent(stakeId);
    const custom = overrides[currentIndicator.id] || {};

    setTitle(custom.title || currentIndicator.title);
    setObjective(custom.objective || currentIndicator.objective);
    setDefinition(custom.definition || currentIndicator.definition);
    setLeaderObjective(custom.leaderAction?.objective || currentIndicator.leaderAction.objective);
    setResponsibilities((custom.leaderAction?.responsibilities || currentIndicator.leaderAction.responsibilities).join('\n'));
    setLocalLeader(custom.localAction?.mainLeaderToStrengthen || currentIndicator.localAction.mainLeaderToStrengthen);
    setWhatToObserve((custom.localAction?.whatToObserve || currentIndicator.localAction.whatToObserve).join('\n'));
    setQuestions((custom.questions || currentIndicator.questions).join('\n'));
    setActions((custom.actions || currentIndicator.actions).join('\n'));
    setExpectedCommunication(custom.expectedCommunication || currentIndicator.expectedCommunication);
    setExpectedResult(custom.expectedResult || currentIndicator.expectedResult);
    setSynthesis(custom.quickGuide?.synthesis || currentIndicator.quickGuide.synthesis);
  }, [selectedId, currentIndicator, stakeId]);

  const handleSave = () => {
    setIsSaving(true);
    try {
      const updated: Partial<IndicatorGuideItem> = {
        title: title.trim(),
        objective: objective.trim(),
        definition: definition.trim(),
        leaderAction: {
          objective: leaderObjective.trim(),
          responsibilities: responsibilities.split('\n').map((r) => r.trim()).filter(Boolean),
        },
        localAction: {
          mainLeaderToStrengthen: localLeader.trim(),
          whatToObserve: whatToObserve.split('\n').map((w) => w.trim()).filter(Boolean),
        },
        questions: questions.split('\n').map((q) => q.trim()).filter(Boolean),
        actions: actions.split('\n').map((a) => a.trim()).filter(Boolean),
        expectedCommunication: expectedCommunication.trim(),
        expectedResult: expectedResult.trim(),
        quickGuide: {
          ...currentIndicator.quickGuide,
          synthesis: synthesis.trim(),
          mainLeaderToStrengthen: localLeader.trim(),
        },
      };

      saveGuideCustomContent(stakeId, currentIndicator.id, updated);
      toast.success(`Conteúdo de ${currentIndicator.code} salvo com sucesso!`);
    } catch {
      toast.error('Erro ao salvar customização do indicador.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetCurrent = () => {
    try {
      removeGuideSectionOverrides(stakeId, [currentIndicator.id, currentIndicator.code]);

      // Reset form to official PDF text
      setTitle(currentIndicator.title);
      setObjective(currentIndicator.objective);
      setDefinition(currentIndicator.definition);
      setLeaderObjective(currentIndicator.leaderAction.objective);
      setResponsibilities(currentIndicator.leaderAction.responsibilities.join('\n'));
      setLocalLeader(currentIndicator.localAction.mainLeaderToStrengthen);
      setWhatToObserve(currentIndicator.localAction.whatToObserve.join('\n'));
      setQuestions(currentIndicator.questions.join('\n'));
      setActions(currentIndicator.actions.join('\n'));
      setExpectedCommunication(currentIndicator.expectedCommunication);
      setExpectedResult(currentIndicator.expectedResult);
      setSynthesis(currentIndicator.quickGuide.synthesis);

      toast.success(`${currentIndicator.code} restaurado para o padrão original do PDF.`);
    } catch {
      toast.error('Erro ao restaurar indicador.');
    }
  };

  const handleResetAll = () => {
    resetGuideCustomContent(stakeId);
    setShowResetAllConfirm(false);
    // Reload current
    if (currentIndicator) {
      setTitle(currentIndicator.title);
      setObjective(currentIndicator.objective);
      setDefinition(currentIndicator.definition);
      setLeaderObjective(currentIndicator.leaderAction.objective);
      setResponsibilities(currentIndicator.leaderAction.responsibilities.join('\n'));
      setLocalLeader(currentIndicator.localAction.mainLeaderToStrengthen);
      setWhatToObserve(currentIndicator.localAction.whatToObserve.join('\n'));
      setQuestions(currentIndicator.questions.join('\n'));
      setActions(currentIndicator.actions.join('\n'));
      setExpectedCommunication(currentIndicator.expectedCommunication);
      setExpectedResult(currentIndicator.expectedResult);
      setSynthesis(currentIndicator.quickGuide.synthesis);
    }
    toast.success('Todo o Guia de Atuação foi restaurado para o padrão oficial do PDF.');
  };

  if (!mounted) {
    return (
      <CouncilEditGuard cardId="guia" backHref="/estaca/sumo/guia-atuacao">
        <RouteLoadingView title="Carregando editor do guia..." variant="detail" />
      </CouncilEditGuard>
    );
  }

  const vaIndicators = OFFICIAL_INDICATORS.filter((i) => i.type === 'VA');
  const rtIndicators = OFFICIAL_INDICATORS.filter((i) => i.type === 'RT');
  const listToDisplay = activeTab === 'VA' ? vaIndicators : rtIndicators;

  return (
    <CouncilEditGuard cardId="guia" backHref="/estaca/sumo/guia-atuacao">
      <div className="flex flex-col gap-5 pb-12 w-full max-w-5xl mx-auto">
      {/* Top Header */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo/guia-atuacao" />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
              Editar Textos do Guia de Atuação
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              Personalize os objetivos, responsabilidades e orientações de cada indicador do Sumo Conselho.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <SecondaryButton
              iconLeft="restart_alt"
              onClick={() => setShowResetAllConfirm(true)}
              className="min-h-[44px] text-xs text-error border-error/30 hover:bg-error/10 w-full sm:w-auto justify-center"
            >
              Restaurar Padrão Geral
            </SecondaryButton>
          </div>
        </div>
      </div>

      {/* Selector de Indicador */}
      <Card className="p-4 sm:p-5 space-y-4 rounded-2xl bg-surface-container-lowest">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-outline-variant/40 pb-3">
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab('VA');
                setSelectedId('va1');
              }}
              className={cn(
                'min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all text-center flex items-center justify-center select-none active:scale-[0.98]',
                activeTab === 'VA'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
              )}
            >
              Visão da Área (VA1 – VA7)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('RT');
                setSelectedId('rt1');
              }}
              className={cn(
                'min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all text-center flex items-center justify-center select-none active:scale-[0.98]',
                activeTab === 'RT'
                  ? 'bg-management text-white shadow-xs'
                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
              )}
            >
              Relatório Trimestral (RT1 – RT9)
            </button>
          </div>

          <span className="text-xs font-semibold text-on-surface-variant">
            Selecionado: <b className="text-on-surface">{currentIndicator.code} - {currentIndicator.title}</b>
          </span>
        </div>

        {/* Chips de seleção rápida com touch targets confortáveis */}
        <div className="flex flex-wrap gap-2">
          {listToDisplay.map((item) => {
            const isSelected = item.id === selectedId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={cn(
                  'min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all border flex items-center gap-1.5 select-none active:scale-[0.98]',
                  isSelected
                    ? 'bg-primary/10 border-primary text-primary font-bold shadow-xs ring-2 ring-primary/30'
                    : 'bg-surface border-outline-variant/50 hover:bg-surface-container-low text-on-surface-variant'
                )}
              >
                <span className="font-bold">{item.code}</span>
                <span className="opacity-80 truncate max-w-[130px] sm:max-w-none">{item.title}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Formulário de Edição */}
      <Card className="p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-outline-variant/40 pb-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-primary/15 text-primary">
              {currentIndicator.code}
            </span>
            <h2 className="text-lg font-bold text-on-surface">Editando: {title}</h2>
          </div>
          <button
            type="button"
            onClick={handleResetCurrent}
            className="text-xs font-semibold text-error hover:underline flex items-center gap-1"
          >
            <MaterialSymbol name="undo" size={16} />
            <span>Restaurar {currentIndicator.code} ao padrão do PDF</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Título do Indicador
            </label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Principal Líder Local a Fortalecer
            </label>
            <Input value={localLeader} onChange={(e) => setLocalLeader(e.target.value)} />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
            Objetivo Geral
          </label>
          <TextArea
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            rows={2}
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
            Definição Eclesiástica
          </label>
          <TextArea
            value={definition}
            onChange={(e) => setDefinition(e.target.value)}
            rows={2}
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
            Objetivo da Atuação Estratégica (Sumo Conselho)
          </label>
          <Input
            value={leaderObjective}
            onChange={(e) => setLeaderObjective(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Principais Responsabilidades (1 por linha)
            </label>
            <TextArea
              value={responsibilities}
              onChange={(e) => setResponsibilities(e.target.value)}
              rows={4}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
              O que Observar na Unidade (1 por linha)
            </label>
            <TextArea
              value={whatToObserve}
              onChange={(e) => setWhatToObserve(e.target.value)}
              rows={4}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Perguntas para Acompanhamento (1 por linha)
            </label>
            <TextArea
              value={questions}
              onChange={(e) => setQuestions(e.target.value)}
              rows={4}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Ações Sugeridas (1 por linha)
            </label>
            <TextArea
              value={actions}
              onChange={(e) => setActions(e.target.value)}
              rows={4}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Comunicação Esperada
            </label>
            <Input
              value={expectedCommunication}
              onChange={(e) => setExpectedCommunication(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
              Resultado Esperado
            </label>
            <Input
              value={expectedResult}
              onChange={(e) => setExpectedResult(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
            Síntese da Atuação (Guia Rápido)
          </label>
          <Input value={synthesis} onChange={(e) => setSynthesis(e.target.value)} />
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-outline-variant/40">
          <SecondaryButton onClick={() => window.history.back()} className="w-full sm:w-auto justify-center min-h-[48px] text-xs sm:text-sm font-semibold">
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            iconLeft="save"
            onClick={handleSave}
            isLoading={isSaving}
            className="w-full sm:w-auto justify-center min-h-[48px] text-xs sm:text-sm font-bold shadow-sm"
          >
            Salvar Alterações
          </PrimaryButton>
        </div>
      </Card>

      {/* Modal de Confirmação para Reset Total */}
      <ConfirmDialog
        isOpen={showResetAllConfirm}
        title="Restaurar todo o Guia de Atuação?"
        description="Todas as edições manuais feitas em todos os indicadores serão descartadas e substituídas pelo texto padrão original do PDF do Guia da Estaca Contagem. Esta ação não pode ser desfeita."
        confirmText="Sim, Restaurar Guia Original"
        cancelText="Cancelar"
        isDestructive
        onConfirm={handleResetAll}
        onCancel={() => setShowResetAllConfirm(false)}
      />
      </div>
    </CouncilEditGuard>
  );
}
