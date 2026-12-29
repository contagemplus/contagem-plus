"use client";

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { IconButton } from '../buttons/IconButton';
import { motionVariants } from '@/lib/design-system/motion';
import { useOverlayVisualViewport } from '@/lib/hooks/useMobileKeyboardScroll';

const focusableSelector =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const prefersReducedMotion = useReducedMotion();
  const { isKeyboardOpen, containerStyle, panelStyle } = useOverlayVisualViewport(isOpen, bodyRef);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || !mounted) return;
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;

    const getFocusable = () => {
      if (!dialog) return [];
      return [...dialog.querySelectorAll<HTMLElement>(focusableSelector)].filter(
        (el) => el.getClientRects().length > 0 && !el.closest('[inert]')
      );
    };

    const focusInside = () => {
      if (!dialog) return;
      const focusable = getFocusable();
      (focusable[0] ?? dialog).focus();
    };

    const rafId = requestAnimationFrame(() => {
      focusInside();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (onCloseRef.current) {
          e.preventDefault();
          e.stopPropagation();
          onCloseRef.current();
        }
        return;
      }
      if (e.key !== 'Tab' || !dialog) return;
      const focusable = getFocusable();
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) {
        e.preventDefault();
        dialog.focus();
      } else if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-floating-dropdown]') !== null) {
        return;
      }
      if (dialog && e.target instanceof Node && !dialog.contains(e.target)) {
        focusInside();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn);
      document.body.style.overflow = originalOverflow;
      queueMicrotask(() => {
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true });
        }
      });
    };
  }, [isOpen, mounted]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          style={containerStyle}
          className={cn(
            'fixed inset-0 z-[200] flex items-center justify-center p-4',
            isKeyboardOpen ? 'pb-2' : 'pb-[max(env(safe-area-inset-bottom),16px)]'
          )}
        >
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
            ref={dialogRef}
            role="dialog"
            data-app-dialog={isOpen ? "" : undefined}
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            style={panelStyle}
            variants={prefersReducedMotion ? undefined : motionVariants.modalEnter}
            initial={prefersReducedMotion ? { opacity: 1 } : "hidden"}
            animate={prefersReducedMotion ? { opacity: 1 } : "visible"}
            exit={prefersReducedMotion ? { opacity: 0, transition: { duration: 0 } } : "exit"}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "relative z-10 bg-surface rounded-3xl shadow-modal border border-outline-variant/50 w-full max-w-sm max-h-[90dvh] overflow-hidden flex flex-col focus:outline-none",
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
            <div ref={bodyRef} className="p-6 flex-1 overflow-y-auto overscroll-y-contain">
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
