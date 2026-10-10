import React from 'react';

export function CouncilProductionArchitectureDocumentationCard() {
  const sections = [
    'Arquitetura técnica',
    'Modelo de dados e entidades',
    'Migração e compatibilidade',
    'Segurança e permissões',
    'Testes e critérios de sucesso',
    'Plano de reversão',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Documentação final da arquitetura de produção
      </h2>
      <p className="mt-2 text-sm">
        Consolidação dos pontos definidos antes de uma futura evolução estrutural.
      </p>
      <ul className="mt-4 space-y-2 text-sm">
        {sections.map((section) => (
          <li key={section}>• {section}</li>
        ))}
      </ul>
    </section>
  );
}
