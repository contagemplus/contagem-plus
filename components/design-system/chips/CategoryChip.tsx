import React from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '@/components/design-system';

interface CategoryChipProps {
  label: string;
  icon?: string;
  className?: string;
}

/**
 * ==================================================
 * CATEGORY CHIP
 * ==================================================
 * Uso: Categorias gerais (Organizações, Grupos).
 * Sem semântica de alerta, usa cores neutras de superfície.
 */
export function CategoryChip({ label, icon, className }: CategoryChipProps) {
  return (
    <div className={cn(
      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-surface-container text-on-surface border border-outline-variant/50",
      className
    )}>
      {icon && <MaterialSymbol name={icon} size={14} className="text-on-surface-variant" />}
      <span>{label}</span>
    </div>
  );
}
