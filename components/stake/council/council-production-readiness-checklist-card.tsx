import React from 'react';

export function CouncilProductionReadinessChecklistCard() {
  const items = [
    'Funcionalidades validadas',
    'Dados revisados',
    'Arquitetura definida',
    'Modelo de banco planejado',
    'Permissões estruturadas',
    'Estratégia de migração definida',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Checklist de prontidão para produção</h2>
      <p className="mt-2 text-sm">
        Validações necessárias antes da futura migração para uma arquitetura de produção.
      </p>
      <ul className="mt-4 space-y-2 text-sm">
        {items.map((item) => (
          <li key={item}>☐ {item}</li>
        ))}
      </ul>
    </section>
  );
}
