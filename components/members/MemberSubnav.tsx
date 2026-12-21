'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useSafeAuth } from '@/components/auth-provider';
import { isMissionaryCoordinationOnlyUser } from '@/lib/services/account-permissions';

export type MemberSection = 'membros' | 'familias' | 'chamados' | 'missao';

interface MemberSubnavProps {
  activeSection: MemberSection;
  className?: string;
}

const SECTIONS: { id: MemberSection; label: string; href: string }[] = [
  { id: 'membros', label: 'Membros', href: '/unidade/membros' },
  { id: 'familias', label: 'Famílias', href: '/unidade/membros/familias' },
  { id: 'chamados', label: 'Chamados', href: '/unidade/membros/chamados' },
  { id: 'missao', label: 'Missão', href: '/unidade/membros/missao' },
];

// Guarda a última aba ativa entre trocas de rota (/membros <-> /familias <-> /chamados)
// para que a pílula deslize a partir da aba anterior mesmo após remontagem da página.
let lastActiveMemberSection: MemberSection | null = null;

const useSafeLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * ==================================================
 * MEMBER SUBNAV (Segmented Control Pill Bar - 16-tabs-sliding)
 * ==================================================
 * Navegação unificada entre os três submódulos irmãos:
 * Membros da Unidade, Famílias e Chamados.
 */
export function MemberSubnav({ activeSection, className }: MemberSubnavProps) {
  const { user } = useSafeAuth();
  const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user?.stakeId);
  const containerRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  useSafeLayoutEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const placePill = (targetId: MemberSection, animate: boolean) => {
      const targetEl = container.querySelector<HTMLElement>(`[data-section-id="${targetId}"]`);
      if (!targetEl || targetEl.offsetWidth <= 0) return false;

      const x = targetEl.offsetLeft;
      const y = targetEl.offsetTop;
      const w = targetEl.offsetWidth;
      const h = targetEl.offsetHeight;

      if (!animate) {
        const prevTransition = pill.style.transition;
        pill.style.transition = 'none';
        pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        pill.style.width = `${w}px`;
        pill.style.height = `${h}px`;
        pill.style.opacity = '1';
        void pill.offsetWidth;
        pill.style.transition = prevTransition;
      } else {
        pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        pill.style.width = `${w}px`;
        pill.style.height = `${h}px`;
        pill.style.opacity = '1';
      }
      return true;
    };

    const previousSection = lastActiveMemberSection;
    lastActiveMemberSection = activeSection;

    if (previousSection && previousSection !== activeSection) {
      // Inicia sem transição na aba anterior e desliza para a nova no próximo frame
      placePill(previousSection, false);
      const rafId = requestAnimationFrame(() => {
        placePill(activeSection, true);
      });
      return () => cancelAnimationFrame(rafId);
    }

    placePill(activeSection, false);
  }, [activeSection]);

  useEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    let lastWidth = container.clientWidth;
    const syncNoAnim = () => {
      const activeEl = container.querySelector<HTMLElement>(`[data-section-id="${activeSection}"]`);
      if (!activeEl || activeEl.offsetWidth <= 0) return;
      const prevTransition = pill.style.transition;
      pill.style.transition = 'none';
      pill.style.transform = `translate3d(${activeEl.offsetLeft}px, ${activeEl.offsetTop}px, 0)`;
      pill.style.width = `${activeEl.offsetWidth}px`;
      pill.style.height = `${activeEl.offsetHeight}px`;
      pill.style.opacity = '1';
      void pill.offsetWidth;
      pill.style.transition = prevTransition;
    };

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncNoAnim);
      return () => window.removeEventListener('resize', syncNoAnim);
    }

    const observer = new ResizeObserver(() => {
      if (container.clientWidth !== lastWidth) {
        lastWidth = container.clientWidth;
        syncNoAnim();
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [activeSection]);

  if (isMissionaryOnly) return null;

  return (
    <nav
      ref={containerRef}
      aria-label="Submódulos de Membros"
      className={cn(
        't-tabs relative inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-0.5 sm:gap-1 p-1 bg-surface-container-low rounded-full border border-outline-variant/40 self-start text-xs font-semibold',
        className
      )}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        className={cn(
          't-tabs-pill pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-surface shadow-xs border border-outline-variant/30',
          !hasMounted && 'opacity-0'
        )}
      />
      {SECTIONS.map((section) => {
        const isActive = activeSection === section.id;

        if (isActive) {
          return (
            <span
              key={section.id}
              data-section-id={section.id}
              data-tab-active="true"
              aria-current="page"
              className={cn(
                't-tab relative z-10 inline-flex items-center min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-full text-primary font-bold whitespace-nowrap',
                !hasMounted && 'bg-surface shadow-xs'
              )}
            >
              {section.label}
            </span>
          );
        }

        return (
          <Link
            key={section.id}
            href={section.href}
            prefetch={true}
            data-section-id={section.id}
            data-tab-active="false"
            className="t-tab relative z-10 inline-flex items-center min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-full text-on-surface-variant hover:text-on-surface whitespace-nowrap"
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
