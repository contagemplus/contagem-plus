import React from 'react';
import { cn } from '@/lib/utils';
import { MaterialSymbol } from '../icons/MaterialSymbol';
import { ContactActionButton } from '../buttons/ContactActionButton';

export interface SheetMemberRowProps {
  name: string;
  subtitle?: React.ReactNode;
  metricText?: React.ReactNode;
  metricColor?: string;
  badge?: React.ReactNode;
  phone?: string | null;
  whatsappMessage?: string;
  onClick?: () => void;
  className?: string;
  showChevron?: boolean;
  rightElement?: React.ReactNode;
}

/**
 * ==================================================
 * SHEET MEMBER ROW
 * ==================================================
 * Uso: Padrão oficial para listagem de pessoas dentro de Bottom Sheets e Modais.
 * - Sem avatares (conforme especificação institucional).
 * - Tipografia consistente com tokens de tema (claro/escuro).
 * - Altura mínima acessível (min-h-[54px]) com touch target adequado.
 * - WhatsApp integrado com stopPropagation automático.
 * - Suporte a métricas analíticas contextuais, badges e navegação com chevron.
 */
export function SheetMemberRow({
  name,
  subtitle,
  metricText,
  metricColor = 'text-on-surface-variant',
  badge,
  phone,
  whatsappMessage,
  onClick,
  className,
  showChevron = true,
  rightElement,
}: SheetMemberRowProps) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "flex items-center justify-between py-2.5 px-1 min-h-[54px] transition-colors group",
        onClick && "cursor-pointer hover:bg-surface-container-low/60 active:bg-surface-container/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 rounded-lg",
        className
      )}
    >
      {/* Informações Nominais e Métricas */}
      <div className="flex-1 min-w-0 pr-3">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-semibold text-on-surface text-[15px] truncate leading-tight">
            {name}
          </p>
          {badge}
        </div>

        {subtitle && (
          <p className="text-xs sm:text-[13px] text-on-surface-variant mt-0.5 truncate leading-tight">
            {subtitle}
          </p>
        )}

        {metricText && (
          <div className={cn("text-xs sm:text-[13px] font-medium mt-1 truncate leading-tight", metricColor)}>
            {metricText}
          </div>
        )}
      </div>

      {/* Ações e Navegação */}
      <div className="flex items-center gap-1.5 shrink-0">
        {rightElement}
        {phone && (
          <div onClick={(e) => e.stopPropagation()}>
            <ContactActionButton 
              phone={phone} 
              whatsappText={whatsappMessage || `Olá, ${name.split(' ')[0]}! Tudo bem?`}
            />
          </div>
        )}
        {showChevron && (
          <MaterialSymbol
            name="chevron_right"
            size={20}
            className="text-outline/60 group-hover:text-on-surface-variant transition-colors shrink-0"
          />
        )}
      </div>
    </div>
  );
}
