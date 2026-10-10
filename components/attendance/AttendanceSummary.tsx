"use client";
import React from 'react';
import { cn } from '@/lib/utils';
import { PrimaryButton, MaterialSymbol } from '@/components/design-system';
import { useLayoutControls } from '../layout/layout-context';

interface AttendanceSummaryProps {
  showBottomNavInFocus: boolean;
  setShowBottomNavInFocus: (val: boolean) => void;
  total: number;
  nominalMembersLength: number;
  handleSave: () => void;
}

export function AttendanceSummary({
  showBottomNavInFocus,
  setShowBottomNavInFocus,
  total,
  nominalMembersLength,
  handleSave,
}: AttendanceSummaryProps) {
  const { keyboardOffset } = useLayoutControls();
  
  return (
    <div
      className={cn(
        "attendance-summary-bar fixed left-0 right-0 bg-surface shadow-[0_-4px_24px_rgba(0,0,0,0.08)] px-4 py-3 pb-safe z-40 transition-all duration-300 ease-in-out md:!bottom-0"
      )}
      style={{
        bottom: showBottomNavInFocus
          ? `calc(54px + env(safe-area-inset-bottom) - ${keyboardOffset}px)`
          : `-${keyboardOffset}px`,
      }}
    >
      {/* Botão de alternar exibição da barra (exclusivo para mobile onde a navbar disputa espaço inferior) */}
      <button 
        className="md:hidden absolute bottom-full left-1/2 -translate-x-1/2 flex items-center justify-center bg-surface w-14 h-7 rounded-t-full shadow-[0_-8px_16px_-4px_rgba(0,0,0,0.05)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        onClick={() => setShowBottomNavInFocus(!showBottomNavInFocus)}
        aria-label={showBottomNavInFocus ? "Ocultar barra inferior" : "Mostrar barra inferior"}
      >
        <MaterialSymbol name={showBottomNavInFocus ? "expand_more" : "expand_less"} size={24} className="text-on-surface-variant mt-1" />
      </button>

      <div className="flex items-center justify-between w-full max-w-5xl mx-auto">
        <div 
          className="flex items-baseline gap-1.5 shrink-0 whitespace-nowrap"
          id="text-total-attendance"
        >
          <span className="text-3xl font-bold text-primary leading-none">
            {total}
          </span>
          <span className="text-base font-medium text-on-surface-variant">
            de {nominalMembersLength}
          </span>
        </div>
        
        <PrimaryButton
          id="btn-save-attendance"
          onClick={handleSave}
          className="h-11 px-11 text-base font-bold shrink-0"
        >
          Finalizar
        </PrimaryButton>
      </div>
    </div>
  );
}
