import React from 'react';

export function FrequencyTechnicalImplementationPlanCard() {
  const steps = [
    {
      title: 'Arquivo alvo',
      text: 'Identificar a página, componente ou estrutura responsável pelo comportamento.',
    },
    {
      title: 'Função ou lógica',
      text: 'Definir a parte do código que deverá receber a alteração.',
    },
    {
      title: 'Estratégia de implementação',
      text: 'Aplicar a melhoria de forma incremental preservando regras existentes.',
    },
    {
      title: 'Teste funcional',
      text: 'Validar o comportamento esperado e evitar regressões.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Plano técnico de implementação da melhoria Frequência
      </h2>
      <p className="mt-2 text-sm">
        Preparação final antes da primeira alteração funcional no código.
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
