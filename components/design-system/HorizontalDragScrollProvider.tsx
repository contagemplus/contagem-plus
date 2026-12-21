'use client';

import { useEffect } from 'react';

const IGNORED_SELECTOR =
  'input, textarea, select, option, [contenteditable="true"], [data-no-drag-scroll="true"]';
const DRAG_THRESHOLD_PX = 5;
const VERTICAL_CANCEL_PX = 8;

function findHorizontalScroller(start: EventTarget | null): HTMLElement | null {
  if (!(start instanceof Element)) return null;
  if (start.closest(IGNORED_SELECTOR)) return null;

  let el: HTMLElement | null = start instanceof HTMLElement ? start : start.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 1
    ) {
      return el;
    }
    el = el.parentElement;
  }

  return null;
}

/**
 * Habilita arraste horizontal com o mouse (click-and-drag) em qualquer
 * contêiner rolável horizontalmente (menus, abas, filtros e bottom sheets em portals),
 * sem afetar o comportamento nativo de toque em dispositivos móveis.
 */
export function HorizontalDragScrollProvider() {
  useEffect(() => {
    let activeEl: HTMLElement | null = null;
    let activePointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let hasDragged = false;
    let suppressClickTimer: number | null = null;
    let suppressClickListener: ((ev: MouseEvent) => void) | null = null;

    const clearSuppressClick = () => {
      if (suppressClickTimer !== null) {
        window.clearTimeout(suppressClickTimer);
        suppressClickTimer = null;
      }
      if (suppressClickListener) {
        window.removeEventListener('click', suppressClickListener, { capture: true });
        suppressClickListener = null;
      }
    };

    const cleanupDrag = () => {
      if (activeEl) {
        delete activeEl.dataset.dragScrolling;
      }
      document.body.classList.remove('is-drag-scrolling');
      activeEl = null;
      activePointerId = null;
      hasDragged = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;

      const scroller = findHorizontalScroller(e.target);
      if (!scroller) return;

      cleanupDrag();
      activeEl = scroller;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startScrollLeft = scroller.scrollLeft;
      hasDragged = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!activeEl || e.pointerType !== 'mouse') return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;

      if ((e.buttons & 1) === 0) {
        cleanupDrag();
        return;
      }

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!hasDragged) {
        if (Math.abs(dy) > VERTICAL_CANCEL_PX && Math.abs(dy) > Math.abs(dx)) {
          cleanupDrag();
          return;
        }
        if (Math.abs(dx) < DRAG_THRESHOLD_PX) return;

        hasDragged = true;
        activeEl.dataset.dragScrolling = 'true';
        document.body.classList.add('is-drag-scrolling');
        window.getSelection()?.removeAllRanges();
      }

      e.preventDefault();
      activeEl.scrollLeft = startScrollLeft - dx;
    };

    const onPointerEnd = (e: PointerEvent) => {
      if (!activeEl || e.pointerType !== 'mouse') return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;

      const didDrag = hasDragged;
      cleanupDrag();

      if (didDrag) {
        clearSuppressClick();
        suppressClickListener = (ev: MouseEvent) => {
          ev.preventDefault();
          ev.stopPropagation();
          clearSuppressClick();
        };
        window.addEventListener('click', suppressClickListener, { capture: true, once: true });
        suppressClickTimer = window.setTimeout(clearSuppressClick, 100);
      }
    };

    const onDragStart = (e: DragEvent) => {
      if (activeEl) {
        e.preventDefault();
      }
    };

    const onBlur = () => {
      cleanupDrag();
    };

    window.addEventListener('pointerdown', onPointerDown, { capture: true });
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('dragstart', onDragStart, { capture: true });
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('dragstart', onDragStart, { capture: true });
      window.removeEventListener('blur', onBlur);
      cleanupDrag();
      clearSuppressClick();
    };
  }, []);

  return null;
}
