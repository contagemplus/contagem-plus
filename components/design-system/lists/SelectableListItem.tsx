import React from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';
import { PressFeedback } from '../motion-components';

interface SelectableListItemProps {
  title: string | React.ReactNode;
  subtitle?: string | React.ReactNode;
  isSelected?: boolean;
  isDisabled?: boolean;
  onChange?: (selected: boolean) => void;
  className?: string;
  id?: string;
  children?: React.ReactNode;
}

/**
 * ==================================================
 * SELECTABLE LIST ITEM
 * ==================================================
 * Uso: Seleção de pessoas ou itens em massa (Ex: Lista de Frequência).
 * Interação: A área inteira é clicável (mobile-first).
 */
export function SelectableListItem({
  title,
  subtitle,
  isSelected = false,
  isDisabled = false,
  onChange,
  className,
  id,
  children
}: SelectableListItemProps) {
  
  const handleClick = () => {
    if (!isDisabled && onChange) {
      onChange(!isSelected);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isDisabled || !onChange) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange(!isSelected);
    }
  };

  const content = (
    <div 
      id={id}
      className={cn(
        "flex items-center gap-2 py-1 px-3 min-h-[48px] rounded-xl transition-colors border",
        isSelected
          ? "border-primary-container bg-primary-container/20"
          : "border-transparent bg-surface",
        !isDisabled && [
          "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          isSelected ? "hover:bg-primary-container/35" : "hover:bg-surface-container-low"
        ],
        isDisabled && "opacity-60 cursor-not-allowed",
        className
      )}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      tabIndex={!isDisabled ? 0 : undefined}
      role="checkbox"
      aria-checked={isSelected}
      aria-disabled={isDisabled}
    >
      <div className="shrink-0 flex items-center justify-center">
        <MaterialSymbol 
          name={isSelected ? 'check_circle' : 'radio_button_unchecked'} 
          size={24} 
          className={cn(
            "transition-colors",
            isSelected ? "text-primary-hover" : "text-outline"
          )}
          filled={isSelected}
        />
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-center py-1">
        <span className={cn(
          "typography-label leading-snug break-words transition-colors",
          isSelected ? "text-primary-hover" : "text-on-surface"
        )}>
          {title}
        </span>
        
        {subtitle && (
          <div className="typography-caption text-on-surface-variant truncate mt-0.5">
            {subtitle}
          </div>
        )}
        {children}
      </div>
    </div>
  );

  if (!isDisabled) {
    return (
      <PressFeedback className="block w-full rounded-xl">
        {content}
      </PressFeedback>
    );
  }

  return content;
}
