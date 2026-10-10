import { MaterialSymbol } from '@/components/design-system';

export default function CouncilEntityFieldsDefinitionCard() {
  const entities = [
    { name: 'Estaca', fields: 'id, nome, status, configurações e liderança' },
    { name: 'Unidade', fields: 'id, stakeId, nome, tipo e status' },
    { name: 'Pessoa/Líder', fields: 'id, nome, chamado, permissões e vínculos' },
    { name: 'Responsabilidade', fields: 'id, responsável, organização e unidades' },
    { name: 'Registros', fields: 'id, tipo, data, participantes e histórico' },
  ];

  return (
    <section className="rounded-2xl border bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="database" size={24} />
        <div>
          <h2 className="font-semibold">Campos principais das entidades</h2>
          <p className="text-sm text-muted-foreground">
            Planejamento do modelo futuro de dados do Conselho.
          </p>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {entities.map((entity) => (
          <div key={entity.name} className="rounded-lg bg-muted/40 p-3">
            <strong>{entity.name}</strong>
            <p className="text-sm">{entity.fields}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
