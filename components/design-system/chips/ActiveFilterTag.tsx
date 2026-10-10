import React from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '@/components/design-system';

interface ActiveFilterTagProps {
  label: string;
  onClick: () => void;
  className?: string;
}

export function ActiveFilterTag({ label, onClick, className }: ActiveFilterTagProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-1 h-7 rounded-md text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 select-none whitespace-nowrap",
        "bg-surface-container-high text-on-surface hover:bg-surface-container-highest",
        className
      )}
    >
      <span>{label}</span>
      <MaterialSymbol name="close" size={14} className="text-on-surface-variant shrink-0" />
    </button>
  );
}
