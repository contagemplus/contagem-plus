export default function CouncilModuleMigrationOrderCard() {
  const steps = [
    ['1. Fundação da aplicação', 'Usuários, unidades e configurações'],
    ['2. Dados principais', 'Membros, frequência e responsabilidades'],
    ['3. Conselho', 'Lideranças, reuniões e conferências'],
    ['4. Indicadores e relatórios', 'Dados consolidados e análises'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Ordem de migração entre módulos</h2>
      <p className="mt-2 text-sm">
        Sequência sugerida para uma futura evolução de arquitetura, mantendo o armazenamento atual durante o desenvolvimento.
      </p>
      <div className="mt-4 space-y-3">
        {steps.map(([title, description]) => (
          <div key={title}>
            <h3 className="font-medium">{title}</h3>
            <p className="text-sm">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
