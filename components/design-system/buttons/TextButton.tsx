'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '@/components/design-system';

export interface TextButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean;
  iconLeft?: string;
  iconRight?: string;
}

/**
 * ==================================================
 * TEXT BUTTON
 * ==================================================
 * Uso: Ações secundárias menores (Ver detalhes, Limpar filtros).
 * Estilo: Sem fundo, cores do texto herdadas da variante primária, toque mobile 44px.
 */
export const TextButton = React.forwardRef<HTMLButtonElement, TextButtonProps>(
  ({ className, children, isLoading, disabled, iconLeft, iconRight, ...props }, ref) => {
    const prefersReducedMotion = useReducedMotion();
    const isDisabled = disabled || isLoading;

    return (
      <motion.button
        ref={ref}
        disabled={isDisabled}
        whileTap={isDisabled || prefersReducedMotion ? undefined : { scale: 0.96 }}
        className={cn(
          "inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl font-medium text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 select-none",
          "bg-transparent text-primary hover:bg-surface-container-low hover:text-primary-hover active:bg-surface-container",
          isDisabled && "opacity-60 cursor-not-allowed hover:bg-transparent hover:text-primary",
          className
        )}
        {...(props as any)}
      >
        {isLoading ? (
          <MaterialSymbol name="progress_activity" size={20} className="animate-spin shrink-0" />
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
TextButton.displayName = 'TextButton';
