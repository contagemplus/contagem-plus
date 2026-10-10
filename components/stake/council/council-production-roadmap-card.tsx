import React from 'react';

export default function CouncilProductionRoadmapCard() {
  const phases = [
    ['Fase 1 — Fundação', 'Backend, banco de dados, usuários e permissões'],
    ['Fase 2 — Migração gradual', 'Camada de adaptação e transferência segura dos dados'],
    ['Fase 3 — Recursos avançados', 'Sincronização, documentos e auditoria'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Roadmap da versão de produção</h2>
      <p className="mt-2 text-sm text-on-surface-variant">
        Planejamento das fases futuras sem alterar o armazenamento atual do aplicativo.
      </p>
      <div className="mt-4 space-y-3">
        {phases.map(([title, description]) => (
          <div key={title}>
            <h3 className="font-medium">{title}</h3>
            <p className="text-sm">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
