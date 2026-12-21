import React, { InputHTMLAttributes, forwardRef, useId } from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';

export interface DateInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  description?: string;
  error?: string;
}

export const DateInput = forwardRef<HTMLInputElement, DateInputProps>(
  ({ className, label, description, error, disabled, required, id, placeholder = "DD/MM/AAAA", 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const hasError = !!error;
    const messageId = description || error ? `${inputId}-message` : undefined;
    const describedBy = [ariaDescribedBy, messageId].filter(Boolean).join(' ') || undefined;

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
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant flex items-center justify-center">
            <MaterialSymbol name="calendar_today" size={20} />
          </div>
          <input
            type="text"
            ref={ref}
            id={inputId}
            disabled={disabled}
            required={required}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            placeholder={placeholder}
            className={cn(
              "w-full h-11 px-3 py-2 pl-10 rounded-xl border transition-all duration-200 outline-none",
              "bg-surface text-on-surface placeholder:text-on-surface-variant/60 text-base sm:text-sm",
              !hasError && !disabled && "border-outline-variant hover:border-outline focus:border-primary focus:ring-2 focus:ring-primary/20",
              hasError && !disabled && "border-error text-error focus:border-error focus:ring-2 focus:ring-error/20",
              disabled && "opacity-50 cursor-not-allowed border-outline-variant bg-surface-container-low text-on-surface-variant",
              className
            )}
            {...props}
          />
        </div>
        {(description || error) && (
          <p 
            id={messageId}
            role={hasError ? 'alert' : undefined}
            className={cn(
              "text-xs font-medium",
              hasError ? "text-error" : "text-on-surface-variant",
              disabled && "opacity-50"
            )}
          >
            {error || description}
          </p>
        )}
      </div>
    );
  }
);

DateInput.displayName = 'DateInput';
