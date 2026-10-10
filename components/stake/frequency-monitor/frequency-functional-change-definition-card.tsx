import React from 'react';

export function FrequencyFunctionalChangeDefinitionCard() {
  const steps = [
    'Definir o comportamento atual observado',
    'Descrever o comportamento esperado',
    'Relacionar arquivos e regras afetadas',
    'Planejar implementação e testes',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Definição da alteração funcional específica — Frequência
      </h2>
      <p className="mt-2 text-sm">
        Preparação da primeira melhoria funcional antes da alteração do código.
      </p>
      <ul className="mt-4 text-sm space-y-1">
        {steps.map((step) => (
          <li key={step}>• {step}</li>
        ))}
      </ul>
    </section>
  );
}
