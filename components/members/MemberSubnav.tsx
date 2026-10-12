'use client';

import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export type MemberSection = 'membros' | 'familias' | 'chamados';

interface MemberSubnavProps {
  activeSection: MemberSection;
  className?: string;
}

const SECTIONS: { id: MemberSection; label: string; href: string }[] = [
  { id: 'membros', label: 'Membros', href: '/unidade/membros' },
  { id: 'familias', label: 'Famílias', href: '/unidade/membros/familias' },
  { id: 'chamados', label: 'Chamados', href: '/unidade/membros/chamados' },
];

/**
 * ==================================================
 * MEMBER SUBNAV (Segmented Control Pill Bar)
 * ==================================================
 * Navegação unificada entre os três submódulos irmãos:
 * Membros da Unidade, Famílias e Chamados.
 * 
 * Oferece alternância nativa com 1 toque e feedback visual coeso.
 */
export function MemberSubnav({ activeSection, className }: MemberSubnavProps) {
  return (
    <nav
      aria-label="Submódulos de Membros"
      className={cn(
        "flex items-center gap-1 p-1 bg-surface-container-low rounded-xl border border-outline-variant/30 self-start text-xs font-semibold",
        className
      )}
    >
      {SECTIONS.map((section) => {
        const isActive = activeSection === section.id;

        if (isActive) {
          return (
            <span
              key={section.id}
              aria-current="page"
              className="px-3 py-1.5 rounded-lg bg-surface text-primary shadow-xs font-bold transition-all"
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
            className="px-3 py-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container/60 transition-colors"
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
