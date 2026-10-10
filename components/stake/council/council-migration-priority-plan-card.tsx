import React from 'react';

export function CouncilMigrationPriorityPlanCard() {
  const phases = [
    {
      title: '1. Fundação da plataforma',
      items: ['Usuários', 'Autenticação', 'Estaca', 'Unidades', 'Permissões'],
    },
    {
      title: '2. Núcleo do Conselho',
      items: ['Membros do Conselho', 'Responsabilidades', 'Mordomias'],
    },
    {
      title: '3. Registros institucionais',
      items: ['Reuniões', 'Conferências', 'Histórico'],
    },
    {
      title: '4. Indicadores e análises',
      items: ['Dados consolidados', 'Indicadores', 'Relatórios'],
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Prioridade da migração para produção</h2>
      <p className="mt-2 text-sm">
        Ordem sugerida para evolução da arquitetura do Conselho.
      </p>
      <div className="mt-4 space-y-3">
        {phases.map((phase) => (
          <div key={phase.title}>
            <h3 className="font-medium">{phase.title}</h3>
            <p className="text-sm">{phase.items.join(' • ')}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
