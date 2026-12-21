import { BackButton } from '@/components/design-system';
import { CouncilResponsibilityMap } from '@/components/stake/council/council-responsibility-map';

export default function MapResponsabilidadesPage() {
  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo/guia-atuacao" />
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
          Responsabilidades do Conselho
        </h1>
      </div>
      <CouncilResponsibilityMap />
    </div>
  );
}
