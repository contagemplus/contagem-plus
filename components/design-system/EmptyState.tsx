import React from 'react';
import { MaterialSymbol } from '@/components/design-system';
import { FadeIn } from './motion-components';

interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <FadeIn className="flex flex-col items-center justify-center text-center p-8 bg-surface-container-low rounded-2xl border border-outline-variant/30">
      <div className="w-16 h-16 bg-surface-container-high rounded-full flex items-center justify-center mb-4">
        <MaterialSymbol name={icon} size={32} className="text-on-surface-variant" />
      </div>
      <h3 className="typography-title text-on-surface mb-2">{title}</h3>
      <p className="typography-body text-on-surface-variant max-w-sm mb-6">
        {description}
      </p>
      {action && (
        <div>
          {action}
        </div>
      )}
    </FadeIn>
  );
}
