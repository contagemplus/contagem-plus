import React from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';
import { PressFeedback } from '../motion-components';

interface FilterChipProps {
  label: string;
  isSelected?: boolean;
  isDisabled?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * ==================================================
 * FILTER CHIP (MD3)
 * ==================================================
 * Uso: Filtros selecionáveis interativos.
 * Possui suporte nativo aos estados normal, selecionado (alto contraste + check) e desabilitado.
 */
export function FilterChip({
  label,
  isSelected = false,
  isDisabled = false,
  onClick,
  className,
}: FilterChipProps) {
  const baseStyles =
    'inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 select-none';

  const stateStyles = isSelected
    ? 'bg-primary-container text-on-primary-container border border-primary/35 font-bold'
    : 'bg-surface text-on-surface-variant border border-outline-variant hover:bg-surface-container-low hover:text-on-surface';

  const disabledStyles = isDisabled
    ? 'opacity-50 cursor-not-allowed hover:bg-surface pointer-events-none'
    : 'cursor-pointer';

  const content = (
    <button
      type="button"
      disabled={isDisabled}
      aria-pressed={isSelected}
      onClick={isDisabled ? undefined : onClick}
      className={cn(baseStyles, stateStyles, disabledStyles, className)}
    >
      {isSelected && (
        <MaterialSymbol
          name="check"
          size={16}
          className="text-on-primary-container shrink-0"
        />
      )}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );

  if (!isDisabled) {
    return <PressFeedback className="inline-flex shrink-0 rounded-full">{content}</PressFeedback>;
  }

  return content;
}
