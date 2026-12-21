import React, { useState } from 'react';
import { toast } from "@/components/design-system/Toast";
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';
import { MaterialSymbol } from '@/components/design-system/icons/MaterialSymbol';
import { Checkbox } from '@/components/design-system/forms/Checkbox';
import { PrimaryButton } from '@/components/design-system/buttons/PrimaryButton';
import { SecondaryButton } from '@/components/design-system/buttons/SecondaryButton';
import { StepTransition } from '@/components/design-system';
import { AttendanceReportData } from '@/lib/export/attendance-report-data';

interface ExportAttendanceSheetProps {
  isOpen: boolean;
  onClose: () => void;
  reportData: AttendanceReportData | null;
  unitName: string;
}

type ExportFormat = 'none' | 'pdf' | 'excel';

export function ExportAttendanceSheet({ isOpen, onClose, reportData, unitName }: ExportAttendanceSheetProps) {
  const [format, setFormat] = useState<ExportFormat>('none');
  const [isGenerating, setIsGenerating] = useState(false);

  // PDF Options (Telefones desmarcados por padrão)
  const [pdfNominal, setPdfNominal] = useState(false);
  const [pdfPhone, setPdfPhone] = useState(false);
  const [pdfNotes, setPdfNotes] = useState(false);
  const [pdfDetailedFollowUp, setPdfDetailedFollowUp] = useState(false);

  // Excel Options (Telefones desmarcados por padrão)
  const [excelPhone, setExcelPhone] = useState(false);
  const [excelNotes, setExcelNotes] = useState(false);

  const hasNotes = reportData?.notes && reportData.notes.trim().length > 0;

  const handleClose = () => {
    if (!isGenerating) {
      setFormat('none');
      setPdfNominal(false);
      setPdfPhone(false);
      setPdfNotes(false);
      setPdfDetailedFollowUp(false);
      setExcelPhone(false);
      setExcelNotes(false);
      onClose();
    }
  };

  const handleGeneratePdf = async () => {
    if (!reportData || isGenerating) return;
    setIsGenerating(true);
    try {
      const { generateAttendancePdf } = await import('@/lib/export/attendance-pdf');
      generateAttendancePdf(reportData, {
        includeNominalList: pdfNominal,
        includePhone: pdfPhone,
        includeNotes: pdfNotes,
        includeDetailedFollowUp: pdfDetailedFollowUp
      }, unitName);
      
      handleClose();
      toast.success('Relatório em PDF gerado com sucesso.');
    } catch (error) {
      console.error('Erro ao gerar PDF de frequência:', error);
      toast.error('Não foi possível gerar o arquivo PDF. Tente novamente.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateExcel = async () => {
    if (!reportData || isGenerating) return;
    setIsGenerating(true);
    try {
      const { generateAttendanceExcel } = await import('@/lib/export/attendance-excel');
      await generateAttendanceExcel(reportData, {
        includeNominalList: true,
        includePhone: excelPhone,
        includeNotes: excelNotes,
      }, unitName);
      
      handleClose();
      toast.success('Planilha Excel gerada com sucesso.');
    } catch (error) {
      console.error('Erro ao gerar planilha Excel de frequência:', error);
      toast.error('Não foi possível gerar a planilha Excel. Tente novamente.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={handleClose}
      title={
        format === 'none' 
          ? 'Exportar Frequência' 
          : format === 'pdf' 
            ? 'Relatório Visual em PDF' 
            : 'Planilha Analítica em Excel'
      }
      subtitle={
        format === 'none' 
          ? 'Selecione o formato ideal para apresentação ou conferência' 
          : format === 'pdf' 
            ? 'Diagramação A4 institucional pronta para liderança ou impressão' 
            : 'Arquivo .xlsx com 5 abas, filtros automáticos e fórmulas'
      }
    >
      <StepTransition
        stepKey={format}
        direction={format === 'none' ? 'backward' : 'forward'}
      >
      {/* 1. SELEÇÃO DE FORMATO */}
      {format === 'none' && (
        <div className="flex flex-col space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            {/* Card PDF */}
            <button
              type="button"
              onClick={() => setFormat('pdf')}
              className="group flex flex-col text-left p-4 bg-surface border border-outline-variant/30 rounded-2xl hover:border-primary/50 hover:bg-surface-container-lowest transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-center justify-between w-full mb-3 gap-2">
                <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="picture_as_pdf" size={28} />
                </div>
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-error-container text-on-error-container">
                  A4 diagramado
                </span>
              </div>
              <h3 className="font-semibold text-on-surface text-base mb-1 group-hover:text-primary transition-colors">
                Relatório em PDF
              </h3>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Documento visual com cartões de indicadores, gráfico de tendência e tabelas diagramadas para conselhos e liderança.
              </p>
            </button>

            {/* Card Excel */}
            <button
              type="button"
              onClick={() => setFormat('excel')}
              className="group flex flex-col text-left p-4 bg-surface border border-outline-variant/30 rounded-2xl hover:border-success/50 hover:bg-surface-container-lowest transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-success"
            >
              <div className="flex items-center justify-between w-full mb-3 gap-2">
                <div className="w-12 h-12 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="table_view" size={28} />
                </div>
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-success-container text-on-success-container">
                  5 abas · .xlsx
                </span>
              </div>
              <h3 className="font-semibold text-on-surface text-base mb-1 group-hover:text-success transition-colors">
                Planilha em Excel
              </h3>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Dados estruturados com painéis congelados, filtros dinâmicos e fórmulas automáticas para conferência detalhada.
              </p>
            </button>
          </div>
          
          {/* Card de Privacidade & Conformidade */}
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-primary-container/30 border border-primary/20 text-xs text-on-surface">
            <MaterialSymbol name="verified_user" size={20} className="text-primary shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong className="font-semibold text-primary-dark block mb-0.5">Uso interno e restrito da liderança</strong>
              Os relatórios contêm dados confidenciais da congregação. Compartilhe exclusivamente com líderes e secretários autorizados.
            </div>
          </div>
        </div>
      )}

      {/* 2. OPÇÕES DO PDF */}
      {format === 'pdf' && (
        <div className="flex flex-col space-y-4">
          {/* Header do Formato com Botão de Troca Rápida */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-error-container text-on-error-container rounded-full flex items-center justify-center shrink-0">
                <MaterialSymbol name="picture_as_pdf" size={22} />
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold text-on-surface text-sm sm:text-base leading-tight">Relatório Executivo A4</h3>
                <p className="text-xs text-on-surface-variant">Pronto para visualização, impressão ou envio</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFormat('none')}
              className="min-h-[44px] text-xs font-semibold text-primary hover:underline px-2.5 py-1 rounded-lg cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Trocar
            </button>
          </div>

          {/* O que já vem incluso */}
          <div className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/20 text-xs text-on-surface-variant space-y-1">
            <div className="font-semibold text-on-surface flex items-center gap-1.5 text-primary">
              <MaterialSymbol name="check_circle" size={16} />
              Conteúdo padrão incluso:
            </div>
            <p className="pl-5 leading-relaxed text-[11.5px]">
              Totais da reunião, taxa de presença, gráfico de tendência recente, distribuição por organização e fluxo de movimentação.
            </p>
          </div>

          {/* Opções Opcionais */}
          <div className="space-y-3 bg-surface-container-lowest/80 p-4 rounded-2xl border border-outline-variant/20">
            <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-1">
              Seções Complementares
            </h4>

            <Checkbox
              label="Incluir lista nominal detalhada"
              description="Adiciona páginas com membros presentes e ausentes em ordem alfabética."
              checked={pdfNominal}
              onChange={(e) => {
                const checked = e.target.checked;
                setPdfNominal(checked);
                if (!checked && !pdfDetailedFollowUp) setPdfPhone(false);
              }}
            />

            <Checkbox
              label="Incluir acompanhamento detalhado da unidade"
              description="Lista nominais com histórico de retornos e membros sem presença recente."
              checked={pdfDetailedFollowUp}
              onChange={(e) => {
                const checked = e.target.checked;
                setPdfDetailedFollowUp(checked);
                if (!checked && !pdfNominal) setPdfPhone(false);
              }}
            />

            {(pdfNominal || pdfDetailedFollowUp) && (
              <div className="pl-7 pt-1 border-t border-outline-variant/15 mt-2">
                <Checkbox
                  label="Incluir telefones de contato"
                  description="Desmarcado por padrão. Atenção: utilize somente para contato direto dos líderes."
                  checked={pdfPhone}
                  onChange={(e) => setPdfPhone(e.target.checked)}
                />
              </div>
            )}

            {hasNotes && (
              <Checkbox
                label="Incluir observações da reunião"
                description="Exibe as anotações do secretário registradas na ata dominical."
                checked={pdfNotes}
                onChange={(e) => setPdfNotes(e.target.checked)}
              />
            )}
          </div>

          {/* Ações */}
          <div className="flex flex-col gap-2.5 pt-1">
            <PrimaryButton 
              onClick={handleGeneratePdf} 
              isLoading={isGenerating}
              className="w-full justify-center rounded-xl py-3 font-semibold shadow-xs"
              iconLeft="download"
            >
              {isGenerating ? 'Diagramando e gerando PDF...' : 'Gerar Relatório em PDF'}
            </PrimaryButton>
            <SecondaryButton
              onClick={() => setFormat('none')} 
              disabled={isGenerating}
              className="w-full justify-center rounded-xl py-2.5"
              iconLeft="arrow_back"
            >
              Voltar aos formatos
            </SecondaryButton>
          </div>
        </div>
      )}

      {/* 3. OPÇÕES DO EXCEL */}
      {format === 'excel' && (
        <div className="flex flex-col space-y-4">
          {/* Header do Formato */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-success-container text-on-success-container rounded-full flex items-center justify-center shrink-0">
                <MaterialSymbol name="table_view" size={22} />
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold text-on-surface text-sm sm:text-base leading-tight">Planilha Analítica Excel</h3>
                <p className="text-xs text-on-surface-variant">Formato .xlsx com fórmulas e autofiltros</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFormat('none')}
              className="min-h-[44px] text-xs font-semibold text-primary hover:underline px-2.5 py-1 rounded-lg cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Trocar
            </button>
          </div>

          {/* Estrutura das Abas */}
          <div className="p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 text-xs text-on-surface-variant space-y-1.5">
            <div className="font-semibold text-on-surface flex items-center gap-1.5 text-success">
              <MaterialSymbol name="table_chart" size={16} />
              Estrutura de 5 abas incluída automaticamente:
            </div>
            <ul className="grid grid-cols-2 gap-1 pl-5 text-[11px] list-disc">
              <li>Resumo Executivo</li>
              <li>Membros Presentes</li>
              <li>Membros Ausentes</li>
              <li>Acompanhamento da Unidade</li>
              <li className="col-span-2">Amigos da Igreja & Visitantes</li>
            </ul>
          </div>

          {/* Opções do Excel */}
          <div className="space-y-3 bg-surface-container-lowest/80 p-4 rounded-2xl border border-outline-variant/20">
            <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-1">
              Configurações Adicionais
            </h4>

            <Checkbox
              label="Incluir telefones de contato"
              description="Desmarcado por padrão. Adiciona a coluna de telefone dos membros nas abas analíticas."
              checked={excelPhone}
              onChange={(e) => setExcelPhone(e.target.checked)}
            />
            
            {hasNotes && (
              <Checkbox
                label="Incluir observações na aba de Resumo"
                description="Insere o bloco com as anotações do secretário na primeira aba."
                checked={excelNotes}
                onChange={(e) => setExcelNotes(e.target.checked)}
              />
            )}
          </div>

          {/* Ações */}
          <div className="flex flex-col gap-2.5 pt-1">
            <PrimaryButton 
              onClick={handleGenerateExcel} 
              isLoading={isGenerating}
              className="w-full justify-center rounded-xl py-3 font-semibold shadow-xs"
              iconLeft="download"
            >
              {isGenerating ? 'Estruturando planilha Excel...' : 'Gerar Planilha em Excel'}
            </PrimaryButton>
            <SecondaryButton
              onClick={() => setFormat('none')} 
              disabled={isGenerating}
              className="w-full justify-center rounded-xl py-2.5"
              iconLeft="arrow_back"
            >
              Voltar aos formatos
            </SecondaryButton>
          </div>
        </div>
      )}
      </StepTransition>
    </AppBottomSheet>
  );
}

