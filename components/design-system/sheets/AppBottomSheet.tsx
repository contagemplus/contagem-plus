'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { IconButton } from '../buttons/IconButton';
import { SkeletonList, SkeletonReveal } from '../skeletons';
import { EmptyState } from '../EmptyState';
import { transitions } from '@/lib/design-system/motion';
import { useOverlayVisualViewport } from '@/lib/hooks/useMobileKeyboardScroll';

const activeSheets: string[] = [];
const CLOSED_SHEET_MARKER = '__closed__';
let previousBodyOverflow = '';
const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function hasActiveBottomSheet(): boolean {
  return activeSheets.length > 0;
}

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
  bodyClassName?: string;
}

/**
 * ==================================================
 * APP BOTTOM SHEET & ADAPTIVE DIALOG (Contagem+ MD3)
 * ==================================================
 * Regras Permanentes de Bottom Sheet do Contagem+:
 * - Sem barra superior de arraste.
 * - Sem fechamento por gesto (drag).
 * - Sem fechamento por clique no fundo (backdrop).
 * - Conteúdo com rolagem interna normal (touch-pan-y).
 * - Fechamento pela interface somente pelo botão X (e via botão Voltar físico/ESC).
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
  emptyMessage = 'Nenhum dado encontrado.',
  className,
  bodyClassName,
}: AppBottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const prefersReducedMotion = useReducedMotion();
  const { isKeyboardOpen, containerStyle, panelStyle } = useOverlayVisualViewport(isOpen, bodyRef);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!isOpen || !mounted || !sheetRef.current) return;
    const sheet = sheetRef.current;
    const previousFocus = document.activeElement;
    const sheetUrl = window.location.href;
    const isTop = () => activeSheets.at(-1) === titleId;
    const higherDialogOpen = () => document.querySelector('[data-app-dialog]') !== null;

    if (activeSheets.length === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeSheets.push(titleId);

    const previousSheet = window.history.state?.contagemSheet;
    if (previousSheet !== titleId) {
      const entry = { ...window.history.state, contagemSheet: titleId };
      if (
        previousSheet === CLOSED_SHEET_MARKER ||
        (previousSheet && !activeSheets.includes(previousSheet))
      ) {
        window.history.replaceState(entry, '', sheetUrl);
      } else {
        window.history.pushState(entry, '', sheetUrl);
      }
    }

    const focusSheet = () => {
      (sheet.querySelector<HTMLElement>('[data-sheet-close]') ?? sheet).focus();
    };
    focusSheet();

    function handlePopState(event: PopStateEvent) {
      if (isTop() && event.state?.contagemSheet !== titleId) onCloseRef.current();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (!isTop() || higherDialogOpen()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...sheet.querySelectorAll<HTMLElement>(focusableSelector)]
        .filter(element => element.getClientRects().length > 0 && !element.closest('[inert]'));
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) {
        event.preventDefault();
        sheet.focus();
      } else if (event.shiftKey && (document.activeElement === first || !sheet.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !sheet.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
    function handleFocusIn(event: FocusEvent) {
      if (event.target instanceof Element && event.target.closest('[data-floating-dropdown]') !== null) {
        return;
      }
      if (isTop() && !higherDialogOpen() && event.target instanceof Node && !sheet.contains(event.target)) focusSheet();
    }

    window.addEventListener('popstate', handlePopState);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      const wasTop = isTop();
      activeSheets.splice(activeSheets.indexOf(titleId), 1);
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn);
      if (activeSheets.length === 0) document.body.style.overflow = previousBodyOverflow;
      if (!wasTop) return;
      queueMicrotask(() => {
        if (activeSheets.includes(titleId)) return;
        if (window.location.href === sheetUrl && window.history.state?.contagemSheet === titleId) {
          window.history.replaceState(
            { ...window.history.state, contagemSheet: CLOSED_SHEET_MARKER },
            '',
            sheetUrl
          );
        }
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
      });
    };
  }, [isOpen, mounted, titleId]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop estático (não fecha ao clicar no fundo — regra permanente) */}
          <motion.div
            key="bottom-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2 }}
            className="fixed inset-0 z-[100] bg-slate-950/50"
            aria-hidden="true"
          />

          {/* Container flex que ancora na base no mobile e centraliza no desktop */}
          <div
            key="bottom-sheet-container"
            style={containerStyle}
            className="fixed inset-0 z-[101] flex items-end md:items-center justify-center p-0 md:p-4 pointer-events-none"
          >
            <motion.div
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={subtitle ? titleId + '-description' : undefined}
              tabIndex={-1}
              style={panelStyle}
              initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { y: '100%', opacity: 0.9 }}
              animate={{
                y: 0,
                opacity: 1,
                transition: prefersReducedMotion ? { duration: 0 } : transitions.bottomSheetEntry,
              }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0, transition: { duration: 0 } }
                  : { y: '100%', opacity: 0, transition: transitions.bottomSheetExit }
              }
              className={cn(
                'pointer-events-auto w-full md:max-w-xl bg-surface shadow-modal flex flex-col max-h-[90dvh]',
                'rounded-t-3xl md:rounded-2xl border-t md:border border-outline-variant/60',
                isKeyboardOpen ? 'pb-0' : 'pb-[max(env(safe-area-inset-bottom),16px)] md:pb-0',
                'overflow-hidden',
                className
              )}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header limpo (sem barra superior de arraste) com botão X >= 44px */}
              <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between shrink-0 border-b border-outline-variant/40 bg-surface">
                <div className="flex-1 min-w-0 pr-2">
                  <h2
                    id={titleId}
                    className="text-base sm:text-lg font-bold text-on-surface break-words leading-tight"
                  >
                    {title}
                  </h2>
                  {subtitle && (
                    <div id={titleId + '-description'} className="text-xs sm:text-[13px] text-on-surface-variant mt-0.5 break-words font-medium">
                      {subtitle}
                    </div>
                  )}
                </div>
                <IconButton
                  icon="close"
                  aria-label="Fechar janela"
                  data-sheet-close
                  onClick={() => onCloseRef.current()}
                  className="-mr-1 shrink-0"
                />
              </div>

              {/* Conteúdo com rolagem interna normal e revelação suave via SkeletonReveal */}
              <div ref={bodyRef} className={cn('p-4 sm:p-6 overflow-y-auto overscroll-y-contain flex-1 touch-pan-y', bodyClassName)}>
                <SkeletonReveal
                  isLoading={isLoading}
                  skeleton={
                    <div className="py-2 space-y-3">
                      <SkeletonList items={3} />
                    </div>
                  }
                >
                  {isEmpty ? (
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
                </SkeletonReveal>
              </div>

              {/* Ações inferiores */}
              {actions && !isLoading && !isEmpty && (
                <div className="p-4 sm:p-5 border-t border-outline-variant/40 bg-surface shrink-0 flex items-center justify-end gap-3 md:rounded-b-2xl">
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
