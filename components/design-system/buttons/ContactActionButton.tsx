import React from 'react';
import { classifyBrazilPhone, getContactActionHref } from '@/lib/utils/phone';
import { MaterialSymbol } from '@/components/design-system/icons/MaterialSymbol';
import { WhatsAppIcon } from '@/components/design-system/icons/WhatsAppIcon';
import { cn } from '@/lib/utils';

interface ContactActionButtonProps {
  phone?: string | null;
  whatsappText?: string;
  label?: string;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  size?: number;
}

/**
 * ==================================================
 * CONTACT ACTION BUTTON (MD3 SEMANTIC)
 * ==================================================
 * Botão oficial de contato (WhatsApp para celular, ligação para fixo).
 * Usa pares semânticos de alto contraste (>= 6.7:1 WCAG AAA) sem verdes fluorescentes.
 */
export function ContactActionButton({
  phone,
  whatsappText,
  label,
  className,
  onClick,
  size = 18,
}: ContactActionButtonProps) {
  const kind = classifyBrazilPhone(phone);

  if (kind === 'empty' || kind === 'invalid') {
    return null;
  }

  const href = getContactActionHref(phone, whatsappText) || '#';

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.stopPropagation();
    if (onClick) {
      onClick(e);
    }
  };

  if (kind === 'mobile') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className={cn(
          'inline-flex items-center justify-center gap-1.5 rounded-full font-semibold text-xs shrink-0 transition-colors no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
          'bg-success-container text-on-success-container border border-success-border/70 hover:bg-success-border/45 active:bg-success-border/65',
          label ? 'min-h-[40px] px-3.5 py-2' : 'w-11 h-11 min-w-[44px] min-h-[44px] p-2',
          className
        )}
        aria-label={label ? `${label} via WhatsApp` : 'Abrir WhatsApp'}
      >
        <WhatsAppIcon size={size} className="shrink-0" />
        {label && <span>{label}</span>}
      </a>
    );
  }

  if (kind === 'landline') {
    return (
      <a
        href={href}
        onClick={handleClick}
        className={cn(
          'inline-flex items-center justify-center gap-1.5 rounded-full font-semibold text-xs shrink-0 transition-colors no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
          'bg-info-container text-on-info-container border border-info-border/70 hover:bg-info-border/45 active:bg-info-border/65',
          label ? 'min-h-[40px] px-3.5 py-2' : 'w-11 h-11 min-w-[44px] min-h-[44px] p-2',
          className
        )}
        aria-label={label ? `${label} por telefone fixo` : 'Ligar para telefone fixo'}
      >
        <MaterialSymbol name="call" size={size} className="shrink-0" />
        {label && <span>{label}</span>}
      </a>
    );
  }

  return null;
}
