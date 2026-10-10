import React from 'react';

export function CouncilAuditHistoryArchitectureCard() {
  const items = [
    'Registro de alterações realizadas',
    'Usuário responsável pela ação',
    'Data e horário do evento',
    'Preservação do histórico institucional',
    'Rastreabilidade de mudanças em responsabilidades e documentos',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Auditoria e histórico de alterações</h2>
      <p className="mt-2 text-sm">
        Estrutura futura para acompanhar mudanças importantes do Conselho.
      </p>
      <ul className="mt-3 list-disc pl-5 text-sm space-y-1">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}
