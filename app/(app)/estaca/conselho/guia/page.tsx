import { BackButton } from '@/components/design-system';
import CouncilGuideLibrary from '@/components/stake/council/council-guide-library';

export default function GuiaConselhoPage() {
  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />
        <header>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-management">
            Guia de Atuação
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-on-surface-variant font-medium">
            Referências para apoiar os líderes da Estaca em suas responsabilidades.
          </p>
        </header>
      </div>

      <CouncilGuideLibrary />
    </div>
  );
}
