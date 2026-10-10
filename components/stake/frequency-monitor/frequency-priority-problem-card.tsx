import React from 'react';

export function FrequencyPriorityProblemCard() {
  const problem = {
    title: 'Definição do problema funcional prioritário',
    module: 'Frequência',
    impact: 'Validar pontos do fluxo de lançamento e registro utilizados pelos líderes.',
    rule: 'Preservar regras de contabilização, visitantes e histórico.',
    validation: [
      'Reproduzir o comportamento atual',
      'Confirmar regra de negócio envolvida',
      'Definir alteração antes da implementação',
    ],
  };

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Problema funcional prioritário — Frequência
      </h2>
      <div className="mt-3 space-y-2 text-sm">
        <p><strong>Módulo:</strong> {problem.module}</p>
        <p><strong>Impacto:</strong> {problem.impact}</p>
        <p><strong>Regra:</strong> {problem.rule}</p>
        <ul>
          {problem.validation.map((item) => (
            <li key={item}>• {item}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
