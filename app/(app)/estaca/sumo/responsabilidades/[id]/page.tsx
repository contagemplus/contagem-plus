import { BackButton, Card } from '@/components/design-system';
import CouncilResponsibilityDetailCard from '@/components/stake/council/council-responsibility-detail-card';

export default async function ResponsibilityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo/guia-atuacao" />
        <Card className="p-5">
          <h1 className="text-xl sm:text-2xl font-bold text-on-surface">Responsabilidade do Conselho</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            Informações organizadas por área de atuação.
          </p>
        </Card>
      </div>

      <CouncilResponsibilityDetailCard
        responsibility={{
          title: id,
          stewardship: 'Consultar mordomia vinculada',
          units: [],
          indicators: [],
          history: 'Registro histórico será integrado nesta área.',
        }}
      />
    </div>
  );
}
