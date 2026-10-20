'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MaterialSymbol } from '../icons/MaterialSymbol';
import { cn } from '@/lib/utils';

export interface BackButtonProps {
  /**
   * Rota de destino para navegação direta.
   * Se omitido, utiliza `router.back()` como fallback inteligente.
   */
  href?: string;
  /**
   * Callback customizado ao clicar no botão.
   */
  onClick?: (e: React.MouseEvent) => void;
  /**
   * Texto exibido ao lado da seta.
   * Por padrão é estritamente "Voltar", conforme diretrizes de ergonomia mobile.
   */
  label?: string;
  /**
   * Classes adicionais de estilização.
   */
  className?: string;
}

/**
 * ==================================================
 * BACK BUTTON (Design System - Ergonomia Mobile-First)
 * ==================================================
 * Botão Voltar padronizado para dispositivos móveis e desktop:
 * - Área de toque mínima estritamente acessível de 44x44px (WCAG 2.5.5 / 2.5.8).
 * - Ícone `arrow_back` calibrado em 22px para leitura instantânea em telas pequenas.
 * - Tipografia otimizada em `text-sm sm:text-base` com peso `font-bold`.
 * - Feedback tátil de clique e hover sutil (`hover:bg-primary/10 active:scale-95`).
 */
export function BackButton({
  href,
  onClick,
  label = 'Voltar',
  className,
}: BackButtonProps) {
  let router: any = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    router = useRouter();
  } catch {
    router = null;
  }

  const handleClick = (e: React.MouseEvent) => {
    if (onClick) {
      onClick(e);
      return;
    }

    if (!href) {
      e.preventDefault();
      if (typeof window !== 'undefined' && window.history.length > 1 && router) {
        router.back();
      } else if (router) {
        router.push('/');
      } else if (typeof window !== 'undefined') {
        window.history.back();
      }
    }
  };

  const buttonClasses = cn(
    "inline-flex items-center gap-2 min-h-[44px] px-2.5 py-2 -ml-2 rounded-xl",
    "text-sm sm:text-base font-bold text-primary hover:text-primary-hover",
    "hover:bg-primary/10 active:bg-primary/15 transition-all active:scale-95",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
    "select-none cursor-pointer shrink-0 self-start group",
    className
  );

  const content = (
    <>
      <MaterialSymbol
        name="arrow_back"
        size={22}
        className="group-hover:-translate-x-0.5 transition-transform shrink-0"
      />
      <span className="leading-none">{label}</span>
    </>
  );

  if (href) {
    return (
      <Link href={href} onClick={handleClick} className={buttonClasses}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={handleClick} className={buttonClasses}>
      {content}
    </button>
  );
}
