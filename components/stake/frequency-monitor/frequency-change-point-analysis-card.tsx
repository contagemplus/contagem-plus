import React from 'react';

export function FrequencyChangePointAnalysisCard() {
  const points = [
    {
      title: 'Arquivo responsável',
      text: 'Identificar a página ou componente que controla o comportamento analisado.',
    },
    {
      title: 'Função ou componente',
      text: 'Localizar a lógica específica que executa a regra de negócio.',
    },
    {
      title: 'Regra afetada',
      text: 'Garantir que a alteração preserve contabilização, histórico e dados.',
    },
    {
      title: 'Teste esperado',
      text: 'Definir validação antes de disponibilizar a melhoria.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Ponto exato de alteração do módulo Frequência
      </h2>
      <p className="mt-2 text-sm">
        Preparação técnica antes da primeira alteração funcional.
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
