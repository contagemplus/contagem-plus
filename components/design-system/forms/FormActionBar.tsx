"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { useLayoutControls } from '@/components/layout/layout-context';

export interface FormActionBarProps {
  children: React.ReactNode;
  className?: string;
}

export function FormActionBar({ children, className }: FormActionBarProps) {
  const { keyboardOffset } = useLayoutControls();

  return (
    <div 
      className={cn(
        "fixed md:sticky left-0 right-0 md:left-auto md:right-auto",
        "bottom-[var(--mobile-bottom)] md:bottom-4 z-40 md:z-10",
        "bg-surface md:bg-background/80 md:backdrop-blur-md",
        "p-4 border-t md:border border-outline-variant/30",
        "shadow-[0_-4px_20px_rgba(0,0,0,0.05)] md:shadow-sm",
        "md:rounded-2xl mt-0 md:mt-4 flex flex-col-reverse sm:flex-row justify-end gap-3",
        "transition-transform duration-300 ease-in-out",
        className
      )}
      style={{
        '--mobile-bottom': 'calc(48px + max(env(safe-area-inset-bottom), 8px))',
        transform: keyboardOffset > 0 ? `translateY(${keyboardOffset}px)` : 'translateY(0)',
      } as React.CSSProperties}
    >
      {children}
    </div>
  );
}
