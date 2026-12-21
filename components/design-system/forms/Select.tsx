import React, { SelectHTMLAttributes, forwardRef, useId } from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  error?: string;
  options?: SelectOption[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, helperText, error, disabled, required, options, children, id, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id || generatedId;
    const hasError = !!error;
    const messageId = helperText || error ? `${selectId}-message` : undefined;
    const describedBy = [ariaDescribedBy, messageId].filter(Boolean).join(' ') || undefined;
    
    const isAutoWidth = className?.includes('w-auto') || className?.includes('w-fit');

    return (
      <div className={cn("flex flex-col gap-1.5", isAutoWidth ? "w-fit shrink-0" : "w-full")}>
        {label && (
          <label 
            htmlFor={selectId} 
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
        <div className={cn("relative", isAutoWidth ? "w-fit shrink-0" : "w-full")}>
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            required={required}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            className={cn(
              "appearance-none w-full h-11 pl-3.5 pr-9 py-2 rounded-xl border transition-[border-color,box-shadow,background-color] duration-150 outline-none",
              "bg-surface text-on-surface text-base sm:text-sm",
              !hasError && !disabled && "border-outline-variant hover:border-outline focus:border-primary focus:ring-2 focus:ring-primary/20",
              hasError && !disabled && "border-error text-error focus:border-error focus:ring-2 focus:ring-error/20",
              disabled && "opacity-50 cursor-not-allowed border-outline-variant bg-surface-container-low text-on-surface-variant",
              className
            )}
            {...props}
          >
            {options ? (
              options.map((option, index) => (
                <option key={`${option.value}-${index}`} value={option.value} disabled={option.disabled}>
                  {option.label}
                </option>
              ))
            ) : (
              children
            )}
          </select>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-on-surface-variant flex items-center justify-center">
            <MaterialSymbol name="expand_more" size={20} />
          </div>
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

Select.displayName = 'Select';
