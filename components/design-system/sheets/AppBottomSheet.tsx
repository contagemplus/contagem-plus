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
 * APP BOTTOM SHEET
 * ==================================================
 * Uso: Modais e menus no padrão mobile-first.
 * Regras: Ocupa a largura total no mobile, comportamento adaptável no desktop.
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
      )}

      {isOpen && (
        <motion.div
          key="bottom-sheet-panel"
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheet-title"
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "100%", opacity: 0 }}
          transition={transitions.bottomSheetEntry}
          className={cn(
            "fixed bottom-0 left-0 right-0 z-[101]",
            "md:left-0 md:right-0 md:mx-auto md:w-full md:max-w-xl",
            "bg-surface shadow-modal rounded-t-2xl flex flex-col max-h-[90vh]",
            className
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Handle visual */}
          <div className="w-full flex justify-center py-3 shrink-0">
            <div className="w-12 h-1.5 rounded-full bg-outline-variant/50" />
          </div>

          {/* Header */}
          <div className="px-6 pb-4 flex items-center justify-between shrink-0 border-b border-outline-variant/30">
            <h2 id="sheet-title" className="typography-title text-on-surface">
              {title}
            </h2>
            <IconButton 
              icon="close" 
              aria-label="Fechar janela" 
              onClick={onClose} 
              className="-mr-2"
            />
          </div>

          {/* Content Area */}
          <div className="p-6 overflow-y-auto overscroll-contain flex-1">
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
            <div className="p-4 sm:p-6 border-t border-outline-variant/30 bg-surface shrink-0 flex items-center justify-end gap-3 rounded-b-2xl">
              {actions}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
