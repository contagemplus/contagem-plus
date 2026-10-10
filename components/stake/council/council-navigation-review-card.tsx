import { MaterialSymbol } from '@/components/design-system';

export default function CouncilNavigationReviewCard() {
  const groups = [
    ['Liderança', 'Membros do Conselho e responsabilidades.'],
    ['Orientações', 'Guia de Atuação e informações de apoio.'],
    ['Acompanhamento', 'Unidades e indicadores relacionados.'],
    ['Registros', 'Reuniões, conferências e histórico institucional.'],
  ];

  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="menu_open" size={24} />
        <div>
          <h2 className="font-bold">Organização do menu</h2>
          <p className="text-sm text-on-surface-variant">
            Estrutura sugerida para facilitar a navegação dos líderes.
          </p>
        </div>
      </div>
      <div className="grid gap-3">
        {groups.map(([title, description]) => (
          <div key={title} className="rounded-xl bg-surface-container p-3">
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-on-surface-variant">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
