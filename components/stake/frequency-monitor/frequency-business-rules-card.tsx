import React from 'react';

export function FrequencyBusinessRulesCard() {
  const rules = [
    {
      title: 'Registro de frequência',
      text: 'Preservar o fluxo atual de lançamento e validação dos registros.',
    },
    {
      title: 'Participação e visitantes',
      text: 'Manter as regras existentes de contabilização e identificação.',
    },
    {
      title: 'Histórico',
      text: 'Garantir continuidade dos registros armazenados atualmente.',
    },
    {
      title: 'Consolidação de dados',
      text: 'Validar impactos em indicadores e relatórios relacionados.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Regras de negócio do módulo Frequência
      </h2>
      <p className="mt-2 text-sm">
        Documentação das regras que devem ser preservadas antes das alterações.
      </p>

      <div className="mt-4 space-y-3">
        {rules.map((rule) => (
          <div key={rule.title}>
            <h3 className="font-medium">{rule.title}</h3>
            <p className="text-sm">{rule.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
