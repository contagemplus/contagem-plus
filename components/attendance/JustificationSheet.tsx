import React, { useEffect } from 'react';
import { 
  AppBottomSheet, 
  AppDialog, 
  PrimaryButton, 
  SecondaryButton
} from '@/components/design-system';
import { Checkbox, TextArea } from '@/components/design-system/forms';
import { cancelNoMeetingConfirmation } from '@/lib/attendance-save-flow';

interface JustificationSheetProps {
  showNotesSheet: boolean;
  setShowNotesSheet: (val: boolean) => void;
  justifyingAbsence: boolean;
  setJustifyingAbsence: (val: boolean) => void;
  textoJustificativa: string;
  setTextoJustificativa: (val: string) => void;
  justificationError: boolean;
  setJustificationError: (val: boolean) => void;
  addingObservation: boolean;
  setAddingObservation: (val: boolean) => void;
  textoObservacao: string;
  setTextoObservacao: (val: string) => void;
  setIsDirty: (val: boolean) => void;
  showConfirmJustify: boolean;
  setShowConfirmJustify: (val: boolean) => void;
  date: string;
  formatBrDate: (dateStr: string) => string;
  attemptSaveWithDate: (date: string, bypass: boolean, bypassPrev: boolean) => void;
  handleSaveNotes: () => void; handleCancelNotes: () => void;
}

export function JustificationSheet({
  showNotesSheet,
  setShowNotesSheet,
  justifyingAbsence,
  setJustifyingAbsence,
  textoJustificativa,
  setTextoJustificativa,
  justificationError,
  setJustificationError,
  addingObservation,
  setAddingObservation,
  textoObservacao,
  setTextoObservacao,
  setIsDirty,
  showConfirmJustify,
  setShowConfirmJustify,
  date,
  formatBrDate,
  attemptSaveWithDate,
  handleSaveNotes, handleCancelNotes
}: JustificationSheetProps) {
  const handleContinueLaunch = () => {
    const cancelled = cancelNoMeetingConfirmation();
    setJustifyingAbsence(cancelled.justifyingAbsence);
    setTextoJustificativa(cancelled.textoJustificativa);
    setJustificationError(cancelled.justificationError);
    setShowConfirmJustify(cancelled.showConfirmJustify);
  };

  return (
    <>
      <AppBottomSheet
        isOpen={showNotesSheet}
        onClose={handleCancelNotes}
        title="Adicionar Notas"
        actions={
          <PrimaryButton className="w-full" onClick={handleSaveNotes}>
            Concluir
          </PrimaryButton>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          {/* Box Justificativa */}
          <div 
            className="p-4 bg-surface-container-lowest border border-outline-variant/50 rounded-2xl flex flex-col gap-4 cursor-pointer hover:bg-surface-container-low transition-colors"
            onClick={(e) => {
              e.preventDefault();
              const newValue = !justifyingAbsence;
              setJustifyingAbsence(newValue);
              if (!newValue) {
                setTextoJustificativa("");
                setJustificationError(false);
              }
              
            }}
          >
            <Checkbox
              checked={justifyingAbsence}
              onChange={() => {
                // Handled by parent onClick
              }}
              label="Justificar ausência de registro"
              description="Domingo sem reunião (ex: Conferência, Feriado). Isso fechará a frequência e neutralizará dados estatísticos."
            />
            
            {justifyingAbsence && (
              <div className="pl-[32px]" onClick={(e) => e.stopPropagation()}>
                <TextArea
                  placeholder="Justificativa (obrigatória para fechar a frequência)..."
                  value={textoJustificativa}
                  onChange={(e) => {
                    setTextoJustificativa(e.target.value);
                    setJustificationError(false);
                    
                  }}
                  error={justificationError ? "É necessário preencher uma justificativa ou desmarcar a seleção para prosseguir." : undefined}
                />
              </div>
            )}
          </div>

          {/* Box Observação */}
          <div 
            className="p-4 bg-surface-container-lowest border border-outline-variant/50 rounded-2xl flex flex-col gap-4 cursor-pointer hover:bg-surface-container-low transition-colors"
            onClick={(e) => {
              e.preventDefault();
              const newValue = !addingObservation;
              setAddingObservation(newValue);
              if (!newValue) setTextoObservacao("");
              
            }}
          >
            <Checkbox
              checked={addingObservation}
              onChange={() => {
                // Handled by parent onClick
              }}
              label="Adicionar observação da reunião"
              description="Notas gerais para este domingo."
            />
            
            {addingObservation && (
              <div className="pl-[32px]" onClick={(e) => e.stopPropagation()}>
                <TextArea
                  placeholder="Observações da reunião..."
                  value={textoObservacao}
                  onChange={(e) => {
                    setTextoObservacao(e.target.value);
                    
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </AppBottomSheet>

      <AppDialog
        isOpen={showConfirmJustify}
        onClose={handleContinueLaunch}
        title="Confirmar ausência de reunião"
      >
        <div className="space-y-6">
          <p className="typography-body text-on-surface-variant">
            Ao prosseguir, esta lista de frequência será encerrada e o domingo de{" "}
            <span className="font-semibold text-on-surface">{date ? formatBrDate(date) : ""}</span>{" "}
            será registrado como sem reunião. Os dados dessa reunião não serão considerados nas estatísticas de participação. Deseja prosseguir?
          </p>
          <div className="flex flex-col gap-3">
            <PrimaryButton
              className="w-full justify-center"
              onClick={() => {
                attemptSaveWithDate(date, false, false);
                setShowConfirmJustify(false);
              }}
            >
              Registrar como sem reunião
            </PrimaryButton>
            <SecondaryButton 
              className="w-full justify-center"
              onClick={handleContinueLaunch}
            >
              Continuar lançamento
            </SecondaryButton>
          </div>
        </div>
      </AppDialog>
    </>
  );
}
