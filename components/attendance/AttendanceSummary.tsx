"use client";
import React from 'react';
import { cn } from '@/lib/utils';
import { PrimaryButton, MaterialSymbol, SubtleNumber } from '@/components/design-system';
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
        "attendance-summary-bar fixed left-0 right-0 bg-surface/95 backdrop-blur-md shadow-[0_-4px_24px_rgba(0,0,0,0.08)] px-4 py-3 border-t border-outline-variant/20 z-40 transition-[bottom] duration-200 ease-out md:!bottom-0",
        "pb-[max(env(safe-area-inset-bottom),12px)]"
      )}
      style={{
        bottom: showBottomNavInFocus
          ? `calc(54px + env(safe-area-inset-bottom) - ${keyboardOffset}px)`
          : `-${keyboardOffset}px`,
      }}
    >
      {/* Botão de alternar exibição da barra (exclusivo para mobile onde a navbar disputa espaço inferior) */}
      <button
        type="button"
        aria-expanded={showBottomNavInFocus}
        className="md:hidden absolute bottom-full left-1/2 -translate-x-1/2 flex items-center justify-center bg-surface border-t border-x border-outline-variant/20 w-12 h-6 rounded-t-full shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95 after:content-[''] after:absolute after:-inset-y-2.5 after:-inset-x-1 cursor-pointer"
        onClick={() => setShowBottomNavInFocus(!showBottomNavInFocus)}
        aria-label={showBottomNavInFocus ? "Ocultar barra inferior" : "Mostrar barra inferior"}
      >
        <MaterialSymbol name={showBottomNavInFocus ? "expand_more" : "expand_less"} size={20} className="text-on-surface-variant" />
      </button>

      <div className="flex items-center justify-between w-full max-w-5xl mx-auto gap-3">
        <div
          className="flex items-baseline gap-1.5 shrink-0 whitespace-nowrap"
          id="text-total-attendance"
        >
          <span className="text-3xl font-extrabold text-primary leading-none tabular-nums">
            <SubtleNumber value={total} />
          </span>
          <span className="text-sm sm:text-base font-semibold text-on-surface-variant tabular-nums">
            de {nominalMembersLength}
          </span>
        </div>
        
        <PrimaryButton
          id="btn-save-attendance"
          onClick={handleSave}
          className="h-11 px-7 sm:px-10 text-base font-bold shrink-0 rounded-xl shadow-xs active:scale-95 transition-transform"
        >
          Finalizar
        </PrimaryButton>
      </div>
    </div>
  );
}
