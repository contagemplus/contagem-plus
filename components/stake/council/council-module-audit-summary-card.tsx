export function CouncilModuleAuditSummaryCard() {
  const areas = [
    'Membros do Conselho',
    'Responsabilidades',
    'Guia de Atuação',
    'Reuniões do Conselho',
    'Conferências da Estaca',
    'Indicadores relacionados',
  ];

  return (
    <section className="rounded-xl border p-4 space-y-3">
      <h2 className="text-lg font-semibold">Visão geral do Conselho</h2>
      <p className="text-sm text-on-surface-variant">
        Estrutura organizada para consulta das responsabilidades e registros da Estaca.
      </p>
      <div className="grid gap-2 md:grid-cols-2">
        {areas.map((area) => (
          <div key={area} className="rounded-lg border p-3 text-sm">
            {area}
          </div>
        ))}
      </div>
    </section>
  );
}
