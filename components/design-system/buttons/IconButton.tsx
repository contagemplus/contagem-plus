'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';
import { MatrixLoader } from '../skeletons';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  'aria-label': string; // Obrigatório por regra de acessibilidade
  isLoading?: boolean;
  variant?: 'ghost' | 'surface' | 'primary';
}

/**
 * ==================================================
 * ICON BUTTON
 * ==================================================
 * Uso: Ações apenas com ícone (Voltar, Fechar).
 * Regra: aria-label é ESTRITAMENTE OBRIGATÓRIO para garantir acessibilidade.
 * Dimensões: Toque mobile 44x44px garantido.
 */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ className, icon, 'aria-label': ariaLabel, isLoading, disabled, variant = 'ghost', ...props }, ref) => {
    const prefersReducedMotion = useReducedMotion();
    const isDisabled = disabled || isLoading;
    
    const variantStyles = {
      ghost: "bg-transparent text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface active:bg-surface-container",
      surface: "bg-surface-container text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest",
      primary: "bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-hover",
    };

    return (
      <motion.button
        ref={ref}
        disabled={isDisabled}
        aria-label={ariaLabel}
        suppressHydrationWarning
        whileTap={isDisabled || prefersReducedMotion ? undefined : { scale: 0.92 }}
        className={cn(
          "inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full transition-[background-color,color,border-color,box-shadow,transform] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 shrink-0 select-none",
          variantStyles[variant],
          isDisabled && "opacity-60 cursor-not-allowed",
          className
        )}
        {...(props as any)}
      >
        {isLoading ? (
          <MatrixLoader size="sm" variant="pulse" />
        ) : (
          <MaterialSymbol name={icon} size={24} />
        )}
      </motion.button>
    );
  }
);
IconButton.displayName = 'IconButton';
