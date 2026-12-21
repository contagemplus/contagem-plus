'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';
import { MatrixLoader, ShimmerText } from '../skeletons';

export interface SecondaryButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean;
  iconLeft?: string;
  iconRight?: string;
}

/**
 * ==================================================
 * SECONDARY BUTTON
 * ==================================================
 * Uso: Ações alternativas ou de cancelamento.
 * Estilo: Superfície com baixo contraste, toque mobile 44px.
 */
export const SecondaryButton = React.forwardRef<HTMLButtonElement, SecondaryButtonProps>(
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
          "bg-surface-container text-on-surface hover:bg-surface-container-high active:bg-surface-container-highest select-none",
          isDisabled && "opacity-75 cursor-not-allowed hover:bg-surface-container active:bg-surface-container",
          className
        )}
        {...(props as any)}
      >
        {isLoading ? (
          <>
            <MatrixLoader size="sm" variant="pulse" className="text-on-surface-variant" />
            {typeof children === 'string' ? (
              <ShimmerText>{children}</ShimmerText>
            ) : (
              children
            )}
          </>
        ) : (
          <>
            {iconLeft && <MaterialSymbol name={iconLeft} size={20} className="shrink-0 text-on-surface-variant" />}
            {children}
            {iconRight && <MaterialSymbol name={iconRight} size={20} className="shrink-0 text-on-surface-variant" />}
          </>
        )}
      </motion.button>
    );
  }
);
SecondaryButton.displayName = 'SecondaryButton';
