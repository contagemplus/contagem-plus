import React from 'react';
import { cn } from '@/lib/utils';
import { PressFeedback } from '../motion-components';
import { MaterialSymbol } from '../icons';

interface MemberListItemProps {
  name: string;
  subtitle?: React.ReactNode;
  chips?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  className?: string;
  isGrouped?: boolean;
  showChevron?: boolean;
}

/**
 * ==================================================
 * MEMBER LIST ITEM
 * ==================================================
 * Uso: Exibição compacta, acessível e responsiva de uma pessoa.
 * Regras: Não utiliza avatar (Conforme especificação institucional).
 * Suporta apresentação avulsa (cartão) ou agrupada (Grouped Inset List).
 */
export function MemberListItem({
  name,
  subtitle,
  chips,
  actions,
  onClick,
  className,
  isGrouped = false,
  showChevron = false,
}: MemberListItemProps) {
  
  const content = (
    <div 
      className={cn(
        "flex items-center gap-3 py-2 px-3.5 sm:px-4 min-h-[54px] bg-surface transition-colors",
        !isGrouped && "rounded-xl shadow-xs border border-surface-container/50",
        onClick && "cursor-pointer hover:bg-surface-container-low/80 active:bg-surface-container/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        className
      )}
      onClick={onClick}
      tabIndex={onClick ? 0 : undefined}
      role={onClick ? 'button' : undefined}
    >
      <div className="flex-1 min-w-0 flex flex-col justify-center py-0.5">
        <h4 className="text-sm sm:text-base font-semibold text-on-surface truncate leading-tight">
          {name}
        </h4>
        
        {subtitle && (
          <div className="text-xs sm:text-[13px] text-on-surface-variant truncate mt-0.5 leading-snug">
            {subtitle}
          </div>
        )}
        
        {chips && (
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            {chips}
          </div>
        )}
      </div>

      {(actions || showChevron) && (
        <div className="shrink-0 flex items-center gap-1.5 pl-2">
          {actions}
          {showChevron && (
            <div className="text-outline/70 -mr-1 hidden sm:flex items-center" aria-hidden="true">
              <MaterialSymbol name="chevron_right" size={20} />
            </div>
          )}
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
