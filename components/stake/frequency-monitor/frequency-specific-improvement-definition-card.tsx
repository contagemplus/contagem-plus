import React from 'react';

export function FrequencySpecificImprovementDefinitionCard() {
  const sections = [
    ['Melhoria candidata', 'Registrar a melhoria funcional selecionada para o próximo ciclo.'],
    ['Problema atual', 'Descrever o comportamento atual e a necessidade de evolução.'],
    ['Solução proposta', 'Definir a alteração esperada mantendo regras existentes.'],
    ['Arquivos envolvidos', 'Mapear páginas, componentes e lógicas afetadas.'],
    ['Teste de validação', 'Definir cenários para confirmar o funcionamento.'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Definição da próxima melhoria funcional — Frequência</h2>
      <p className="mt-2 text-sm">Especificação do segundo ciclo de evolução do módulo.</p>
      <div className="mt-4 space-y-3">
        {sections.map(([title, text]) => (
          <div key={title}>
            <h3 className="font-medium">{title}</h3>
            <p className="text-sm">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
