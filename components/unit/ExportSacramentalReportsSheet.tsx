'use client';

import React, { useState } from 'react';
import {
  AppBottomSheet,
  Checkbox,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  toast,
} from '@/components/design-system';
import {
  HymnsAnalytics,
  ParticipationAnalytics,
} from '@/lib/analytics/sacramental-indicators';
import {
  buildSacramentalReportData,
  SacramentalReportScope,
} from '@/lib/export/sacramental-reports-data';
import { cn } from '@/lib/utils';

export interface ExportSacramentalReportsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  unitName: string;
  periodLabel: string;
  periodSlug: string;
  participationAnalytics: ParticipationAnalytics;
  hymnsAnalytics: HymnsAnalytics;
}

export function ExportSacramentalReportsSheet({
  isOpen,
  onClose,
  unitName,
  periodLabel,
  periodSlug,
  participationAnalytics,
  hymnsAnalytics,
}: ExportSacramentalReportsSheetProps) {
  const [scope, setScope] = useState<SacramentalReportScope>('participation');
  const [isGenerating, setIsGenerating] = useState(false);

  // Opções de Participação (marcadas por padrão para emissão em 1 toque)
  const [includeSpeeches, setIncludeSpeeches] = useState(true);
  const [includePrayers, setIncludePrayers] = useState(true);
  const [includeParticipantSummary, setIncludeParticipantSummary] = useState(true);

  // Opções de Hinos (marcadas por padrão)
  const [includeHymnRanking, setIncludeHymnRanking] = useState(true);
  const [includeHymnsByCategory, setIncludeHymnsByCategory] = useState(true);
  const [includeHymnHistory, setIncludeHymnHistory] = useState(true);

  const youthCount = participationAnalytics.participantsSummary.filter((p) => p.isYouth).length;
  const newConvertsCount = participationAnalytics.participantsSummary.filter(
    (p) => p.isNewConvert
  ).length;

  const hasParticipationData = participationAnalytics.totalParticipationsCount > 0;
  const hasHymnsData = hymnsAnalytics.totalExecutions > 0;

  const hasDataForScope =
    scope === 'participation'
      ? hasParticipationData
      : scope === 'hymns'
        ? hasHymnsData
        : hasParticipationData || hasHymnsData;

  const hasSelectedSections =
    scope === 'participation'
      ? includeSpeeches || includePrayers || includeParticipantSummary
      : scope === 'hymns'
        ? includeHymnRanking || includeHymnsByCategory || includeHymnHistory
        : includeSpeeches ||
          includePrayers ||
          includeParticipantSummary ||
          includeHymnRanking ||
          includeHymnsByCategory ||
          includeHymnHistory;

  const handleClose = () => {
    if (!isGenerating) {
      onClose();
    }
  };

  const handleGeneratePdf = async () => {
    if (isGenerating || !hasDataForScope || !hasSelectedSections) return;
    setIsGenerating(true);

    try {
      const reportData = buildSacramentalReportData({
        unitName,
        periodLabel,
        periodSlug,
        participationAnalytics,
        hymnsAnalytics,
        options: {
          scope,
          includeSpeeches,
          includePrayers,
          includeParticipantSummary,
          includeHymnRanking,
          includeHymnsByCategory,
          includeHymnHistory,
        },
      });

      const { downloadSacramentalIndicatorsPdf } = await import('@/lib/export/pdf');
      await downloadSacramentalIndicatorsPdf(reportData);

      onClose();
      toast.success('Relatório em PDF gerado com sucesso!');
    } catch (error) {
      console.error('Erro ao gerar PDF dos indicadores de atas:', error);
      toast.error('Não foi possível gerar o PDF. Tente novamente.');
    } finally {
      setIsGenerating(false);
    }
  };

  const scopeOptions: {
    id: SacramentalReportScope;
    title: string;
    description: string;
    metricsLabel: string;
    icon: string;
  }[] = [
    {
      id: 'participation',
      title: 'Participação nas Reuniões',
      description:
        'Discursos, testemunhos e orações do período, separando Jovens, Novos Conversos e demais membros.',
      metricsLabel: `${participationAnalytics.totalSpeechesCount} discursos • ${participationAnalytics.totalPrayersCount} orações (${youthCount} jovens, ${newConvertsCount} novos)`,
      icon: 'record_voice_over',
    },
    {
      id: 'hymns',
      title: 'Hinos nas Reuniões',
      description:
        'Ranking dos hinos mais cantados e relação separada por categoria (Sacramento, Abertura, Intermediário e Encerramento).',
      metricsLabel: `${hymnsAnalytics.totalExecutions} execuções • ${hymnsAnalytics.uniqueHymnsCount} títulos únicos`,
      icon: 'library_music',
    },
    {
      id: 'complete',
      title: 'Relatório Completo',
      description:
        'Reúne Participação nas Reuniões e Hinos nas Reuniões em seções distintas prontas para impressão.',
      metricsLabel: `${participationAnalytics.totalMeetings} ${participationAnalytics.totalMeetings === 1 ? 'reunião' : 'reuniões'} no período`,
      icon: 'description',
    },
  ];

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={handleClose}
      title="Imprimir Relação em PDF"
      subtitle="Relatório das reuniões sacramentais no período selecionado"
      bodyClassName="hide-scrollbar"
      className="md:max-w-xl"
      actions={
        <div className="flex w-full sm:w-auto items-center justify-end gap-2.5">
          <SecondaryButton
            onClick={handleClose}
            disabled={isGenerating}
            className="flex-1 sm:flex-none min-h-[44px]"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            onClick={handleGeneratePdf}
            disabled={isGenerating || !hasDataForScope || !hasSelectedSections}
            isLoading={isGenerating}
            iconLeft="picture_as_pdf"
            className="flex-1 sm:flex-none min-h-[44px]"
          >
            {isGenerating ? 'Gerando PDF...' : 'Gerar PDF'}
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Contexto do período ativo */}
        <div className="rounded-xl bg-info-container text-on-info-container px-3.5 py-2.5 flex items-center gap-2.5 text-xs">
          <div className="w-8 h-8 rounded-full bg-surface/85 flex items-center justify-center shrink-0">
            <MaterialSymbol name="calendar_month" size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold truncate">{periodLabel}</p>
            <p className="text-[11px] opacity-90">
              {participationAnalytics.totalMeetings}{' '}
              {participationAnalytics.totalMeetings === 1 ? 'reunião encontrada' : 'reuniões encontradas'} • {unitName}
            </p>
          </div>
        </div>

        {/* Seletor de tipo de relação */}
        <div className="space-y-2.5" role="radiogroup" aria-label="Tipo de relatório em PDF">
          <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Escolha o relatório para imprimir
          </p>

          <div className="space-y-2">
            {scopeOptions.map((option) => {
              const isSelected = scope === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setScope(option.id)}
                  className={cn(
                    'w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    isSelected
                      ? 'bg-primary/5 border-primary shadow-xs'
                      : 'bg-surface border-outline-variant/40 hover:border-primary/40 hover:bg-surface-container-low/60'
                  )}
                >
                  <div
                    className={cn(
                      'w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors',
                      isSelected
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container text-on-surface-variant'
                    )}
                  >
                    <MaterialSymbol name={option.icon} size={20} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-on-surface">
                        {option.title}
                      </span>
                      <span
                        className={cn(
                          'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
                          isSelected
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-outline-variant bg-surface'
                        )}
                      >
                        {isSelected && <MaterialSymbol name="check" size={14} />}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant leading-relaxed mt-0.5">
                      {option.description}
                    </p>
                    <p className="text-[11px] font-semibold text-primary mt-1.5">
                      {option.metricsLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Opções detalhadas conforme escolha */}
        <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-3.5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Seções incluídas no PDF
          </p>

          {(scope === 'participation' || scope === 'complete') && (
            <div className="space-y-2.5">
              {scope === 'complete' && (
                <p className="text-[11px] font-bold text-primary uppercase tracking-wider">
                  Participação nas Reuniões
                </p>
              )}
              <Checkbox
                label="Discursos e testemunhos (separando Jovens e Novos Conversos)"
                checked={includeSpeeches}
                onChange={(e) => setIncludeSpeeches(e.target.checked)}
              />
              <Checkbox
                label="Orações de abertura e encerramento (separando Jovens e Novos Conversos)"
                checked={includePrayers}
                onChange={(e) => setIncludePrayers(e.target.checked)}
              />
              <Checkbox
                label="Resumo consolidado por participante"
                checked={includeParticipantSummary}
                onChange={(e) => setIncludeParticipantSummary(e.target.checked)}
              />
            </div>
          )}

          {scope === 'complete' && (
            <div className="border-t border-outline-variant/30 pt-2.5" />
          )}

          {(scope === 'hymns' || scope === 'complete') && (
            <div className="space-y-2.5">
              {scope === 'complete' && (
                <p className="text-[11px] font-bold text-primary uppercase tracking-wider">
                  Hinos nas Reuniões
                </p>
              )}
              <Checkbox
                label="Ranking dos hinos mais cantados"
                checked={includeHymnRanking}
                onChange={(e) => setIncludeHymnRanking(e.target.checked)}
              />
              <Checkbox
                label="Hinos separados por categoria (Sacramento, Abertura, Intermediário e Encerramento)"
                checked={includeHymnsByCategory}
                onChange={(e) => setIncludeHymnsByCategory(e.target.checked)}
              />
              <Checkbox
                label="Programação musical por reunião"
                checked={includeHymnHistory}
                onChange={(e) => setIncludeHymnHistory(e.target.checked)}
              />
            </div>
          )}
        </div>

        {/* Avisos quando não há dados ou nenhuma seção marcada */}
        {!hasDataForScope && (
          <div className="rounded-xl bg-warning-container text-on-warning-container px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
            <div className="w-7 h-7 rounded-full bg-surface/80 flex items-center justify-center shrink-0">
              <MaterialSymbol name="warning" size={16} />
            </div>
            <p className="leading-relaxed pt-0.5">
              Não há registros de {scope === 'hymns' ? 'hinos' : scope === 'participation' ? 'participação' : 'participação ou hinos'} no período <strong>{periodLabel}</strong> para gerar o PDF.
            </p>
          </div>
        )}

        {hasDataForScope && !hasSelectedSections && (
          <div className="rounded-xl bg-warning-container text-on-warning-container px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
            <div className="w-7 h-7 rounded-full bg-surface/80 flex items-center justify-center shrink-0">
              <MaterialSymbol name="info" size={16} />
            </div>
            <p className="leading-relaxed pt-0.5">
              Selecione ao menos uma seção acima para gerar o PDF.
            </p>
          </div>
        )}
      </div>
    </AppBottomSheet>
  );
}
