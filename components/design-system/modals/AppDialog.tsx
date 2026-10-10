"use client";

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { IconButton } from '../buttons';

interface AppDialogProps {
  isOpen: boolean;
  onClose?: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  hideOverlay?: boolean;
}

/**
 * ==================================================
 * APP DIALOG (MODAL)
 * ==================================================
 * Componente oficial de Dialog do Design System.
 * Usado primariamente para confirmar ações destrutivas (ex: ConfirmDialog)
 * ou fluxos que exigem interrupção total da atenção.
 * Para fluxos de criação/edição/filtros, prefira o AppBottomSheet.
 */
export function AppDialog({ isOpen, onClose, title, children, className, hideOverlay = false }: AppDialogProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          {/* Overlay */}
          {!hideOverlay && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
              onClick={onClose}
            />
          )}

          {/* Content */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className={cn(
              "relative bg-surface rounded-3xl shadow-modal w-full max-w-sm max-h-[90vh] overflow-hidden flex flex-col",
              className
            )}
          >
            {title && (
              <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between">
                <h2 className="typography-title text-on-surface">{title}</h2>
                {onClose && (
                  <IconButton icon="close" onClick={onClose} aria-label="Fechar" className="-mr-2" />
                )}
              </div>
            )}
            <div className="p-6 overflow-y-auto">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
