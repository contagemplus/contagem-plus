import React from 'react';

export function CouncilOfflineOnlineSyncArchitectureCard() {
  const items = [
    'Uso offline com dados locais temporários',
    'Sincronização segura com servidor',
    'Resolução de conflitos de dados',
    'Preservação do histórico institucional',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Estratégia de sincronização offline/online</h2>
      <p className="mt-2 text-sm">
        Preparação da arquitetura para uso como PWA com evolução para ambiente sincronizado.
      </p>
      <ul className="mt-3 list-disc pl-5 text-sm">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}
