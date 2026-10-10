import React from 'react';

export function CouncilMigrationSuccessCriteriaCard() {
  const criteria = [
    'Dados preservados e validados',
    'Funcionalidades existentes mantidas',
    'Usuários aprovam a nova experiência',
    'Histórico institucional preservado',
    'Arquitetura estável após validação',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Critérios de sucesso da migração</h2>
      <p className="mt-2 text-sm">
        Condições para considerar uma futura migração concluída com segurança.
      </p>
      <ul className="mt-4 list-disc pl-5 text-sm">
        {criteria.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}
