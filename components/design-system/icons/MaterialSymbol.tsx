import React from 'react';
import { cn } from '@/lib/utils';

export interface MaterialSymbolProps {
  name?: string;
  icon?: string;
  size?: number;
  filled?: boolean;
  className?: string;
  ariaHidden?: boolean;
}

export function MaterialSymbol({
  name,
  icon,
  size = 24,
  filled = false,
  className,
  ariaHidden = true,
}: MaterialSymbolProps) {
  const iconName = name || icon || '';
  return (
    <span
      className={cn('material-symbols-outlined', className)}
      style={{
        fontSize: size,
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' ${size}`,
      }}
      aria-hidden={ariaHidden}
    >
      {iconName}
    </span>
  );
}
