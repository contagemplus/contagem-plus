export default function CouncilProductionReadinessCard() {
  const items = [
    {
      title: 'Dados organizados',
      description: 'Estrutura separa informações da Estaca, unidades, responsabilidades e registros.'
    },
    {
      title: 'Experiência simplificada',
      description: 'Navegação organizada para facilitar o uso pelos diferentes líderes.'
    },
    {
      title: 'Próximos passos',
      description: 'Preparação para uma futura arquitetura com banco de dados e múltiplas organizações.'
    },
  ];

  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-management">Preparação para evolução</h2>
        <p className="text-sm text-on-surface-variant">
          Resumo da maturidade atual do módulo Conselho e pontos preparados para futuras evoluções.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {items.map((item) => (
          <div key={item.title} className="rounded-xl bg-surface-container p-4">
            <h3 className="font-semibold">{item.title}</h3>
            <p className="mt-1 text-sm text-on-surface-variant">{item.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}