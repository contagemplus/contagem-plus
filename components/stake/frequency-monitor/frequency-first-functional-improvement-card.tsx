import React from 'react';

export function FrequencyFirstFunctionalImprovementCard() {
  const steps = [
    'Identificar o problema funcional prioritário',
    'Relacionar a regra de negócio afetada',
    'Localizar o arquivo responsável',
    'Aplicar alteração incremental',
    'Executar teste de validação',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Primeira melhoria funcional do módulo Frequência
      </h2>
      <p className="mt-2 text-sm">
        Preparação da primeira alteração prática após auditoria e documentação das regras.
      </p>
      <ul className="mt-4 space-y-2 text-sm">
        {steps.map((step) => (
          <li key={step}>• {step}</li>
        ))}
      </ul>
    </section>
  );
}
