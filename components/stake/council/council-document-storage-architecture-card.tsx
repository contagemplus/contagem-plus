import React from 'react';

export function CouncilDocumentStorageArchitectureCard() {
  const items = [
    'Documentos institucionais',
    'Materiais de conferências',
    'Guias e referências',
    'Controle de versões',
    'Permissões de acesso'
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Armazenamento de documentos do Conselho</h2>
      <p className="mt-2 text-sm">
        Estratégia futura para organização, acesso e histórico de arquivos.
      </p>
      <ul className="mt-3 list-disc pl-5 text-sm">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}
