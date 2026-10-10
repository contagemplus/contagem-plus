import React from 'react';

export function FrequencyImprovementImpactAnalysisCard() {
  const points = [
    {
      title: 'Arquivos afetados',
      text: 'Identificar páginas, componentes e estruturas que podem sofrer impacto.',
    },
    {
      title: 'Regras impactadas',
      text: 'Garantir preservação das regras de contabilização, histórico e registros.',
    },
    {
      title: 'Riscos',
      text: 'Avaliar possíveis regressões e efeitos em módulos dependentes.',
    },
    {
      title: 'Plano de implementação',
      text: 'Definir estratégia segura para aplicar a melhoria.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Análise de impacto da melhoria Frequência
      </h2>
      <p className="mt-2 text-sm">
        Avaliação antes da segunda alteração funcional do módulo.
      </p>

      <div className="mt-4 space-y-3">
        {points.map((point) => (
          <div key={point.title}>
            <h3 className="font-medium">{point.title}</h3>
            <p className="text-sm">{point.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
