import React from 'react';

export function CouncilDataSecurityArchitectureCard() {
  const items = [
    ['Autenticação', 'Identificação segura dos usuários.'],
    ['Permissões', 'Acesso conforme função e escopo.'],
    ['Auditoria', 'Registro de alterações importantes.'],
    ['Proteção de dados', 'Preservação e controle das informações.'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Segurança e proteção dos dados</h2>
      <p className="mt-2 text-sm">Estratégia futura de segurança do módulo Conselho.</p>
      <div className="mt-4 space-y-2">
        {items.map(([title, desc]) => (
          <div key={title}>
            <strong>{title}</strong>
            <p className="text-sm">{desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
