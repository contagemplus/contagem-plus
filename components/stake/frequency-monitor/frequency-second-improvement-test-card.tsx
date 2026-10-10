import React from 'react';

export function FrequencySecondImprovementTestCard() {
  const tests = [
    'Validar o fluxo principal de frequência.',
    'Validar visitantes e contabilizações relacionadas.',
    'Validar histórico e persistência dos registros.',
    'Validar indicadores dependentes da frequência.',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Teste funcional da segunda melhoria — Frequência
      </h2>
      <p className="mt-2 text-sm">
        Cenários de validação após a implementação incremental.
      </p>
      <ul className="mt-4 space-y-2 text-sm">
        {tests.map((test) => (
          <li key={test}>• {test}</li>
        ))}
      </ul>
    </section>
  );
}
