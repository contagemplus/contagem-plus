import React from 'react';

export function FrequencyFunctionalImprovementSelectionCard() {
  const steps = [
    {
      title: 'Pendência identificada',
      text: 'Registrar a necessidade de melhoria encontrada no módulo Frequência.',
    },
    {
      title: 'Problema funcional',
      text: 'Descrever o comportamento atual e o comportamento esperado.',
    },
    {
      title: 'Impacto e prioridade',
      text: 'Avaliar relevância, dependências e ordem de execução.',
    },
    {
      title: 'Preparação da implementação',
      text: 'Definir arquivos envolvidos e plano de validação.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Escolha da próxima melhoria funcional — Frequência
      </h2>
      <p className="mt-2 text-sm">
        Estrutura para seleção do próximo ciclo de evolução do módulo.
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
