'use client';

import React, { useEffect, useState } from 'react';
import {
  AppBottomSheet,
  Checkbox,
  MaterialSymbol,
  MatrixLoader,
  ShimmerText,
  StepTransition,
} from '@/components/design-system';
import { cn } from '@/lib/utils';

export interface ExportOrganizationOption {
  label: string;
  value: string;
}

export interface ExportUnitIndicatorsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  periodLabel: string;
  unitName: string;
  organizations: ExportOrganizationOption[];
  isExportingExecutivePdf: boolean;
  isExportingPdf: boolean;
  isExportingExcel: boolean;
  onExportExecutivePdf: () => Promise<void> | void;
  onExportUnitPdf: (includeContactInfo: boolean) => Promise<void> | void;
  onExportUnitExcel: (includeContactInfo: boolean) => Promise<void> | void;
  onExportOrgPdf: (
    org: ExportOrganizationOption,
    includeContactInfo: boolean
  ) => Promise<void> | void;
  onExportOrgExcel: (
    org: ExportOrganizationOption,
    includeContactInfo: boolean
  ) => Promise<void> | void;
}

type ExportStep = 'menu' | 'org-select' | 'org-format';

export function ExportUnitIndicatorsSheet({
  isOpen,
  onClose,
  periodLabel,
  unitName,
  organizations,
  isExportingExecutivePdf,
  isExportingPdf,
  isExportingExcel,
  onExportExecutivePdf,
  onExportUnitPdf,
  onExportUnitExcel,
  onExportOrgPdf,
  onExportOrgExcel,
}: ExportUnitIndicatorsSheetProps) {
  const [step, setStep] = useState<ExportStep>('menu');
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');
  const [selectedOrg, setSelectedOrg] = useState<ExportOrganizationOption | null>(null);
  const [includeContactInfo, setIncludeContactInfo] = useState(false);

  const isAnyExporting = isExportingExecutivePdf || isExportingPdf || isExportingExcel;

  useEffect(() => {
    if (!isOpen) {
      setStep('menu');
      setDirection('forward');
      setSelectedOrg(null);
    }
  }, [isOpen]);

  const handleClose = () => {
    if (!isAnyExporting) {
      onClose();
    }
  };

  const goToStep = (next: ExportStep, dir: 'forward' | 'backward') => {
    if (isAnyExporting) return;
    setDirection(dir);
    setStep(next);
  };

  const sheetTitle =
    step === 'org-select'
      ? 'Escolha a organização'
      : step === 'org-format'
        ? selectedOrg?.label || 'Exportar organização'
        : 'Exportar indicadores';

  const sheetSubtitle =
    step === 'menu'
      ? `${unitName} • ${periodLabel}`
      : step === 'org-select'
        ? 'Selecione a organização para gerar o relatório específico'
        : `${unitName} • ${periodLabel}`;

  return (
    <AppBottomSheet
      title={sheetTitle}
      subtitle={sheetSubtitle}
      isOpen={isOpen}
      onClose={handleClose}
      className="md:max-w-xl"
    >
      <div className="space-y-3">
        {step !== 'menu' && (
          <button
            type="button"
            disabled={isAnyExporting}
            onClick={() => goToStep(step === 'org-format' ? 'org-select' : 'menu', 'backward')}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full text-sm font-medium text-primary hover:bg-primary-container/50 transition-colors disabled:opacity-50"
          >
            <MaterialSymbol name="arrow_back" size={18} />
            <span>Voltar</span>
          </button>
        )}

        <StepTransition stepKey={step} direction={direction}>
          {step === 'menu' && (
            <div className="flex flex-col gap-3">
              {/* 1. Relatório Executivo PDF */}
              <button
                type="button"
                disabled={isAnyExporting}
                onClick={() => onExportExecutivePdf()}
                className={cn(
                  'w-full text-left flex items-start gap-3.5 p-4 min-h-[44px] rounded-xl border transition-colors',
                  isAnyExporting
                    ? 'opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container'
                    : 'bg-surface border-outline-variant/40 hover:bg-surface-container-low hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
                )}
              >
                <div className="shrink-0 w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
                  {isExportingExecutivePdf ? (
                    <MatrixLoader size="sm" variant="pulse" className="text-on-primary-container" />
                  ) : (
                    <MaterialSymbol name="summarize" className="text-xl" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-on-surface text-[15px]">
                      Relatório Executivo de Reunião
                    </span>
                    <span className="text-[10px] font-bold tracking-wider uppercase bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full">
                      PDF
                    </span>
                  </div>
                  <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                    {isExportingExecutivePdf ? (
                      <ShimmerText>Gerando relatório executivo...</ShimmerText>
                    ) : (
                      'Síntese de 3 páginas com evolução, locais, acompanhamento, famílias, chamados e deliberações.'
                    )}
                  </p>
                </div>
              </button>

              {/* 2. Relatório Analítico PDF */}
              <button
                type="button"
                disabled={isAnyExporting}
                onClick={() => onExportUnitPdf(includeContactInfo)}
                className={cn(
                  'w-full text-left flex items-start gap-3.5 p-4 min-h-[44px] rounded-xl border transition-colors',
                  isAnyExporting
                    ? 'opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container'
                    : 'bg-surface border-outline-variant/40 hover:bg-surface-container-low hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
                )}
              >
                <div className="shrink-0 w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
                  {isExportingPdf ? (
                    <MatrixLoader size="sm" variant="pulse" className="text-on-primary-container" />
                  ) : (
                    <MaterialSymbol name="description" className="text-xl" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-on-surface text-[15px]">
                      Relatório Analítico da Unidade
                    </span>
                    <span className="text-[10px] font-bold tracking-wider uppercase bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full">
                      PDF
                    </span>
                  </div>
                  <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                    {isExportingPdf ? (
                      <ShimmerText>Gerando relatório analítico...</ShimmerText>
                    ) : (
                      'Dossiê completo com evolução, organizações, retenção, sacerdócio, famílias, chamados e acompanhamento.'
                    )}
                  </p>
                </div>
              </button>

              {/* 3. Planilha Excel da Unidade */}
              <button
                type="button"
                disabled={isAnyExporting}
                onClick={() => onExportUnitExcel(includeContactInfo)}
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
                      Dados completos da unidade
                    </span>
                    <span className="text-[10px] font-bold tracking-wider uppercase bg-success-container text-on-success-container px-2 py-0.5 rounded-full">
                      Excel
                    </span>
                  </div>
                  <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                    {isExportingExcel ? (
                      <ShimmerText>Gerando planilha...</ShimmerText>
                    ) : (
                      'Planilha com abas de resumo, evolução, participantes, histórico, organizações, famílias e chamados.'
                    )}
                  </p>
                </div>
              </button>

              {/* 4. Relatório por Organização */}
              <button
                type="button"
                disabled={isAnyExporting}
                onClick={() => goToStep('org-select', 'forward')}
                className={cn(
                  'w-full text-left flex items-start gap-3.5 p-4 min-h-[44px] rounded-xl border transition-colors',
                  isAnyExporting
                    ? 'opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container'
                    : 'bg-surface border-outline-variant/40 hover:bg-surface-container-low hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
                )}
              >
                <div className="shrink-0 w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center">
                  <MaterialSymbol name="group" className="text-xl" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-on-surface text-[15px]">
                      Relatório por organização
                    </span>
                    <MaterialSymbol name="chevron_right" className="text-on-surface-variant" size={20} />
                  </div>
                  <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                    Gerar PDF ou Excel específico para uma organização.
                  </p>
                </div>
              </button>
            </div>
          )}

          {step === 'org-select' && (
            <div className="flex flex-col gap-2">
              {organizations.map((org) => (
                <button
                  key={org.value}
                  type="button"
                  disabled={isAnyExporting}
                  onClick={() => {
                    setSelectedOrg(org);
                    goToStep('org-format', 'forward');
                  }}
                  className="w-full text-left flex items-center justify-between p-4 min-h-[44px] rounded-xl border border-outline-variant/40 bg-surface hover:bg-surface-container-low hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="font-medium text-on-surface text-[15px]">{org.label}</span>
                  <MaterialSymbol name="chevron_right" className="text-on-surface-variant" size={20} />
                </button>
              ))}
            </div>
          )}

          {step === 'org-format' && selectedOrg && (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={isAnyExporting}
                onClick={() => onExportOrgPdf(selectedOrg, includeContactInfo)}
                className={cn(
                  'w-full text-left flex items-start gap-3.5 p-4 min-h-[44px] rounded-xl border transition-colors',
                  isAnyExporting
                    ? 'opacity-50 cursor-not-allowed bg-surface-container-low border-surface-container'
                    : 'bg-surface border-outline-variant/40 hover:bg-surface-container-low hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
                )}
              >
                <div className="shrink-0 w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
                  {isExportingPdf ? (
                    <MatrixLoader size="sm" variant="pulse" className="text-on-primary-container" />
                  ) : (
                    <MaterialSymbol name="description" className="text-xl" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-on-surface text-[15px]">
                      PDF da organização
                    </span>
                    <span className="text-[10px] font-bold tracking-wider uppercase bg-primary-container text-on-primary-container px-2 py-0.5 rounded-full">
                      PDF
                    </span>
                  </div>
                  <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                    {isExportingPdf ? (
                      <ShimmerText>Gerando relatório...</ShimmerText>
                    ) : (
                      'Resumo, gráfico de evolução, constância, última presença e acompanhamento.'
                    )}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={isAnyExporting}
                onClick={() => onExportOrgExcel(selectedOrg, includeContactInfo)}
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
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-on-surface text-[15px]">
                      Excel da organização
                    </span>
                    <span className="text-[10px] font-bold tracking-wider uppercase bg-success-container text-on-success-container px-2 py-0.5 rounded-full">
                      Excel
                    </span>
                  </div>
                  <p className="text-[13px] text-on-surface-variant leading-snug mt-1">
                    {isExportingExcel ? (
                      <ShimmerText>Gerando planilha...</ShimmerText>
                    ) : (
                      'Resumo com constância, lista de membros, histórico e acompanhamento.'
                    )}
                  </p>
                </div>
              </button>
            </div>
          )}
        </StepTransition>

        {/* Opção explícita de privacidade (LGPD) aplicável às exportações analíticas/planilhas */}
        {step !== 'org-select' && (
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-3.5 space-y-1.5">
            <Checkbox
              label="Incluir telefones de contato"
              checked={includeContactInfo}
              onChange={(e) => setIncludeContactInfo(e.target.checked)}
              disabled={isAnyExporting}
            />
            <p className="text-xs text-on-surface-variant pl-7 leading-snug">
              Aplica-se ao Relatório Analítico (PDF), Planilhas (Excel) e Relatórios por Organização.
            </p>
          </div>
        )}
      </div>
    </AppBottomSheet>
  );
}
