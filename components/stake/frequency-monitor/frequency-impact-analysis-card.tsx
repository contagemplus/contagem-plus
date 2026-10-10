import React from 'react';

export function FrequencyImpactAnalysisCard() {
  const items = [
    {
      title: 'Arquivos afetados',
      text: 'Identificar páginas, componentes e estruturas relacionadas ao fluxo de frequência.',
    },
    {
      title: 'Regras impactadas',
      text: 'Avaliar contabilização, visitantes, histórico e consolidações.',
    },
    {
      title: 'Riscos',
      text: 'Verificar possíveis impactos antes da alteração funcional.',
    },
    {
      title: 'Plano de teste',
      text: 'Definir validações para garantir que o comportamento esperado seja mantido.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Análise de impacto da alteração funcional Frequência
      </h2>
      <p className="mt-2 text-sm">
        Avaliação técnica antes da implementação da primeira melhoria.
      </p>
      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <div key={item.title}>
            <h3 className="font-medium">{item.title}</h3>
            <p className="text-sm">{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
