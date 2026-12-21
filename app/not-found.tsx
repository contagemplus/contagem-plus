import Link from 'next/link';
import { EmptyState } from '@/components/design-system';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <EmptyState
          icon="search_off"
          title="Página não encontrada"
          description="A página que você tentou acessar não existe ou foi movida."
          action={
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-xl bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              Voltar para o início
            </Link>
          }
        />
      </div>
    </main>
  );
}
