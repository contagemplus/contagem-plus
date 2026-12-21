import React from 'react';
import { ScaleIn } from './motion-components';

interface SuccessFeedbackProps {
  message?: string;
}

export function SuccessFeedback({ message = 'Ação concluída com sucesso.' }: SuccessFeedbackProps) {
  return (
    <div role="status" aria-live="polite">
      <ScaleIn className="flex flex-col items-center justify-center text-center p-8 bg-success-container/30 rounded-2xl">
        <div className="w-16 h-16 bg-success-container rounded-full flex items-center justify-center mb-4 text-on-success-container">
          <svg
            viewBox="0 0 28 28"
            fill="none"
            className="w-9 h-9 overflow-visible"
            aria-hidden="true"
          >
            <path
              d="M6.5 14.5L11.5 19.5L21.5 8.5"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="t-success-check-path"
              style={{ '--success-check-len': 24 } as React.CSSProperties}
            />
          </svg>
        </div>
        <p className="typography-title text-on-success-container">
          {message}
        </p>
      </ScaleIn>
    </div>
  );
}
