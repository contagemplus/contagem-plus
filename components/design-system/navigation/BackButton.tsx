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
   * Rótulo acessível (`aria-label` e `title`) do botão de retorno.
   * Por padrão é "Voltar".
   */
  label?: string;
  /**
   * ID HTML opcional.
   */
  id?: string;
  /**
   * Classes adicionais de estilização.
   */
  className?: string;
}

/**
 * ==================================================
 * BACK BUTTON (Design System - Seta Única Circular)
 * ==================================================
 * Botão Voltar padronizado com seta única circular (idêntico ao padrão de SubpageHeader e IconButton):
 * - Área de toque mínima estritamente acessível de 44x44px (WCAG 2.5.5 / 2.5.8).
 * - Ícone `arrow_back` calibrado em 24px com `aria-label` e `title`.
 * - Feedback tátil de clique e hover sutil (`hover:bg-surface-container-low active:scale-95`).
 */
export function BackButton({
  href,
  onClick,
  label = 'Voltar',
  id,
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
    "inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] -ml-2 rounded-full",
    "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low active:bg-surface-container",
    "transition-all active:scale-95",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
    "select-none cursor-pointer shrink-0 self-start group",
    className
  );

  const content = (
    <MaterialSymbol
      name="arrow_back"
      size={24}
      className="group-hover:-translate-x-0.5 transition-transform shrink-0"
    />
  );

  if (href) {
    return (
      <Link
        id={id}
        href={href}
        onClick={handleClick}
        aria-label={label}
        title={label}
        className={buttonClasses}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      id={id}
      type="button"
      onClick={handleClick}
      aria-label={label}
      title={label}
      className={buttonClasses}
    >
      {content}
    </button>
  );
}
