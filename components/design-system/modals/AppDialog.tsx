"use client";

import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { IconButton } from '../buttons/IconButton';
import { motionVariants } from '@/lib/design-system/motion';

interface AppDialogProps {
  isOpen: boolean;
  onClose?: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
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
export function AppDialog({ isOpen, onClose, title, children, footer, className, hideOverlay = false }: AppDialogProps) {
  const [mounted, setMounted] = useState(false);
  const titleId = useId();
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, onClose]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          {/* Overlay */}
          {!hideOverlay && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.18, ease: 'easeOut' }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[3px]"
              aria-hidden="true"
              onClick={onClose}
            />
          )}

          {/* Content (06-modal: entrada 250ms, saída ágil 150ms) */}
          <motion.div
            role="dialog"
            data-app-dialog={isOpen ? "" : undefined}
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            variants={prefersReducedMotion ? undefined : motionVariants.modalEnter}
            initial={prefersReducedMotion ? { opacity: 1 } : "hidden"}
            animate={prefersReducedMotion ? { opacity: 1 } : "visible"}
            exit={prefersReducedMotion ? { opacity: 0, transition: { duration: 0 } } : "exit"}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "relative z-10 bg-surface rounded-3xl shadow-modal border border-outline-variant/50 w-full max-w-sm max-h-[90dvh] overflow-hidden flex flex-col",
              className
            )}
          >
            {title && (
              <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between">
                <h2 id={titleId} className="typography-title text-on-surface">{title}</h2>
                {onClose && (
                  <IconButton icon="close" onClick={onClose} aria-label="Fechar" className="-mr-2" />
                )}
              </div>
            )}
            <div className="p-6 flex-1 overflow-y-auto overscroll-y-contain">
              {children}
            </div>
            {footer && (
              <div className="px-6 py-4 border-t border-outline-variant/40 bg-surface shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
