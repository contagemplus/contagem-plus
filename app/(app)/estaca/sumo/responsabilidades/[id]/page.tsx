import { Card } from '@/components/design-system';
import CouncilResponsibilityDetailCard from '@/components/stake/council/council-responsibility-detail-card';

export default async function ResponsibilityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="space-y-4">
      <Card>
        <h1 className="text-xl font-bold">Responsabilidade do Conselho</h1>
        <p className="text-sm text-on-surface-variant">
          Informações organizadas por área de atuação.
        </p>
      </Card>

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
