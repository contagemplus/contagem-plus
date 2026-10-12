'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { IconButton } from '../buttons';
import { SkeletonList } from '../skeletons';
import { EmptyState } from '../EmptyState';
import { transitions } from '@/lib/design-system/motion';

interface AppBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyMessage?: string;
  className?: string;
}

/**
 * ==================================================
 * APP BOTTOM SHEET & ADAPTIVE DIALOG
 * ==================================================
 * Uso: Modais e menus no padrão app-first.
 * Mobile (<768px): Bottom Sheet ancorado na base com fechamento padronizado via botão [X] e backdrop.
 * Tablet/Desktop (>=768px): Modal centralizado com bordas arredondadas e sombra rica.
 * Padrão: Sem drag-to-dismiss (evita fechamentos acidentais e elimina perda de espaço no topo).
 */
export function AppBottomSheet({
  isOpen,
  onClose,
  title,
  children,
  actions,
  isLoading = false,
  isEmpty = false,
  emptyMessage = "Nenhum dado encontrado.",
  className
}: AppBottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);



  // ESC handler e controle de scroll do body
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop com blur */}
          <motion.div
            key="bottom-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Container flex que ancora na base no mobile e centraliza no desktop */}
          <div 
            key="bottom-sheet-container"
            className="fixed inset-0 z-[101] flex items-end md:items-center justify-center p-0 md:p-4 pointer-events-none"
          >
            <motion.div
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="sheet-title"
              initial={{ y: 24, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 24, opacity: 0, scale: 0.98 }}
              transition={transitions.bottomSheetEntry}
              className={cn(
                "pointer-events-auto w-full md:max-w-xl bg-surface shadow-modal flex flex-col max-h-[90vh]",
                "rounded-t-2xl md:rounded-2xl border-t md:border border-outline-variant/30",
                "pb-[max(env(safe-area-inset-bottom),0px)] md:pb-0",
                className
              )}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header Direto no Topo */}
              <div className="px-4 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between shrink-0 border-b border-outline-variant/30">
                <h2 id="sheet-title" className="text-base sm:text-lg font-bold text-on-surface">
                  {title}
                </h2>
                <IconButton 
                  icon="close" 
                  aria-label="Fechar janela" 
                  onClick={onClose} 
                  className="-mr-1"
                />
              </div>

              {/* Content Area - Scroll isolado e protegido contra gestos de arraste */}
              <div className="p-5 sm:p-6 overflow-y-auto overscroll-y-contain flex-1 touch-pan-y">
                {isLoading ? (
                  <div className="py-2 space-y-3">
                    <SkeletonList items={3} />
                  </div>
                ) : isEmpty ? (
                  <div className="py-4">
                    <EmptyState 
                      icon="inbox" 
                      title="Nenhum registro" 
                      description={emptyMessage} 
                    />
                  </div>
                ) : (
                  children
                )}
              </div>

              {/* Actions Area */}
              {actions && !isLoading && !isEmpty && (
                <div className="p-4 sm:p-5 border-t border-outline-variant/30 bg-surface shrink-0 flex items-center justify-end gap-3 rounded-b-2xl">
                  {actions}
                </div>
              )}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
