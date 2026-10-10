import React from 'react';

export default function CouncilMigrationTestStrategyCard() {
  const items = [
    ['Teste funcional', 'Validar telas, fluxos e regras de negócio.'],
    ['Teste de dados', 'Comparar estruturas e preservar informações existentes.'],
    ['Teste de compatibilidade', 'Garantir funcionamento durante a transição.'],
    ['Validação do usuário', 'Confirmar que os líderes conseguem utilizar os recursos.'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Estratégia de testes antes da migração</h2>
      <div className="mt-3 space-y-3">
        {items.map(([title, description]) => (
          <div key={title}>
            <h3 className="font-medium">{title}</h3>
            <p className="text-sm">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
