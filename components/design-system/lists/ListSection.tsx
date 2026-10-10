import React from 'react';
import { cn } from '@/lib/utils';

interface ListSectionProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * ==================================================
 * LIST SECTION
 * ==================================================
 * Uso: Agrupar listas logicamente com cabeçalho limpo.
 */
export function ListSection({
  title,
  description,
  children,
  className
}: ListSectionProps) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="px-1">
        <h3 className="typography-label text-on-surface">{title}</h3>
        {description && (
          <p className="typography-caption text-on-surface-variant mt-1">
            {description}
          </p>
        )}
      </div>
      
      <div className="flex flex-col gap-2">
        {children}
      </div>
    </div>
  );
}
