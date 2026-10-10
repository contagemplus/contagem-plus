import React from 'react';

export function FrequencyFlowAnalysisCard() {
  const flow = [
    'Entrada no fluxo de frequência',
    'Seleção e registro dos participantes',
    'Processamento das regras de contabilização',
    'Persistência dos dados atuais',
    'Exibição no histórico e indicadores',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Análise do fluxo atual do problema prioritário de Frequência
      </h2>
      <p className="mt-2 text-sm">
        Mapeamento do comportamento atual antes de qualquer alteração funcional.
      </p>
      <ul className="mt-4 space-y-2 text-sm">
        {flow.map((item) => (
          <li key={item}>• {item}</li>
        ))}
      </ul>
    </section>
  );
}
