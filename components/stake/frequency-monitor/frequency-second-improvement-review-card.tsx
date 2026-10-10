import React from 'react';

export function FrequencySecondImprovementReviewCard() {
  const sections = [
    {
      title: 'Resultado dos testes',
      text: 'Registrar os cenários executados e o comportamento observado.',
    },
    {
      title: 'Problemas encontrados',
      text: 'Documentar falhas, ajustes necessários ou pontos de atenção.',
    },
    {
      title: 'Aprovação',
      text: 'Confirmar que os critérios de aceite foram atendidos.',
    },
    {
      title: 'Encerramento do ciclo',
      text: 'Registrar aprendizados e preparar próximas evoluções.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Revisão e aprovação da segunda melhoria — Frequência
      </h2>
      <div className="mt-4 space-y-3">
        {sections.map((section) => (
          <div key={section.title}>
            <h3 className="font-medium">{section.title}</h3>
            <p className="text-sm">{section.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
