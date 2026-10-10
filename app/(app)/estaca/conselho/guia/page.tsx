import Link from 'next/link';
import { MaterialSymbol } from '@/components/design-system';
import CouncilGuideLibrary from '@/components/stake/council/council-guide-library';

export default function GuiaConselhoPage() {
  return (
    <div className="space-y-6">
      <Link href="/estaca/conselho" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
        <MaterialSymbol name="arrow_back" size={18} />
        Voltar para Conselho
      </Link>

      <header>
        <h1 className="text-2xl font-bold text-management">Guia de Atuação</h1>
        <p className="text-sm text-on-surface-variant">
          Referências para apoiar os líderes da Estaca em suas responsabilidades.
        </p>
      </header>

      <CouncilGuideLibrary />
    </div>
  );
}
