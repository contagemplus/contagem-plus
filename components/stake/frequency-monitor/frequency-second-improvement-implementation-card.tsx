import React from 'react';

export function FrequencySecondImprovementImplementationCard() {
  const steps = [
    {
      title: 'Preparação do código',
      text: 'Confirmar os arquivos envolvidos e o comportamento atual antes da alteração.',
    },
    {
      title: 'Implementação incremental',
      text: 'Aplicar a segunda melhoria preservando regras de negócio e armazenamento atual.',
    },
    {
      title: 'Validação do fluxo',
      text: 'Executar testes do módulo Frequência após a alteração.',
    },
    {
      title: 'Registro do resultado',
      text: 'Documentar a conclusão, pendências e próximos passos.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Implementação da segunda melhoria funcional — Frequência
      </h2>
      <p className="mt-2 text-sm">
        Controle do segundo ciclo de alteração do módulo Frequência.
      </p>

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
