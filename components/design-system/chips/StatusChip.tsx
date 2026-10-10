import React from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '@/components/design-system';

export type StatusChipVariant = 'friend' | 'new-member' | 'visitor' | 'attention' | 'success' | 'info' | 'neutral';

interface StatusChipProps {
  label: string;
  icon?: string;
  variant?: StatusChipVariant;
  className?: string;
}

/**
 * ==================================================
 * STATUS CHIP
 * ==================================================
 * Uso: Representa categorias vitais (Amigos, Visitantes, Novos Membros).
 * Proibido: Variante "member", pois seria redundante.
 */
export function StatusChip({ label, icon, variant = 'neutral', className }: StatusChipProps) {
  const getVariantStyles = () => {
    switch (variant) {
      case 'friend':
        return 'bg-friend-container text-friend-deep';
      case 'new-member':
        return 'bg-new-member-container text-new-member-deep';
      case 'visitor':
        return 'bg-visitor-container text-visitor-deep';
      case 'attention':
        return 'bg-attention-container text-attention-deep';
      case 'success':
        return 'bg-success-container text-success-deep';
      case 'info':
        return 'bg-info-container text-info-deep';
      case 'neutral':
      default:
        return 'bg-surface-container-high text-on-surface';
    }
  };

  return (
    <div className={cn(
      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide min-h-[26px] max-w-full",
      getVariantStyles(),
      className
    )}>
      {icon && <MaterialSymbol name={icon} size={14} className="opacity-90 shrink-0" />}
      <span className="truncate">{label}</span>
    </div>
  );
}
