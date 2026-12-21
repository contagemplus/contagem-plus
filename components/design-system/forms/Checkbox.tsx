import React, { useId } from 'react';
import { cn } from '@/lib/utils';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  description?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, description, disabled, id, ...props }, ref) => {
    const generatedId = useId();
    const checkboxId = id || generatedId;

    return (
      <label 
        htmlFor={checkboxId}
        className={cn(
          "flex items-start gap-3 w-full group",
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
        )}
      >
        <div className="flex items-center h-5 shrink-0 pt-0.5 relative">
          <input
            type="checkbox"
            id={checkboxId}
            disabled={disabled}
            className="peer sr-only"
            ref={ref}
            {...props}
          />
          <div
            data-checked={props.checked ? 'true' : undefined}
            className={cn(
              "t-check w-5 h-5 rounded border bg-surface flex items-center justify-center",
              "border-outline-variant group-hover:border-outline peer-focus-visible:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2",
              "peer-checked:bg-primary peer-checked:border-primary",
              disabled ? "bg-surface-container-low" : "",
              className
            )}
          >
            <svg
              viewBox="0 0 10.1668 10.1668"
              fill="none"
              className="w-3 h-3 text-on-primary pointer-events-none overflow-visible"
              aria-hidden="true"
            >
              <path
                d="M1 5.52L3.92 9.17L9.17 1"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
        {(label || description) && (
          <div className="flex flex-col">
            {label && (
              <span className="font-medium text-sm text-on-surface select-none">
                {label}
              </span>
            )}
            {description && (
              <p className="text-xs text-on-surface-variant mt-0.5">
                {description}
              </p>
            )}
          </div>
        )}
      </label>
    );
  }
);
Checkbox.displayName = 'Checkbox';
