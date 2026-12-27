'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ErrorState } from '@/components/design-system';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[Contagem+] Erro de renderização', error?.digest || 'sem-digest');
  }, [error]);

  return (
    <div className="w-full max-w-5xl mx-auto py-8">
      <ErrorState
        title="Ocorreu um erro inesperado"
        description="Algo deu errado ao carregar esta área. Você pode tentar novamente ou voltar para o início."
        onRetry={() => reset()}
        secondaryAction={
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Voltar para o início
          </Link>
        }
      />
    </div>
  );
}
