import React from 'react';

export function FrequencyFirstImprovementImplementationCard() {
  const steps = [
    {
      title: 'Preparação',
      text: 'Confirmar o comportamento atual antes da alteração.',
    },
    {
      title: 'Implementação incremental',
      text: 'Aplicar a melhoria mantendo regras e armazenamento atuais.',
    },
    {
      title: 'Validação',
      text: 'Executar testes do fluxo de frequência e verificar regressões.',
    },
    {
      title: 'Conclusão',
      text: 'Registrar resultado e preparar próxima evolução.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Implementação da primeira melhoria funcional — Frequência
      </h2>
      <p className="mt-2 text-sm">
        Controle do ciclo inicial de alteração funcional do módulo.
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
