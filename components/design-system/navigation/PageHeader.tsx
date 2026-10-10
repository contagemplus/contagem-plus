import React from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  descriptionClassName?: string;
}

/**
 * ==================================================
 * PAGE HEADER
 * ==================================================
 * Uso: Topo principal das páginas (ex: "Membros").
 * Layout Mobile-First: Título grande acima, botões de ação empilhados ou ao lado.
 */
export function PageHeader({ title, description, action, className, descriptionClassName }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-col gap-1 py-0.5 md:py-1.5 md:flex-row md:items-start md:justify-between", className)}>
      <div className="flex-1 min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">{title}</h1>
        {description && (
          <p className={cn("text-xs sm:text-sm text-on-surface-variant mt-1 leading-snug", descriptionClassName)}>{description}</p>
        )}
      </div>
      {action && (
        <div className="shrink-0 flex items-center">
          {action}
        </div>
      )}
    </div>
  );
}
