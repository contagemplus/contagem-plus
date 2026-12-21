import React, { TextareaHTMLAttributes, forwardRef, useId } from 'react';
import { cn } from '@/lib/utils';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
  autoGrow?: boolean;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(
  ({ className, label, helperText, error, disabled, required, id, autoGrow = false, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = useId();
    const textAreaId = id || generatedId;
    const hasError = !!error;
    const messageId = helperText || error ? `${textAreaId}-message` : undefined;
    const describedBy = [ariaDescribedBy, messageId].filter(Boolean).join(' ') || undefined;
    const replicatedValue = String(props.value ?? props.defaultValue ?? '');

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label 
            htmlFor={textAreaId} 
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
        <div
          className={cn("relative w-full", autoGrow && "auto-grow-textarea-wrap")}
          data-replicated-value={autoGrow ? replicatedValue : undefined}
        >
          <textarea
            ref={ref}
            id={textAreaId}
            disabled={disabled}
            required={required}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            className={cn(
              "w-full p-3 rounded-xl border transition-all duration-200 outline-none",
              autoGrow
                ? "auto-grow-textarea resize-none overflow-hidden hide-scrollbar h-auto min-h-[76px] leading-relaxed"
                : "resize-y min-h-[100px]",
              "bg-surface text-on-surface placeholder:text-on-surface-variant/60 text-base sm:text-sm",
              !hasError && !disabled && "border-outline-variant hover:border-outline focus:border-primary focus:ring-2 focus:ring-primary/20",
              hasError && !disabled && "border-error text-error focus:border-error focus:ring-2 focus:ring-error/20",
              disabled && "opacity-50 cursor-not-allowed border-outline-variant bg-surface-container-low text-on-surface-variant",
              className
            )}
            {...props}
          />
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

TextArea.displayName = 'TextArea';
