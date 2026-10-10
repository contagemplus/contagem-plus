import React from 'react';
import { classifyBrazilPhone, getContactActionHref } from '@/lib/utils/phone';
import { MaterialSymbol } from '@/components/design-system/icons/MaterialSymbol';
import { WhatsAppIcon } from '@/components/design-system/icons/WhatsAppIcon';
import { cn } from '@/lib/utils';

interface ContactActionButtonProps {
  phone?: string | null;
  whatsappText?: string;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  size?: number;
}

export function ContactActionButton({
  phone,
  whatsappText,
  className,
  onClick,
  size = 20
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
          "flex items-center justify-center p-2 rounded-full",
          "w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 bg-success/10 text-success hover:bg-success/20 active:bg-success/30 transition-colors",
          className
        )}
        aria-label="Abrir WhatsApp"
      >
        <WhatsAppIcon size={size} />
      </a>
    );
  }

  if (kind === 'landline') {
    return (
      <a
        href={href}
        onClick={handleClick}
        className={cn(
          "flex items-center justify-center p-2 rounded-full",
          "w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 bg-blue-50 text-blue-600 hover:bg-blue-100 active:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-500",
          "transition-colors",
          className
        )}
        aria-label="Ligar para telefone fixo"
      >
        <MaterialSymbol name="call" size={size} />
      </a>
    );
  }

  return null;
}
