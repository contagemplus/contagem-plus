import { MaterialSymbol } from '@/components/design-system';

export default function CouncilDataInventoryCard() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="inventory_2" size={24} />
        <div>
          <h2 className="font-bold text-lg text-management">Inventário dos dados atuais do Conselho</h2>
          <p className="text-sm text-on-surface-variant">
            Organização dos dados existentes e sua relação com futuras entidades do sistema.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ['Membros e lideranças', 'Pessoas, chamados e vínculos de atuação'],
          ['Responsabilidades', 'Mordomias, áreas de atuação e unidades relacionadas'],
          ['Registros institucionais', 'Reuniões, conferências e históricos'],
          ['Indicadores', 'Informações utilizadas para acompanhamento'],
        ].map(([title, description]) => (
          <div key={title} className="rounded-xl bg-surface-container p-4">
            <h3 className="font-semibold">{title}</h3>
            <p className="text-sm text-on-surface-variant">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
