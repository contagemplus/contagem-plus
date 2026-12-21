import { BackButton } from "@/components/design-system";
import CouncilIntegratedIndicatorsPanel from "@/components/stake/council/council-integrated-indicators-panel";

export default function CouncilIndicatorsPage() {
  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo/guia-atuacao" />
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
          Responsabilidades e Indicadores
        </h1>
      </div>
      <CouncilIntegratedIndicatorsPanel />
    </div>
  );
}
