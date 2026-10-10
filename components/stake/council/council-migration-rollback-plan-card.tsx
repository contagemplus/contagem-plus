import React from 'react';

export default function CouncilMigrationRollbackPlanCard() {
  const steps = [
    {
      title: 'Backup e preservação',
      description: 'Manter cópias dos dados e preservar o funcionamento atual durante a transição.',
    },
    {
      title: 'Identificação de problemas',
      description: 'Detectar falhas de dados, permissões ou funcionalidades após uma mudança.',
    },
    {
      title: 'Restauração segura',
      description: 'Retornar ao ambiente anterior sem perda do histórico validado.',
    },
    {
      title: 'Reavaliação da migração',
      description: 'Corrigir os pontos encontrados antes de uma nova tentativa.',
    },
  ];

  return (
    <section className="rounded-xl border border-outline-variant bg-surface p-4 space-y-3">
      <h2 className="text-lg font-semibold text-on-surface">Plano de reversão da migração</h2>
      <p className="text-sm text-on-surface-variant">
        Estratégia futura para retornar ao estado anterior caso uma evolução estrutural apresente problemas.
      </p>
      <div className="space-y-3">
        {steps.map((step) => (
          <div key={step.title}>
            <h3 className="font-medium">{step.title}</h3>
            <p className="text-sm text-on-surface-variant">{step.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
