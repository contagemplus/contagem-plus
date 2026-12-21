'use client';

import React, { useState } from 'react';
import {
  AppBottomSheet,
  Checkbox,
  MaterialSymbol,
  MatrixLoader,
  ShimmerText,
} from '@/components/design-system';
import type { StakeReportMode } from '@/lib/export/reports/stake-report';
import { cn } from '@/lib/utils';

export interface StakePdfSectionOptions {
  includeRetention: boolean;
  includeOrgFamiliesCallings: boolean;
  includeQuality: boolean;
}

export interface ExportStakeIndicatorsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  stakeName: string;
  periodLabel: string;
  scopeLabel: string;
  unitsCount: number;
  isExportingAnalyticalPdf: boolean;
  isExportingCompactPdf: boolean;
  isExportingExcel: boolean;
  onExportPdf: (
    mode: StakeReportMode,
    sections: StakePdfSectionOptions
  ) => Promise<void> | void;
  onExportExcel: () => Promise<void> | void;
}

export function ExportStakeIndicatorsSheet({
  isOpen,
  onClose,
  stakeName,
  periodLabel,
  scopeLabel,
  unitsCount,
  isExportingAnalyticalPdf,
  isExportingCompactPdf,
  isExportingExcel,
  onExportPdf,
  onExportExcel,
}: ExportStakeIndicatorsSheetProps) {
  const [includeRetention, setIncludeRetention] = useState(true);
  const [includeOrgFamiliesCallings, setIncludeOrgFamiliesCallings] = useState(true);
  const [includeQuality, setIncludeQuality] = useState(true);

  const isAnyExporting =
    isExportingAnalyticalPdf || isExportingCompactPdf || isExportingExcel;

  const handleClose = () => {
    if (!isAnyExporting) {
      onClose();
    }
  };

  return (
    <AppBottomSheet
      title="Exportar indicadores da Estaca"
      subtitle={`${stakeName} • ${periodLabel}`}
      isOpen={isOpen}
      onClose={handleClose}
      className="md:max-w-xl"
    >
      <div className="space-y-4">
        {/* Contexto do recorte ativo */}
        <div className="rounded-xl bg-info-container text-on-info-container px-3.5 py-2.5 flex items-center gap-3 text-xs">
          <div className="w-9 h-9 rounded-full bg-surface/90 text-on-info-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="analytics" size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold truncate">{scopeLabel}</p>
            <p className="text-[11px] opacity-90">
              Visão analítica agregada com progresso por unidade ({unitsCount}{' '}
              {unitsCount === 1 ? 'unidade' : 'unidades'}) • Sem listas nominais extensas.
            </p>
          </div>
        </div>

        {/* Opções de exportação */}
        <div className="flex flex-col gap-3">
          {/* 1. PDF Analítico */}
          <button
            type="button"
            disabled={isAnyExporting}
            onClick={() =>
              onExportPdf('analytical', {
                includeRetention,
                includeOrgFamiliesCallings,
                includeQuality,
              })
            }
            className={cn(
              'w-full text-left flex items-start gap-3.5 p-4 min-h-[44px] rounded-xl border transition-colors',
              isAnyExporting
                ? 'opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container'
                : 'bg-surface border-outline-variant/40 hover:bg-surface-container-low hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
            )}
          >
            <div className="shrink-0 w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
              {isExportingAnalyticalPdf ? (
                <MatrixLoader size="sm" variant="pulse" className="text-on-primary-container" />
              ) : (
                <MaterialSymbol name="picture_as_pdf" className="text-xl" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-on-surface text-[15px]">
                  Relatório Analítico da Estaca
                </span>
                <span className="text-[10px] font-bold tracking-wider uppercase bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full">
                  PDF
                </span>
              </div>
              <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                {isExportingAnalyticalPdf ? (
                  <ShimmerText>Gerando relatório analítico da Estaca...</ShimmerText>
                ) : (
                  'Gráficos de evolução e acompanhamento pós-batismo, comparativo por unidade, batismos, retenção, organizações, famílias, chamados e cobertura.'
                )}
              </p>
            </div>
          </button>

          {/* 2. PDF Compacto */}
          <button
            type="button"
            disabled={isAnyExporting}
            onClick={() =>
              onExportPdf('compact', {
                includeRetention: true,
                includeOrgFamiliesCallings: true,
                includeQuality: false,
              })
            }
            className={cn(
              'w-full text-left flex items-start gap-3.5 p-4 min-h-[44px] rounded-xl border transition-colors',
              isAnyExporting
                ? 'opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container'
                : 'bg-surface border-outline-variant/40 hover:bg-surface-container-low hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
            )}
          >
            <div className="shrink-0 w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
              {isExportingCompactPdf ? (
                <MatrixLoader size="sm" variant="pulse" className="text-on-primary-container" />
              ) : (
                <MaterialSymbol name="summarize" className="text-xl" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-on-surface text-[15px]">
                  Resumo Executivo da Estaca
                </span>
                <span className="text-[10px] font-bold tracking-wider uppercase bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full">
                  PDF Compacto
                </span>
              </div>
              <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                {isExportingCompactPdf ? (
                  <ShimmerText>Gerando resumo executivo...</ShimmerText>
                ) : (
                  'Síntese em 2 páginas com KPIs consolidados, evolução semanal e painel rápido por unidade para reunião de liderança.'
                )}
              </p>
            </div>
          </button>

          {/* 3. Planilha Excel da Estaca */}
          <button
            type="button"
            disabled={isAnyExporting}
            onClick={() => onExportExcel()}
            className={cn(
              'w-full text-left flex items-start gap-3.5 p-4 min-h-[44px] rounded-xl border transition-colors',
              isAnyExporting
                ? 'opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container'
                : 'bg-surface border-outline-variant/40 hover:bg-surface-container-low hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
            )}
          >
            <div className="shrink-0 w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
              {isExportingExcel ? (
                <MatrixLoader size="sm" variant="pulse" className="text-on-success-container" />
              ) : (
                <MaterialSymbol name="table" className="text-xl" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-on-surface text-[15px]">
                  Painel Analítico da Estaca
                </span>
                <span className="text-[10px] font-bold tracking-wider uppercase bg-success-container text-on-success-container px-2 py-0.5 rounded-full">
                  Excel (.xlsx)
                </span>
              </div>
              <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                {isExportingExcel ? (
                  <ShimmerText>Gerando planilha da Estaca...</ShimmerText>
                ) : (
                  '9 abas analíticas com fórmulas dinâmicas por unidade, evolução dominical, retenção, batismos por mês, organizações, famílias e chamados.'
                )}
              </p>
            </div>
          </button>
        </div>

        {/* Blocos opcionais do PDF Analítico */}
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-3.5 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Seções incluídas no PDF Analítico
          </p>
          <Checkbox
            label="Batismos, retenção e Sacerdócio Aarônico"
            checked={includeRetention}
            onChange={(e) => setIncludeRetention(e.target.checked)}
            disabled={isAnyExporting}
          />
          <Checkbox
            label="Organizações, grupos familiares e chamados"
            checked={includeOrgFamiliesCallings}
            onChange={(e) => setIncludeOrgFamiliesCallings(e.target.checked)}
            disabled={isAnyExporting}
          />
          <Checkbox
            label="Qualidade e cobertura de lançamentos"
            checked={includeQuality}
            onChange={(e) => setIncludeQuality(e.target.checked)}
            disabled={isAnyExporting}
          />
        </div>
      </div>
    </AppBottomSheet>
  );
}
