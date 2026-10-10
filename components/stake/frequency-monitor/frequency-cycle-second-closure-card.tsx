import React from 'react';

export function FrequencyCycleSecondClosureCard() {
  const sections = [
    'Segunda melhoria aprovada',
    'Aprendizados registrados',
    'Pendências futuras identificadas',
    'Próxima evolução planejada',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Encerramento do segundo ciclo — Frequência
      </h2>
      <div className="mt-4 space-y-2">
        {sections.map((section) => (
          <p key={section} className="text-sm">
            • {section}
          </p>
        ))}
      </div>
    </section>
  );
}
