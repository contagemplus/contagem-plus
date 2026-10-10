import React from 'react';
import { AppDialog } from '@/components/design-system/modals';
import { PrimaryButton, SecondaryButton } from '@/components/design-system/buttons';
import { MaterialSymbol } from '@/components/design-system';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  isDestructive = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  return (
    <AppDialog isOpen={isOpen} onClose={onCancel} hideOverlay={false}>
      <div className="flex flex-col items-center text-center">
        <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${isDestructive ? 'bg-error-container text-on-error-container' : 'bg-primary-container text-on-primary-container'}`}>
          <MaterialSymbol name={isDestructive ? 'warning' : 'help'} size={24} filled />
        </div>
        
        <h2 className="typography-title text-on-surface mb-2">{title}</h2>
        <p className="typography-body text-on-surface-variant mb-8">
          {description}
        </p>
        
        <div className="flex items-center gap-3 w-full">
          <SecondaryButton className="flex-1" onClick={onCancel}>
            {cancelText}
          </SecondaryButton>
          <PrimaryButton 
             className={`flex-1 ${isDestructive ? 'bg-error text-on-error hover:bg-error/90 hover:text-on-error' : ''}`}
             onClick={onConfirm}
          >
            {confirmText}
          </PrimaryButton>
        </div>
      </div>
    </AppDialog>
  );
}
