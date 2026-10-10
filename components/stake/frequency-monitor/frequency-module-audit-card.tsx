import React from 'react';

export function FrequencyModuleAuditCard() {
  const sections = [
    {
      title: 'Arquivos envolvidos',
      text: 'Páginas, componentes e estruturas relacionadas ao módulo Frequência.',
    },
    {
      title: 'Fluxos existentes',
      text: 'Lançamento, histórico, detalhes e regras de participação.',
    },
    {
      title: 'Regras de negócio',
      text: 'Validar registros, visitantes, membros e consolidações.',
    },
    {
      title: 'Pontos de melhoria',
      text: 'Identificar ajustes antes da primeira implementação.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Auditoria do módulo Frequência
      </h2>
      <p className="mt-2 text-sm">
        Análise preparatória antes da primeira alteração da Onda 1.
      </p>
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
