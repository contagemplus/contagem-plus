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
    >
      {format === 'none' && (
        <div className="flex flex-col animate-in fade-in slide-in-from-bottom-2 duration-300">
          <p className="typography-body text-on-surface-variant mb-4 text-center">
            Escolha o formato do relatório
          </p>
          
          <div className="grid grid-cols-2 gap-4 mb-4">
            <button
              onClick={() => setFormat('pdf')}
              className="flex flex-col items-center justify-center p-4 bg-surface border border-surface-border rounded-2xl hover:bg-surface-container-low transition-colors text-center"
            >
              <MaterialSymbol name="picture_as_pdf" size={48} className="text-error mb-2" />
              <span className="font-semibold text-on-surface mb-1">PDF</span>
              <span className="text-xs text-on-surface-variant leading-tight">
                Relatório visual da reunião
              </span>
            </button>
            <button
              onClick={() => setFormat('excel')}
              className="flex flex-col items-center justify-center p-4 bg-surface border border-surface-border rounded-2xl hover:bg-surface-container-low transition-colors text-center"
            >
              <MaterialSymbol name="table_view" size={48} className="text-success mb-2" />
              <span className="font-semibold text-on-surface mb-1">Excel</span>
              <span className="text-xs text-on-surface-variant leading-tight">
                Dados completos para análise e acompanhamento
              </span>
            </button>
          </div>
          
          <div className="flex items-center gap-2 justify-center mt-2 px-4">
            <MaterialSymbol name="lock" size={16} className="text-on-surface-variant" />
            <span className="text-xs text-on-surface-variant text-center">
              Uso interno — informações confidenciais. Compartilhe somente com líderes autorizados.
            </span>
          </div>
        </div>
      )}

      {format === 'pdf' && (
        <div className="flex flex-col animate-in fade-in slide-in-from-right-4 duration-300">
          <div className="flex items-center gap-4 mb-6">
            <div className="p-3 bg-error/10 rounded-xl">
              <MaterialSymbol name="picture_as_pdf" size={32} className="text-error" />
            </div>
            <div>
              <h3 className="font-semibold text-on-surface">PDF</h3>
              <p className="text-sm text-on-surface-variant">Relatório visual da reunião</p>
            </div>
          </div>

          <div className="space-y-4 mb-8">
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
              <div className="pl-8 animate-in fade-in zoom-in-95 duration-200">
                <Checkbox
                  label="Incluir telefones"
                  description="Inclui telefone nas seções selecionadas."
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

          <div className="flex flex-col gap-3">
            <PrimaryButton 
              onClick={handleGeneratePdf} 
              disabled={isGenerating}
              className="w-full justify-center"
            >
              {isGenerating ? 'Gerando...' : 'Gerar PDF'}
            </PrimaryButton>
            <button
              onClick={() => setFormat('none')} 
              disabled={isGenerating}
              className="w-full py-2 text-sm font-medium text-primary hover:bg-primary/10 rounded-full transition-colors disabled:opacity-50"
            >
              Voltar aos formatos
            </button>
          </div>
        </div>
      )}

      {format === 'excel' && (
        <div className="flex flex-col animate-in fade-in slide-in-from-right-4 duration-300">
          <div className="flex items-center gap-4 mb-6">
            <div className="p-3 bg-success/10 rounded-xl">
              <MaterialSymbol name="table_view" size={32} className="text-success" />
            </div>
            <div>
              <h3 className="font-semibold text-on-surface">Excel</h3>
              <p className="text-sm text-on-surface-variant">Dados completos para análise e acompanhamento</p>
            </div>
          </div>

          <div className="space-y-4 mb-8">
            <Checkbox
              label="Incluir telefones"
              checked={excelPhone}
              onChange={(e) => setExcelPhone(e.target.checked)}
            />
            
            {hasNotes && (
              <Checkbox
                label="Incluir observação da reunião"
                checked={excelNotes}
                onChange={(e) => setExcelNotes(e.target.checked)}
              />
            )}
          </div>

          <div className="flex flex-col gap-3">
            <PrimaryButton 
              onClick={handleGenerateExcel} 
              disabled={isGenerating}
              className="w-full justify-center"
            >
              {isGenerating ? 'Gerando...' : 'Gerar Excel'}
            </PrimaryButton>
            <button
              onClick={() => setFormat('none')} 
              disabled={isGenerating}
              className="w-full py-2 text-sm font-medium text-primary hover:bg-primary/10 rounded-full transition-colors disabled:opacity-50"
            >
              Voltar aos formatos
            </button>
          </div>
        </div>
      )}
    </AppBottomSheet>
  );
}
