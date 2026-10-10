import React from 'react';

export function FrequencyCodeChangeExecutionCard() {
  const steps = [
    {
      title: 'Localização do código',
      text: 'Aplicar a alteração somente no arquivo responsável pelo comportamento identificado.',
    },
    {
      title: 'Alteração controlada',
      text: 'Modificar a lógica necessária preservando regras de frequência e armazenamento atual.',
    },
    {
      title: 'Teste do fluxo',
      text: 'Executar validação do lançamento, histórico e consolidações relacionadas.',
    },
    {
      title: 'Revisão',
      text: 'Confirmar ausência de regressões antes de seguir para novas melhorias.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Alteração de código do módulo Frequência
      </h2>
      <p className="mt-2 text-sm">
        Controle da primeira alteração funcional aplicada ao módulo.
      </p>
      <div className="mt-4 space-y-3">
        {steps.map((step) => (
          <div key={step.title}>
            <h3 className="font-medium">{step.title}</h3>
            <p className="text-sm">{step.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
