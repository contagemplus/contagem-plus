import { Card, MaterialSymbol } from '@/components/design-system';

const sections = [
  {
    title: 'Unidades designadas',
    description: 'Consulte as unidades acompanhadas e as informações relacionadas à responsabilidade.',
    icon: 'location_city',
  },
  {
    title: 'Mordomias',
    description: 'Visualize as áreas de responsabilidade e organizações relacionadas.',
    icon: 'assignment_ind',
  },
  {
    title: 'Indicadores relacionados',
    description: 'Consulte os indicadores associados à responsabilidade.',
    icon: 'analytics',
  },
];

export default function CouncilResponsibilitiesCard() {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-3">
        <MaterialSymbol name="account_balance" size={24} />
        <div>
          <h2 className="font-semibold text-on-surface">Responsabilidades do Conselho</h2>
          <p className="text-sm text-on-surface-variant">
            Informações sobre mordomias e áreas acompanhadas pelos líderes da Estaca.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {sections.map((section) => (
          <div key={section.title} className="rounded-xl border border-outline-variant p-4">
            <MaterialSymbol name={section.icon} size={22} />
            <h3 className="mt-2 font-medium text-on-surface">{section.title}</h3>
            <p className="mt-1 text-sm text-on-surface-variant">{section.description}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}
