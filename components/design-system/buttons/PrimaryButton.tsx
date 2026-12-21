'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';
import { MatrixLoader, ShimmerText } from '../skeletons';

export interface PrimaryButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean;
  iconLeft?: string;
  iconRight?: string;
}

/**
 * ==================================================
 * PRIMARY BUTTON
 * ==================================================
 * Uso: Ações principais da página (Salvar, Confirmar).
 * Propriedades: height 44px (mobile-first), radius-xl.
 */
export const PrimaryButton = React.forwardRef<HTMLButtonElement, PrimaryButtonProps>(
  ({ className, children, isLoading, disabled, iconLeft, iconRight, ...props }, ref) => {
    const prefersReducedMotion = useReducedMotion();
    const isDisabled = disabled || isLoading;

    return (
      <motion.button
        ref={ref}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        suppressHydrationWarning
        whileTap={isDisabled || prefersReducedMotion ? undefined : { scale: 0.98 }}
        className={cn(
          "inline-flex items-center justify-center gap-2 px-6 min-h-[44px] rounded-xl font-medium text-sm transition-[background-color,color,border-color,box-shadow,transform] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          "bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-hover select-none",
          isDisabled && "opacity-75 cursor-not-allowed hover:bg-primary active:bg-primary",
          className
        )}
        {...(props as any)}
      >
        {isLoading ? (
          <>
            <MatrixLoader size="sm" variant="pulse" className="text-on-primary" />
            {typeof children === 'string' ? (
              <ShimmerText tone="on-primary">{children}</ShimmerText>
            ) : (
              children
            )}
          </>
        ) : (
          <>
            {iconLeft && <MaterialSymbol name={iconLeft} size={20} className="shrink-0" />}
            {children}
            {iconRight && <MaterialSymbol name={iconRight} size={20} className="shrink-0" />}
          </>
        )}
      </motion.button>
    );
  }
);
PrimaryButton.displayName = 'PrimaryButton';
