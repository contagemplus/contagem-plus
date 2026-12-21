"use client";

import React, { useState, useEffect } from "react";
import { AppDialog, PrimaryButton, SecondaryButton, MaterialSymbol } from "@/components/design-system";

interface CriticalAreaDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title?: string;
  description?: string;
  checkboxLabel?: string;
}

export function CriticalAreaDialog({
  isOpen,
  onConfirm,
  onCancel,
  title = "Área Crítica do Aplicativo",
  description = "Esta é uma página crítica do aplicativo. Através dela podem ocorrer mudanças importantes no banco de dados e na estrutura das unidades da Estaca. Você deve ter certeza do que está fazendo antes de prosseguir.",
  checkboxLabel = "Estou ciente de que esta é uma área crítica e que as alterações afetam a estrutura do banco de dados.",
}: CriticalAreaDialogProps) {
  const [isConfirmed, setIsConfirmed] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsConfirmed(false);
    }
  }, [isOpen]);

  return (
    <AppDialog isOpen={isOpen} onClose={onCancel} className="max-w-md">
      <div className="flex flex-col items-center text-center space-y-4">
        {/* Ícone de alerta em destaque */}
        <div className="w-14 h-14 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0 shadow-sm border border-warning/30">
          <MaterialSymbol name="warning" size={30} filled />
        </div>

        {/* Título e Texto */}
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-on-surface tracking-tight" id="dialog-critical-title">
            {title}
          </h2>
          <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
            {description}
          </p>
        </div>

        {/* Caixa de Seleção Obrigatória */}
        <label 
          htmlFor="checkbox-critical-confirm" 
          className="flex items-start gap-3 p-3.5 rounded-xl border border-warning/30 bg-warning-container/20 hover:bg-warning-container/30 transition-colors cursor-pointer select-none text-left w-full"
        >
          <input
            type="checkbox"
            id="checkbox-critical-confirm"
            checked={isConfirmed}
            onChange={(e) => setIsConfirmed(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20 accent-primary cursor-pointer shrink-0"
          />
          <span className="text-xs sm:text-sm text-on-surface leading-snug font-medium">
            {checkboxLabel}
          </span>
        </label>

        {/* Ações */}
        <div className="flex items-center gap-3 w-full pt-2">
          <SecondaryButton 
            className="flex-1 justify-center py-2.5 text-sm font-semibold"
            onClick={onCancel}
            id="btn-critical-cancel"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            className="flex-1 justify-center py-2.5 text-sm font-bold shadow-sm"
            onClick={() => {
              if (isConfirmed) {
                onConfirm();
              }
            }}
            disabled={!isConfirmed}
            id="btn-critical-continue"
          >
            Continuar
          </PrimaryButton>
        </div>
      </div>
    </AppDialog>
  );
}
