import React from 'react';

export function FrequencySecondImprovementTechnicalPlanCard() {
  const steps = [
    {
      title: 'Arquivo alvo',
      text: 'Definir o arquivo responsável pela segunda melhoria funcional.',
    },
    {
      title: 'Função ou componente',
      text: 'Identificar a lógica que deverá ser ajustada.',
    },
    {
      title: 'Estratégia de alteração',
      text: 'Aplicar mudança incremental preservando regras existentes.',
    },
    {
      title: 'Teste funcional',
      text: 'Validar o fluxo e evitar regressões.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Plano técnico da segunda melhoria — Frequência
      </h2>
      <div className="mt-4 space-y-3">
        {steps.map((step) => (
          <div key={step.title}>
            <h3 className="font-medium">{step.title}</h3>
            <p className="text-sm">{step.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
