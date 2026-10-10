import React from 'react';

export function CouncilCompleteArchitectureReviewCard() {
  const items = [
    'Modelo de dados e entidades',
    'Backend e banco futuro',
    'Usuários, autenticação e permissões',
    'Sincronização offline/online',
    'Segurança, documentos e auditoria',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Revisão completa da arquitetura</h2>
      <p className="mt-2 text-sm">
        Validação dos pilares preparados para a futura versão de produção.
      </p>
      <ul className="mt-3 list-disc pl-5 text-sm">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}
