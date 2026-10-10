import React from 'react';
import { cn } from '@/lib/utils';
import { PressFeedback } from '../motion-components';

interface MemberListItemProps {
  name: string;
  subtitle?: React.ReactNode;
  chips?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

/**
 * ==================================================
 * MEMBER LIST ITEM
 * ==================================================
 * Uso: Exibição compacta e responsiva de uma pessoa.
 * Regras: Não utiliza avatar (Conforme especificação).
 * Composição: Nome -> Subtítulo (Opcional) -> Chips (Opcional) -> Ações (Opcional)
 */
export function MemberListItem({
  name,
  subtitle,
  chips,
  actions,
  onClick,
  className
}: MemberListItemProps) {
  
  const content = (
    <div 
      className={cn(
        "flex items-center gap-2 py-1 px-3 min-h-[48px] bg-surface rounded-xl transition-colors",
        onClick && "cursor-pointer hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        className
      )}
      onClick={onClick}
      tabIndex={onClick ? 0 : undefined}
      role={onClick ? 'button' : undefined}
    >
      <div className="flex-1 min-w-0 flex flex-col justify-center py-1">
        <h4 className="typography-label text-on-surface truncate">{name}</h4>
        
        {subtitle && (
          <div className="typography-caption text-on-surface-variant truncate mt-0.5">
            {subtitle}
          </div>
        )}
        
        {chips && (
          <div className="flex flex-wrap gap-2 mt-2">
            {chips}
          </div>
        )}
      </div>

      {actions && (
        <div className="shrink-0 flex items-center gap-1 pl-2">
          {actions}
        </div>
      )}
    </div>
  );

  if (onClick) {
    return (
      <PressFeedback className="block w-full">
        {content}
      </PressFeedback>
    );
  }

  return content;
}
