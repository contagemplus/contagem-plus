import React, { useId } from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '@/components/design-system';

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
          <div className={cn(
            "w-5 h-5 rounded border bg-surface flex items-center justify-center transition-all",
            "border-outline-variant group-hover:border-outline peer-focus:border-primary peer-focus:ring-2 peer-focus:ring-primary/20",
            "peer-checked:bg-primary peer-checked:border-primary [&_svg]:opacity-0 peer-checked:[&_svg]:opacity-100",
            disabled ? "bg-surface-container-low" : "",
            className
          )}>
            <MaterialSymbol 
               name="check" 
               size={16} 
               className="text-on-primary transition-opacity" 
               filled 
             />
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
