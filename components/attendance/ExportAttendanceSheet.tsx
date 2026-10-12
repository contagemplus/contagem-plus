import React, { useState } from 'react';
import { toast } from "@/components/design-system/Toast";
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';
import { MaterialSymbol } from '@/components/design-system/icons/MaterialSymbol';
import { Checkbox } from '@/components/design-system/forms/Checkbox';
import { PrimaryButton } from '@/components/design-system/buttons/PrimaryButton';
import { SecondaryButton } from '@/components/design-system/buttons/SecondaryButton';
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

  // PDF Options
  const [pdfNominal, setPdfNominal] = useState(false);
  const [pdfPhone, setPdfPhone] = useState(false);
  const [pdfNotes, setPdfNotes] = useState(false);
  const [pdfDetailedFollowUp, setPdfDetailedFollowUp] = useState(false);

  // Excel Options
  const [excelPhone, setExcelPhone] = useState(false);
  const [excelNotes, setExcelNotes] = useState(false);

  const hasNotes = reportData?.notes && reportData.notes.trim().length > 0;

  const handleClose = () => {
    if (!isGenerating) {
      setFormat('none');
      // Reset options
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
    if (!reportData) return;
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
      toast.success('PDF gerado com sucesso!');
    } catch (error) {
      console.error('Error generating PDF', error);
      toast.error('Erro ao gerar PDF');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateExcel = async () => {
    if (!reportData) return;
    setIsGenerating(true);
    try {
      const { generateAttendanceExcel } = await import('@/lib/export/attendance-excel');
      await generateAttendanceExcel(reportData, {
        includeNominalList: true, // Always true for excel as per rules
        includePhone: excelPhone,
        includeNotes: excelNotes,
      }, unitName);
      
      handleClose();
      toast.success('Excel gerado com sucesso!');
    } catch (error) {
      console.error('Error generating Excel', error);
      toast.error('Erro ao gerar Excel');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={handleClose}
      title="Exportar frequência"
      subtitle={format === 'none' ? 'Escolha o formato para exportação do relatório' : format === 'pdf' ? 'Opções do relatório visual em PDF' : 'Opções da planilha de acompanhamento'}
    >
      {format === 'none' && (
        <div className="flex flex-col space-y-4">
          <div className="grid grid-cols-2 gap-3.5 pt-1">
            <button
              onClick={() => setFormat('pdf')}
              className="group flex flex-col items-center justify-center p-5 bg-surface border border-outline-variant/30 rounded-2xl hover:border-error/50 hover:bg-surface-container-lowest transition-all text-center active:scale-95 cursor-pointer shadow-xs"
            >
              <div className="w-14 h-14 rounded-2xl bg-error/10 text-error flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <MaterialSymbol name="picture_as_pdf" size={36} />
              </div>
              <span className="font-bold text-on-surface text-base mb-1">PDF</span>
              <span className="text-xs text-on-surface-variant leading-snug line-clamp-2">
                Relatório visual da reunião
              </span>
            </button>

            <button
              onClick={() => setFormat('excel')}
              className="group flex flex-col items-center justify-center p-5 bg-surface border border-outline-variant/30 rounded-2xl hover:border-success/50 hover:bg-surface-container-lowest transition-all text-center active:scale-95 cursor-pointer shadow-xs"
            >
              <div className="w-14 h-14 rounded-2xl bg-success/10 text-success flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <MaterialSymbol name="table_view" size={36} />
              </div>
              <span className="font-bold text-on-surface text-base mb-1">Excel</span>
              <span className="text-xs text-on-surface-variant leading-snug line-clamp-2">
                Dados completos e planilhas
              </span>
            </button>
          </div>
          
          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-container-low border border-outline-variant/20 text-xs text-on-surface-variant">
            <MaterialSymbol name="lock" size={18} className="text-primary shrink-0" />
            <span className="leading-relaxed">
              Uso interno confidencial. Compartilhe somente com líderes e secretários autorizados.
            </span>
          </div>
        </div>
      )}

      {format === 'pdf' && (
        <div className="flex flex-col space-y-5">
          <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
            <div className="w-11 h-11 bg-error/10 text-error rounded-xl flex items-center justify-center shrink-0">
              <MaterialSymbol name="picture_as_pdf" size={26} />
            </div>
            <div>
              <h3 className="font-bold text-on-surface text-sm sm:text-base">Relatório em PDF</h3>
              <p className="text-xs text-on-surface-variant">Documento pronto para impressão ou compartilhamento</p>
            </div>
          </div>

          <div className="space-y-3.5 bg-surface-container-lowest/70 p-4 rounded-2xl border border-outline-variant/20">
            <Checkbox
              label="Incluir lista nominal"
              checked={pdfNominal}
              onChange={(e) => {
                const checked = e.target.checked;
                setPdfNominal(checked);
                if (!checked && !pdfDetailedFollowUp) setPdfPhone(false);
              }}
            />

            <Checkbox
              label="Incluir acompanhamento detalhado"
              checked={pdfDetailedFollowUp}
              onChange={(e) => {
                const checked = e.target.checked;
                setPdfDetailedFollowUp(checked);
                if (!checked && !pdfNominal) setPdfPhone(false);
              }}
            />

            {(pdfNominal || pdfDetailedFollowUp) && (
              <div className="pl-7 pt-1">
                <Checkbox
                  label="Incluir telefones de contato"
                  description="Exibe telefone ao lado dos nomes nas seções ativas."
                  checked={pdfPhone}
                  onChange={(e) => setPdfPhone(e.target.checked)}
                />
              </div>
            )}

            {hasNotes && (
              <Checkbox
                label="Incluir observação da reunião"
                checked={pdfNotes}
                onChange={(e) => setPdfNotes(e.target.checked)}
              />
            )}
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            <PrimaryButton 
              onClick={handleGeneratePdf} 
              disabled={isGenerating}
              className="w-full justify-center rounded-xl py-3 font-semibold shadow-xs"
              iconLeft={isGenerating ? 'progress_activity' : 'download'}
            >
              {isGenerating ? 'Gerando PDF...' : 'Gerar PDF'}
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

      {format === 'excel' && (
        <div className="flex flex-col space-y-5">
          <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
            <div className="w-11 h-11 bg-success/10 text-success rounded-xl flex items-center justify-center shrink-0">
              <MaterialSymbol name="table_view" size={26} />
            </div>
            <div>
              <h3 className="font-bold text-on-surface text-sm sm:text-base">Planilha Excel (.xlsx)</h3>
              <p className="text-xs text-on-surface-variant">Dados estruturados para conferência e acompanhamento</p>
            </div>
          </div>

          <div className="space-y-3.5 bg-surface-container-lowest/70 p-4 rounded-2xl border border-outline-variant/20">
            <Checkbox
              label="Incluir telefones de contato"
              description="Adiciona a coluna de telefone dos membros."
              checked={excelPhone}
              onChange={(e) => setExcelPhone(e.target.checked)}
            />
            
            {hasNotes && (
              <Checkbox
                label="Incluir observações da reunião"
                checked={excelNotes}
                onChange={(e) => setExcelNotes(e.target.checked)}
              />
            )}
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            <PrimaryButton 
              onClick={handleGenerateExcel} 
              disabled={isGenerating}
              className="w-full justify-center rounded-xl py-3 font-semibold shadow-xs"
              iconLeft={isGenerating ? 'progress_activity' : 'download'}
            >
              {isGenerating ? 'Gerando Excel...' : 'Gerar Excel'}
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
    </AppBottomSheet>
  );
}
