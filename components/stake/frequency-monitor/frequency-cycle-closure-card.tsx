import React from 'react';

export function FrequencyCycleClosureCard() {
  const items = [
    {
      title: 'BL-001 concluído',
      text: 'Registrar o encerramento do primeiro ciclo de melhoria do módulo Frequência.',
    },
    {
      title: 'Aprendizados',
      text: 'Documentar resultados, decisões e pontos importantes para próximas evoluções.',
    },
    {
      title: 'Pendências restantes',
      text: 'Listar ajustes que permanecem para ciclos futuros.',
    },
    {
      title: 'Próxima melhoria',
      text: 'Definir o próximo item prioritário do módulo.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Encerramento do ciclo BL-001 — Frequência
      </h2>
      <p className="mt-2 text-sm">
        Registro de conclusão e preparação da próxima evolução.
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
