import React from 'react';
import { cn } from '@/lib/utils';

export interface SectionLabelProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

/**
 * ==================================================
 * SECTION LABEL (Mobile-First Form & Sheet Header)
 * ==================================================
 * Uso: Cabeçalho de seções dentro de formulários, listas e bottom sheets.
 * Padrão: Empilhamento vertical do título e subtítulo (gap-0.5) para eliminar
 * aperto horizontal e quebras de linha feias em telas mobile (<768px).
 */
export function SectionLabel({ title, subtitle, action, className }: SectionLabelProps) {
  return (
    <div className={cn("flex items-start justify-between gap-2", className)}>
      <div className="flex flex-col gap-0.5 min-w-0">
        <label className="text-sm font-semibold text-on-surface">
          {title}
        </label>
        {subtitle && (
          <p className="text-xs text-on-surface-variant font-medium">
            {subtitle}
          </p>
        )}
      </div>
      {action && (
        <div className="shrink-0 pt-0.5">
          {action}
        </div>
      )}
    </div>
  );
}
