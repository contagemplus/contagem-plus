import { MaterialSymbol } from '@/components/design-system';

export default function CouncilMigrationMappingCard() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="database" size={24} />
        <div>
          <h2 className="font-bold text-lg text-management">Mapeamento para futura migração de dados</h2>
          <p className="text-sm text-on-surface-variant">
            Organização dos dados atuais para uma futura arquitetura de produção.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ['Dados locais', 'Estruturas atuais armazenadas no aplicativo'],
          ['Entidades futuras', 'Estaca, unidades, líderes e registros'],
          ['Relacionamentos', 'Vínculos entre responsabilidades, pessoas e histórico'],
          ['Validação', 'Revisão dos campos antes da migração'],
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
