import React from 'react';
import { MaterialSymbol } from './icons/MaterialSymbol';
import { SecondaryButton } from '@/components/design-system/buttons';
import { FadeIn } from './motion-components';

interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  secondaryAction?: React.ReactNode;
}

export function ErrorState({ 
  title = 'Não foi possível carregar os dados', 
  description, 
  onRetry,
  secondaryAction,
}: ErrorStateProps) {
  return (
    <div role="alert">
      <FadeIn className="flex flex-col items-center justify-center text-center p-8 bg-error-container/20 rounded-2xl border border-error-container">
        <div className="w-16 h-16 bg-error-container rounded-full flex items-center justify-center mb-4">
          <MaterialSymbol name="error" size={32} className="text-on-error-container" />
        </div>
        <h3 className="typography-title text-on-surface mb-2">{title}</h3>
        <p className="typography-body text-on-surface-variant max-w-sm mb-6">
          {description}
        </p>
        {(onRetry || secondaryAction) && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {onRetry && (
              <SecondaryButton onClick={onRetry} iconLeft="refresh">
                Tentar novamente
              </SecondaryButton>
            )}
            {secondaryAction}
          </div>
        )}
      </FadeIn>
    </div>
  );
}
