import React from 'react';
import { cn } from '@/lib/utils';

interface SectionHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

/**
 * ==================================================
 * SECTION HEADER
 * ==================================================
 * Uso: Divisor de blocos de conteúdo dentro de uma página (ex: "Participação recente").
 * Regra: Evitar excesso de elementos. Hierarquia menor que PageHeader.
 */
export function SectionHeader({ title, description, action, className }: SectionHeaderProps) {
  return (
    <div className={cn("flex items-end justify-between gap-4 pb-3 mb-4 border-b border-outline-variant/30", className)}>
      <div className="flex-1 min-w-0">
        <h2 className="typography-title text-on-surface">{title}</h2>
        {description && (
          <p className="typography-body text-sm text-on-surface-variant mt-1">{description}</p>
        )}
      </div>
      {action && (
        <div className="shrink-0 mb-1">
          {action}
        </div>
      )}
    </div>
  );
}
