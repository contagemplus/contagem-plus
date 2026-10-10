import { MaterialSymbol } from '@/components/design-system';

export default function StakeScopeOrganizationCard() {
  const items = [
    { icon: 'account_balance', title: 'Estaca', text: 'Informações gerais, liderança, conselho e registros institucionais.' },
    { icon: 'groups', title: 'Unidades', text: 'Alas e ramos relacionados à Estaca e seus acompanhamentos.' },
    { icon: 'assignment_ind', title: 'Responsabilidades', text: 'Líderes, mordomias e áreas de atuação relacionadas.' },
    { icon: 'history', title: 'Registros', text: 'Reuniões, conferências e histórico institucional.' },
  ];

  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-on-surface">Organização dos dados</h2>
        <p className="text-sm text-on-surface-variant">
          Estrutura preparada para separar informações da Estaca, unidades, responsabilidades e registros.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.title} className="rounded-xl bg-surface-container p-4 flex gap-3">
            <MaterialSymbol name={item.icon} size={22} />
            <div>
              <h3 className="font-semibold text-on-surface">{item.title}</h3>
              <p className="text-sm text-on-surface-variant">{item.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
