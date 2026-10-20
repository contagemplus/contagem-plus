import React, { useId } from 'react';
import { cn } from '@/lib/utils';

export interface SwitchProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  description?: string;
  onCheckedChange?: (checked: boolean) => void;
}

export const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(
  ({ className, label, description, disabled, id, onCheckedChange, onChange, ...props }, ref) => {
    const generatedId = useId();
    const switchId = id || generatedId;

    return (
      <div className="flex items-center justify-between w-full">
        {(label || description) && (
          <div className="flex flex-col pr-4 flex-1">
            {label && (
              <label 
                htmlFor={switchId} 
                className={cn(
                  "font-semibold text-sm text-on-surface cursor-pointer",
                  disabled && "opacity-50 cursor-not-allowed"
                )}
              >
                {label}
              </label>
            )}
            {description && (
              <p className={cn(
                "text-xs text-on-surface-variant mt-0.5",
                disabled && "opacity-50"
              )}>
                {description}
              </p>
            )}
          </div>
        )}
        
        <label 
          htmlFor={switchId}
          className={cn(
            "relative inline-flex items-center justify-center shrink-0 min-h-[44px] min-w-[44px] outline-none",
            disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
          )}
        >
          <input 
            type="checkbox" 
            className="peer sr-only" 
            disabled={disabled}
            id={switchId}
            ref={ref}
            onChange={(e) => {
              onChange?.(e);
              onCheckedChange?.(e.target.checked);
            }}
            {...props} 
          />
          <div className={cn(
            "relative w-11 h-6 bg-surface-container-highest rounded-full transition-colors",
            "peer-checked:bg-primary",
            "peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2",
            "after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5",
            "after:bg-surface after:border after:border-outline after:rounded-full",
            "after:transition-transform after:shadow-sm",
            "peer-checked:after:translate-x-[20px] peer-checked:after:border-white",
            className
          )}></div>
        </label>
      </div>
    );
  }
);
Switch.displayName = 'Switch';
