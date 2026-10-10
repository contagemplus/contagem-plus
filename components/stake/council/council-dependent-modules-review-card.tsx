import React from 'react';

export default function CouncilDependentModulesReviewCard() {
  const modules = [
    { title: 'Indicadores', text: 'Depende das entidades consolidadas do Conselho para gerar análises confiáveis.' },
    { title: 'Unidades', text: 'Mantém o vínculo entre responsabilidades, líderes e acompanhamento local.' },
    { title: 'Membros', text: 'Compartilha informações de pessoas e vínculos de liderança.' },
    { title: 'Frequência e relatórios', text: 'Utiliza dados consolidados sem alterar o armazenamento atual.' },
  ];

  return (
    <section className="rounded-xl border p-4 space-y-3">
      <h2 className="text-lg font-semibold">Revisão dos módulos dependentes do Conselho</h2>
      <p className="text-sm text-on-surface-variant">
        Avaliação dos módulos que possuem relação com o Conselho antes de uma futura evolução de arquitetura.
      </p>
      <div className="space-y-2">
        {modules.map((module) => (
          <div key={module.title}>
            <h3 className="font-medium">{module.title}</h3>
            <p className="text-sm">{module.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
