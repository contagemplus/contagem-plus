'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { MaterialSymbol } from '../icons';
import { cn } from '@/lib/utils';
import Link from 'next/link';

export interface SubpageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  onBack?: () => void;
  action?: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
}

/**
 * ==================================================
 * SUBPAGE HEADER (Design System V2.0)
 * ==================================================
 * Cabeçalho secundário padronizado para subpáginas profundas
 * (Cadastro, Edição, Histórico, Detalhes).
 * 
 * - Garante área de toque mínima de 44x44px no botão de retorno.
 * - Suporta retorno seguro via histórico ou fallback de rota.
 * - Integração limpa de títulos, subtítulos, badges e ações de topo.
 */
export function SubpageHeader({
  title,
  subtitle,
  backHref = '/unidade/membros',
  backLabel = 'Voltar',
  onBack,
  action,
  badge,
  className,
}: SubpageHeaderProps) {
  const router = useRouter();

  const handleBack = (e: React.MouseEvent) => {
    if (onBack) {
      e.preventDefault();
      onBack();
      return;
    }

    // Se houver histórico anterior no mesmo app, volta
    if (typeof window !== 'undefined' && window.history.length > 1) {
      e.preventDefault();
      router.back();
    }
    // Caso contrário, deixa o link seguir para backHref normalmente
  };

  return (
    <div className={cn("flex flex-col gap-2 py-1 min-w-0 w-full", className)}>
      <div className="flex items-center justify-between gap-3 min-w-0">
        {/* Esquerda: Botão Voltar + Título & Badges */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <Link
            href={backHref}
            onClick={handleBack}
            className="inline-flex items-center justify-center w-11 h-11 -ml-1.5 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95"
            aria-label={backLabel}
          >
            <MaterialSymbol name="arrow_back" size={24} />
          </Link>

          <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-on-surface truncate">
                {title}
              </h1>
              {badge && <div className="shrink-0">{badge}</div>}
            </div>

            {subtitle && (
              <div className="text-xs sm:text-sm text-on-surface-variant mt-0.5 truncate font-medium">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {/* Direita: Slot de ação opcional (ex: botão Salvar compacto ou ícone) */}
        {action && (
          <div className="shrink-0 flex items-center gap-2">
            {action}
          </div>
        )}
      </div>
    </div>
  );
}
