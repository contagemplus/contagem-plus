import { MaterialSymbol } from '@/components/design-system';

export default function CouncilAccessProfileCard() {
  const profiles = [
    ['Presidência da Estaca', 'Acesso completo às informações e administração do Conselho.'],
    ['Conselheiros e Secretários', 'Acesso conforme responsabilidades administrativas atribuídas.'],
    ['Membros do Sumo Conselho', 'Visão das próprias responsabilidades, unidades e orientações relacionadas.'],
  ];

  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="manage_accounts" size={24} />
        <div>
          <h2 className="font-bold">Perfis de acesso</h2>
          <p className="text-sm text-on-surface-variant">
            Cada líder visualiza as informações conforme sua função no Conselho.
          </p>
        </div>
      </div>

      <div className="grid gap-3">
        {profiles.map(([title, description]) => (
          <div key={title} className="rounded-xl bg-surface-container p-4">
            <h3 className="font-semibold">{title}</h3>
            <p className="text-sm text-on-surface-variant">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
