'use client';

import React from 'react';
import { MaterialSymbol } from '@/components/design-system';
import type { MissionaryCoordinationWeekStatus } from '@/lib/types';

interface MissionaryStatusIndicatorProps {
  status: MissionaryCoordinationWeekStatus;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  title?: string;
  ariaLabel?: string;
}

export function MissionaryStatusIndicator({
  status,
  size = 'md',
  interactive = false,
  disabled = false,
  onClick,
  title,
  ariaLabel,
}: MissionaryStatusIndicatorProps) {
  const sizeClasses = {
    sm: 'w-6 h-6 text-xs',
    md: 'w-7 h-7 text-sm',
    lg: 'w-8 h-8 text-base',
  }[size];

  const iconSizes = {
    sm: 14,
    md: 16,
    lg: 18,
  }[size];

  let config = {
    bg: 'bg-surface-container-high text-on-surface-variant border border-outline-variant/50',
    icon: 'question_mark',
    defaultTitle: 'Não informado',
  };

  if (status === 'completed') {
    config = {
      bg: 'bg-emerald-600 text-white border border-emerald-700 shadow-xs',
      icon: 'check',
      defaultTitle: 'Realizada',
    };
  } else if (status === 'not_completed') {
    config = {
      bg: 'bg-rose-600 text-white border border-rose-700 shadow-xs',
      icon: 'close',
      defaultTitle: 'Não realizada',
    };
  } else if (status === 'not_applicable') {
    config = {
      bg: 'bg-surface-container text-on-surface-variant/50 border border-outline-variant/30',
      icon: 'remove',
      defaultTitle: 'Não aplicável (sem reunião programada)',
    };
  }

  const resolvedTitle = title || config.defaultTitle;
  const resolvedAriaLabel = ariaLabel || resolvedTitle;

  if (interactive && !disabled) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center justify-center rounded-full shrink-0 transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${sizeClasses} ${config.bg} cursor-pointer hover:opacity-90`}
        title={`${resolvedTitle} (clique para alternar)`}
        aria-label={resolvedAriaLabel}
      >
        <MaterialSymbol name={config.icon} size={iconSizes} />
      </button>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${sizeClasses} ${config.bg} ${
        disabled ? 'opacity-40 cursor-not-allowed' : ''
      }`}
      title={resolvedTitle}
      aria-label={resolvedAriaLabel}
    >
      <MaterialSymbol name={config.icon} size={iconSizes} />
    </span>
  );
}
