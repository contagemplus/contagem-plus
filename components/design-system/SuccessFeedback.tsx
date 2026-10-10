import React from 'react';
import { MaterialSymbol } from '@/components/design-system';
import { ScaleIn } from './motion-components';

interface SuccessFeedbackProps {
  message?: string;
}

export function SuccessFeedback({ message = 'Ação concluída com sucesso.' }: SuccessFeedbackProps) {
  return (
    <ScaleIn className="flex flex-col items-center justify-center text-center p-8 bg-success-container/30 rounded-2xl">
      <div className="w-16 h-16 bg-success-container rounded-full flex items-center justify-center mb-4 text-success-deep">
        <MaterialSymbol name="check_circle" size={36} filled />
      </div>
      <p className="typography-title text-success-deep">
        {message}
      </p>
    </ScaleIn>
  );
}
