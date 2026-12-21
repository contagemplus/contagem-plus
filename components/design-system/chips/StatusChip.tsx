import React from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';

export type StatusChipVariant =
  | 'primary'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'neutral'
  | 'friend'
  | 'new-member'
  | 'visitor'
  | 'attention';

export interface StatusChipProps {
  label: string;
  icon?: string;
  variant?: StatusChipVariant;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * ==================================================
 * STATUS CHIP (MD3 SEMANTIC BADGE)
 * ==================================================
 * Componente único e oficial para tags e badges de estado no Contagem+.
 * Todas as variantes usam pares semânticos com contraste >= 4.5:1 (WCAG 2.2 AA).
 * Exemplos: Designado (success), Em aberto / Pendente / Precisam de ajustes (warning),
 * Realizada / Concluído / Efetividade (success), Não realizada / Erro (error),
 * Em andamento / Informação (info), Não informado / Neutro (neutral).
 */
export function StatusChip({
  label,
  icon,
  variant = 'neutral',
  size = 'md',
  className,
}: StatusChipProps) {
  const getVariantStyles = () => {
    switch (variant) {
      case 'primary':
        return 'bg-primary-container text-on-primary-container border border-primary/20';
      case 'info':
        return 'bg-info-container text-on-info-container border border-info-border/70';
      case 'success':
        return 'bg-success-container text-on-success-container border border-success-border/70';
      case 'warning':
        return 'bg-warning-container text-on-warning-container border border-warning-border/80';
      case 'error':
        return 'bg-error-container text-on-error-container border border-error-border/70';
      case 'friend':
        return 'bg-friend-container text-on-friend-container border border-friend/20';
      case 'new-member':
        return 'bg-new-member-container text-on-new-member-container border border-success-border/70';
      case 'visitor':
        return 'bg-visitor-container text-on-visitor-container border border-warning-border/80';
      case 'attention':
        return 'bg-attention-container text-on-attention-container border border-attention/25';
      case 'neutral':
      default:
        return 'bg-neutral-container text-on-neutral-container border border-neutral-border/80';
    }
  };

  const sizeStyles =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px] min-h-[22px] gap-1'
      : 'px-2.5 py-1 text-xs min-h-[26px] gap-1.5';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-semibold leading-none max-w-full shrink-0',
        sizeStyles,
        getVariantStyles(),
        className
      )}
    >
      {icon && (
        <MaterialSymbol
          name={icon}
          size={size === 'sm' ? 13 : 14}
          className="shrink-0"
        />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}
