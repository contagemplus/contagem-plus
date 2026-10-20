import React from 'react';
import { MaterialSymbol } from './MaterialSymbol';
import { cn } from '@/lib/utils';

export type IconBadgeSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type IconBadgeVariant =
  | 'management'
  | 'primary'
  | 'care'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'amber'
  | 'purple'
  | 'neutral'
  | 'surface';

export interface IconBadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: string;
  size?: IconBadgeSize;
  variant?: IconBadgeVariant;
  children?: React.ReactNode;
}

const SIZE_MAP: Record<IconBadgeSize, { container: string; iconSize: number }> = {
  xs: { container: 'w-7 h-7', iconSize: 15 },
  sm: { container: 'w-8 h-8', iconSize: 18 },
  md: { container: 'w-10 h-10', iconSize: 22 },
  lg: { container: 'w-12 h-12', iconSize: 24 },
  xl: { container: 'w-14 h-14', iconSize: 28 },
};

const VARIANT_MAP: Record<IconBadgeVariant, string> = {
  management: 'bg-management/10 text-management',
  primary: 'bg-primary/10 text-primary',
  care: 'bg-care/10 text-care',
  success: 'bg-success-container/70 text-success-deep',
  warning: 'bg-warning-container/70 text-warning-deep',
  error: 'bg-error-container/70 text-error-deep',
  info: 'bg-info-container/70 text-info-deep',
  amber: 'bg-amber-100 text-amber-900',
  purple: 'bg-purple-100 text-purple-900',
  neutral: 'bg-surface-container-high text-on-surface-variant',
  surface: 'bg-surface-container-low text-on-surface-variant',
};

/**
 * IconBadge - Componente oficial do Design System para recipientes/fundos de ícones.
 * 
 * REGRA DO DESIGN SYSTEM:
 * Todo ícone que possua fundo/recipiente DEVE ser um círculo perfeito (`rounded-full`)
 * com o ícone rigorosamente centralizado (`flex items-center justify-center`).
 * Nunca utilizar cantos quadrados ou arredondados retangulares (rounded-xl, etc.).
 */
export function IconBadge({
  icon,
  size = 'md',
  variant = 'management',
  children,
  className,
  ...props
}: IconBadgeProps) {
  const { container, iconSize } = SIZE_MAP[size];

  return (
    <div
      className={cn(
        'rounded-full flex items-center justify-center shrink-0 select-none transition-colors',
        container,
        VARIANT_MAP[variant],
        className
      )}
      {...props}
    >
      {icon ? <MaterialSymbol name={icon} size={iconSize} /> : children}
    </div>
  );
}
