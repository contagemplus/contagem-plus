'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { cn } from '@/lib/utils';
import { IconButton } from '../buttons';
import { SkeletonList } from '../skeletons';
import { EmptyState } from '../EmptyState';
import { transitions } from '@/lib/design-system/motion';

export interface AppBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  actions?: React.ReactNode;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyMessage?: string;
  className?: string;
}

/**
 * ==================================================
 * APP BOTTOM SHEET & ADAPTIVE DIALOG (Design System V2)
 * ==================================================
 * Uso: Modais e menus no padrão app-first nativo (Apple HIG & Material 3).
 * Mobile (<768px): Bottom Sheet ancorado na base com barra de arraste superior,
 *                  fechamento por drag exclusivo na barra, botão [X], backdrop e popstate.
 * Tablet/Desktop (>=768px): Modal centralizado com bordas arredondadas e sombra rica.
 * 
 * Regra Obrigatória de Gestos:
 * - O corpo do Bottom Sheet rola exclusivamente seu próprio conteúdo.
 * - Somente gestos iniciados na barra superior de arraste podem movimentar/fechar o Bottom Sheet.
 * - dragListener={false} no container garante que o scroll interno nunca dispare fechamentos acidentais.
 */
export function AppBottomSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  actions,
  isLoading = false,
  isEmpty = false,
  emptyMessage = "Nenhum dado encontrado.",
  className
}: AppBottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const dragControls = useDragControls();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Suporte a fechamento nativo via botão Voltar do dispositivo (popstate)
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    window.history.pushState({ sheet: true }, '', window.location.href);

    const handlePopState = () => {
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen]);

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

  const handleBackdropOrCloseClick = () => {
    if (typeof window !== 'undefined' && window.history.state?.sheet) {
      window.history.back();
    } else {
      onCloseRef.current();
    }
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop com blur escuro nativo */}
          <motion.div
            key="bottom-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm"
            onClick={handleBackdropOrCloseClick}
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
              drag="y"
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.35 }}
              onDragEnd={(_e, info) => {
                // Só fecha se o arraste descendente na barra de arraste for significativo
                if (info.offset.y > 90 || info.velocity.y > 300) {
                  handleBackdropOrCloseClick();
                }
              }}
              initial={{ y: "100%", opacity: 0.8 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={transitions.bottomSheetEntry}
              className={cn(
                "pointer-events-auto w-full md:max-w-xl bg-surface shadow-2xl flex flex-col max-h-[90vh]",
                "rounded-t-3xl md:rounded-2xl border-t md:border border-outline-variant/30",
                "pb-[max(env(safe-area-inset-bottom),16px)] md:pb-0 overflow-hidden",
                className
              )}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Barra superior de arraste exclusiva para gestos (Mobile) */}
              <div 
                className="w-full pt-3 pb-1 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing shrink-0 select-none md:hidden"
                onPointerDown={(e) => dragControls.start(e)}
                aria-hidden="true"
              >
                <div className="w-10 h-1.5 rounded-full bg-outline-variant/60 hover:bg-outline-variant transition-colors" />
              </div>

              {/* Header com título, subtítulo e botão fechar com touch target de 44px */}
              <div className="px-4 sm:px-6 py-3 flex items-center justify-between shrink-0 border-b border-outline-variant/20">
                <div className="flex-1 min-w-0 pr-2">
                  <h2 id="sheet-title" className="text-base sm:text-lg font-bold text-on-surface truncate leading-tight">
                    {title}
                  </h2>
                  {subtitle && (
                    <div className="text-xs sm:text-[13px] text-on-surface-variant mt-0.5 truncate font-medium">
                      {subtitle}
                    </div>
                  )}
                </div>
                <IconButton 
                  icon="close" 
                  aria-label="Fechar janela" 
                  onClick={handleBackdropOrCloseClick} 
                  className="-mr-1 shrink-0"
                />
              </div>

              {/* Content Area - Scroll 100% isolado e protegido contra gestos de arraste */}
              <div className="p-4 sm:p-6 overflow-y-auto overscroll-y-contain flex-1 touch-pan-y">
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
                <div className="p-4 sm:p-5 border-t border-outline-variant/20 bg-surface shrink-0 flex items-center justify-end gap-3 md:rounded-b-2xl">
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
