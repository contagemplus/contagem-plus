'use client';

import React, { InputHTMLAttributes, forwardRef, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, helperText, error, disabled, required, iconLeft, iconRight, id, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const hasError = !!error;
    const messageId = helperText || error ? `${inputId}-message` : undefined;
    const describedBy = [ariaDescribedBy, messageId].filter(Boolean).join(' ') || undefined;
    const [isShaking, setIsShaking] = useState(false);
    const prevErrorRef = useRef<string | undefined>(error);

    useEffect(() => {
      const prevError = prevErrorRef.current;
      prevErrorRef.current = error;
      if (error && error !== prevError) {
        setIsShaking(true);
        const timer = window.setTimeout(() => setIsShaking(false), 320);
        return () => window.clearTimeout(timer);
      }
    }, [error]);

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label 
            htmlFor={inputId} 
            className={cn(
              "text-sm font-medium",
              hasError ? "text-error" : "text-on-surface",
              disabled && "opacity-50"
            )}
          >
            {label}
            {required && <span className="text-error ml-1">*</span>}
          </label>
        )}
        <div className="relative w-full">
          {iconLeft && (
            <div className="absolute left-3 inset-y-0 text-on-surface-variant flex items-center justify-center leading-none pointer-events-none">
              {typeof iconLeft === 'string' ? (
                <MaterialSymbol name={iconLeft} size={20} className="leading-none" />
              ) : (
                iconLeft
              )}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            disabled={disabled}
            required={required}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            className={cn(
              "t-input-control w-full h-11 px-3 py-2 rounded-xl border transition-[border-color,box-shadow,background-color] duration-150 outline-none",
              "bg-surface text-on-surface placeholder:text-on-surface-variant/60 text-base sm:text-sm",
              iconLeft && "pl-10",
              iconRight && "pr-10",
              !hasError && !disabled && "border-outline-variant hover:border-outline focus:border-primary focus:ring-2 focus:ring-primary/20",
              hasError && !disabled && "border-error text-error focus:border-error focus:ring-2 focus:ring-error/20",
              isShaking && "is-shaking",
              disabled && "opacity-50 cursor-not-allowed border-outline-variant bg-surface-container-low text-on-surface-variant",
              className
            )}
            {...props}
          />
          {iconRight && (
            <div className={cn(
              "absolute right-1.5 inset-y-0 flex items-center justify-center leading-none text-on-surface-variant z-10",
              typeof iconRight === 'string' ? "pointer-events-none" : "pointer-events-auto"
            )}>
              {typeof iconRight === 'string' ? (
                <MaterialSymbol name={iconRight} size={20} className="leading-none" />
              ) : (
                iconRight
              )}
            </div>
          )}
        </div>
        {(helperText || error) && (
          <p 
            id={messageId}
            role={hasError ? 'alert' : undefined}
            className={cn(
              "text-xs font-medium",
              hasError ? "text-error" : "text-on-surface-variant",
              disabled && "opacity-50"
            )}
          >
            {error || helperText}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
