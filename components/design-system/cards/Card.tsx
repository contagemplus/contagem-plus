'use client';

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { SkeletonCard } from "../skeletons";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "outlined";
  isClickable?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
}

/**
 * ==================================================
 * CARD BASE
 * ==================================================
 * Responsabilidade: Container visual puro. Não conhece regras de negócio.
 * Prioriza radius-xl e shadow leve. Evita bordas agressivas.
 * Mobile-first: Feedback de toque e acessibilidade de teclado nativos sem wrappers redundantes.
 */
export function Card({
  className,
  variant = "default",
  isClickable,
  isLoading = false,
  isDisabled = false,
  children,
  onClick,
  onKeyDown,
  ...props
}: CardProps) {
  const prefersReducedMotion = useReducedMotion();

  if (isLoading) {
    return <SkeletonCard className={className} />;
  }

  const effectivelyClickable = (isClickable !== undefined ? isClickable : Boolean(onClick)) && !isDisabled;

  const baseStyles = "rounded-xl overflow-hidden transition-colors";

  const variantStyles = {
    default: "bg-surface border border-surface-container shadow-card",
    elevated: "bg-surface shadow-floating",
    outlined: "bg-transparent border border-outline-variant",
  };

  const interactiveStyles =
    effectivelyClickable
      ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 select-none"
      : "";

  const disabledStyles = isDisabled ? "opacity-60 cursor-not-allowed" : "";

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (effectivelyClickable && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onClick?.(e as unknown as React.MouseEvent<HTMLDivElement>);
    }
  };

  const combinedClassName = cn(
    baseStyles,
    variantStyles[variant],
    interactiveStyles,
    disabledStyles,
    className
  );

  if (effectivelyClickable) {
    return (
      <motion.div
        className={combinedClassName}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        role="button"
        aria-disabled={false}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
        {...(props as any)}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div
      className={combinedClassName}
      tabIndex={undefined}
      role={undefined}
      aria-disabled={isDisabled}
      onClick={onClick}
      onKeyDown={onKeyDown}
      {...props}
    >
      {children}
    </div>
  );
}
