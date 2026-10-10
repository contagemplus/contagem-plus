import React from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';

export type CareInsightIntent = 'info' | 'success' | 'attention' | 'warning';

export interface CareInsightProps {
  intent?: CareInsightIntent;
  icon: string;
  title: string;
  description: string;
  className?: string;
}

export function CareInsight({
  intent = 'info',
  icon,
  title,
  description,
  className,
}: CareInsightProps) {
  const intentConfig = {
    info: {
      bg: 'bg-info-container/30',
      border: 'border-info-container/60',
      iconColor: 'text-info-deep',
      titleColor: 'text-on-surface',
    },
    success: {
      bg: 'bg-success-container/30',
      border: 'border-success-container/60',
      iconColor: 'text-success-deep',
      titleColor: 'text-on-surface',
    },
    attention: {
      bg: 'bg-attention-container/30',
      border: 'border-attention-container/60',
      iconColor: 'text-attention-deep',
      titleColor: 'text-on-surface',
    },
    warning: {
      bg: 'bg-warning-container/30',
      border: 'border-warning-container/60',
      iconColor: 'text-warning-deep',
      titleColor: 'text-on-surface',
    },
  };

  const config = intentConfig[intent];

  return (
    <div className={cn('flex gap-3 p-4 rounded-xl border', config.bg, config.border, className)}>
      <MaterialSymbol name={icon} size={24} className={cn('shrink-0 mt-0.5', config.iconColor)} />
      <div className="flex flex-col gap-1">
        <h4 className={cn('text-sm font-bold', config.titleColor)}>{title}</h4>
        <p className="text-sm text-on-surface-variant leading-relaxed">{description}</p>
      </div>
    </div>
  );
}
