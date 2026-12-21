'use client';

import React, { useId, useState } from 'react';
import { cn } from '@/lib/utils';

export interface SwitchProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  description?: string;
  onCheckedChange?: (checked: boolean) => void;
}

export const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(
  ({ className, label, description, disabled, id, onCheckedChange, onChange, checked, defaultChecked, ...props }, ref) => {
    const generatedId = useId();
    const switchId = id || generatedId;
    const [interacted, setInteracted] = useState(false);
    const [uncontrolledOn, setUncontrolledOn] = useState(Boolean(defaultChecked));
    const isOn = typeof checked === 'boolean' ? checked : uncontrolledOn;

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
            role="switch"
            className="peer sr-only" 
            disabled={disabled}
            id={switchId}
            ref={ref}
            checked={checked}
            defaultChecked={defaultChecked}
            onChange={(e) => {
              setInteracted(true);
              if (typeof checked !== 'boolean') {
                setUncontrolledOn(e.target.checked);
              }
              onChange?.(e);
              onCheckedChange?.(e.target.checked);
            }}
            {...props} 
          />
          <div
            data-on={isOn ? 'true' : 'false'}
            className={cn(
              "t-toggle relative w-11 h-6 bg-surface-container-highest rounded-full",
              interacted && "is-init",
              "peer-checked:bg-primary",
              "peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2",
              className
            )}
          >
            <span
              className={cn(
                "t-toggle-thumb absolute top-[2px] left-[2px] h-5 w-5 rounded-full bg-surface border shadow-sm transition-colors duration-150",
                isOn ? "border-white" : "border-outline"
              )}
              aria-hidden="true"
            />
          </div>
        </label>
      </div>
    );
  }
);
Switch.displayName = 'Switch';
