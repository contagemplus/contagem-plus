"use client";

import React from 'react';
import { Toaster as SonnerToaster, toast } from 'sonner';

/**
 * ==================================================
 * TOAST (MENSAGENS RÁPIDAS)
 * ==================================================
 * Utilizamos a biblioteca Sonner, configurada com nossos
 * Design Tokens para manter a consistência visual.
 * 
 * Uso:
 * import { toast } from '@/components/design-system/Toast';
 * toast.success('Salvo com sucesso.');
 */

export function Toaster() {
  return (
    <SonnerToaster 
      position="bottom-center"
      toastOptions={{
        className: 'bg-surface text-on-surface border-outline-variant/30 rounded-xl shadow-floating',
        classNames: {
          success: 'bg-success-container/50 text-success-deep border-success-container',
          error: 'bg-error-container/50 text-on-error-container border-error-container',
          warning: 'bg-warning-container/50 text-warning-deep border-warning-container',
          info: 'bg-info-container/50 text-info-deep border-info-container',
        },
      }}
    />
  );
}

export { toast };
