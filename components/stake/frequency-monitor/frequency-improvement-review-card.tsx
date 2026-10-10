import React from 'react';

export function FrequencyImprovementReviewCard() {
  const items = [
    {
      title: 'Resultado dos testes',
      text: 'Registrar o resultado dos cenários funcionais executados.',
    },
    {
      title: 'Problemas encontrados',
      text: 'Documentar falhas, ajustes ou comportamentos inesperados.',
    },
    {
      title: 'Correções necessárias',
      text: 'Definir ações antes da aprovação final.',
    },
    {
      title: 'Aprovação',
      text: 'Confirmar que a melhoria atende aos critérios definidos.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Revisão e aprovação da melhoria Frequência
      </h2>
      <p className="mt-2 text-sm">
        Fechamento do primeiro ciclo de melhoria funcional.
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
