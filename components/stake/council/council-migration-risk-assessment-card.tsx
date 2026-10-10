import React from 'react';

export function CouncilMigrationRiskAssessmentCard() {
  const risks = [
    ['Perda de dados', 'Preservar backups e validar migrações'],
    ['Incompatibilidade de estruturas', 'Usar camadas de compatibilidade'],
    ['Conflitos de sincronização', 'Definir regras de resolução'],
    ['Quebra de funcionalidades', 'Migrar gradualmente e validar cada módulo'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Avaliação de riscos da migração</h2>
      <p className="mt-2 text-sm">
        Principais riscos considerados para uma futura evolução da arquitetura.
      </p>
      <div className="mt-4 space-y-3">
        {risks.map(([risk, mitigation]) => (
          <div key={risk}>
            <h3 className="font-medium">{risk}</h3>
            <p className="text-sm">{mitigation}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
