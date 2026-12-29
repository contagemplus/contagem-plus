'use client';

import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { transitions } from '@/lib/design-system/motion';
import { cn } from '@/lib/utils';

export interface FloatingDropdownPortalProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  dropdownRef?: React.RefObject<HTMLDivElement | null>;
  onRequestClose?: () => void;
  maxHeight?: number;
  className?: string;
  role?: string;
  children: React.ReactNode;
}

interface FloatingPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

const useSafeLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function FloatingDropdownPortal({
  isOpen,
  anchorRef,
  dropdownRef,
  onRequestClose,
  maxHeight = 240,
  className,
  role = 'listbox',
  children,
}: FloatingDropdownPortalProps) {
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<FloatingPosition | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor || typeof window === 'undefined') return;

    const rect = anchor.getBoundingClientRect();
    const vv = window.visualViewport;
    const viewportTop = vv ? vv.offsetTop : 0;
    const viewportHeight = vv ? vv.height : window.innerHeight;
    const viewportBottom = viewportTop + viewportHeight;

    if (rect.bottom < viewportTop - 4 || rect.top > viewportBottom + 4) {
      onRequestClose?.();
      return;
    }

    const gap = 6;
    const margin = 12;
    const spaceBelow = viewportBottom - rect.bottom - gap - margin;
    const spaceAbove = rect.top - viewportTop - gap - margin;

    const openAbove = spaceBelow < 140 && spaceAbove > spaceBelow;

    if (openAbove) {
      setPos({
        left: rect.left,
        width: rect.width,
        bottom: Math.max(margin, window.innerHeight - rect.top + gap),
        maxHeight: Math.max(100, Math.min(maxHeight, spaceAbove)),
        placement: 'top',
      });
    } else {
      setPos({
        left: rect.left,
        width: rect.width,
        top: rect.bottom + gap,
        maxHeight: Math.max(100, Math.min(maxHeight, spaceBelow)),
        placement: 'bottom',
      });
    }
  }, [anchorRef, maxHeight, onRequestClose]);

  useSafeLayoutEffect(() => {
    if (!isOpen) {
      setPos(null);
      return;
    }
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleReposition = () => updatePosition();
    window.addEventListener('scroll', handleReposition, { capture: true, passive: true });
    window.addEventListener('resize', handleReposition);

    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleReposition);
    vv?.addEventListener('scroll', handleReposition);

    const anchor = anchorRef.current;
    let observer: ResizeObserver | null = null;
    if (anchor && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleReposition);
      observer.observe(anchor);
    }

    return () => {
      window.removeEventListener('scroll', handleReposition, { capture: true });
      window.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('scroll', handleReposition);
      observer?.disconnect();
    };
  }, [isOpen, anchorRef, updatePosition]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && pos && (
        <motion.div
          ref={dropdownRef}
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
          animate={{
            opacity: 1,
            scale: 1,
            transition: prefersReducedMotion ? { duration: 0 } : transitions.dropdownEntry,
          }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0 } }
              : { opacity: 0, scale: 0.99, transition: transitions.dropdownExit }
          }
          style={{
            position: 'fixed',
            left: pos.left,
            width: pos.width,
            top: pos.top,
            bottom: pos.bottom,
            maxHeight: pos.maxHeight,
            zIndex: 120,
            transformOrigin: pos.placement === 'top' ? 'bottom center' : 'top center',
          }}
          className="bg-surface border border-outline-variant rounded-xl shadow-floating overflow-hidden flex flex-col"
          data-floating-dropdown="true"
          role={role}
        >
          <div
            className={cn(
              'flex-1 min-h-0 overflow-y-auto overscroll-contain my-2 mr-1 [scrollbar-width:thin]',
              className
            )}
          >
            {children}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
