import React from 'react';

export function FrequencyFileMappingCard() {
  const mappings = [
    {
      area: 'Lançamento de frequência',
      files: 'Página de lançamento e componentes relacionados',
      focus: 'Fluxo de registro e validações',
    },
    {
      area: 'Detalhes da frequência',
      files: 'Página de detalhes e histórico',
      focus: 'Visualização dos registros salvos',
    },
    {
      area: 'Dados consolidados',
      files: 'Módulos de indicadores relacionados',
      focus: 'Uso dos dados de frequência',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Mapeamento dos arquivos do módulo Frequência
      </h2>
      <p className="mt-2 text-sm">
        Organização dos arquivos e responsabilidades antes da primeira alteração.
      </p>
      <div className="mt-4 space-y-3">
        {mappings.map((item) => (
          <div key={item.area}>
            <h3 className="font-medium">{item.area}</h3>
            <p className="text-sm">{item.files}</p>
            <p className="text-sm">{item.focus}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
