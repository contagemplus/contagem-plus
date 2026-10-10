import React from 'react';

export function FrequencyNextImprovementSelectionCard() {
  const items = [
    ['Pendências restantes', 'Avaliar pontos identificados após o encerramento do BL-001.'],
    ['Impacto', 'Classificar melhorias conforme impacto no uso do módulo Frequência.'],
    ['Prioridade', 'Definir a próxima melhoria a ser implementada.'],
    ['Nova implementação', 'Preparar o próximo ciclo mantendo regras e armazenamento atuais.'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Próxima melhoria prioritária — Frequência
      </h2>
      <p className="mt-2 text-sm">
        Seleção do próximo ciclo de evolução do módulo.
      </p>
      <div className="mt-4 space-y-3">
        {items.map(([title, text]) => (
          <div key={title}>
            <h3 className="font-medium">{title}</h3>
            <p className="text-sm">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
