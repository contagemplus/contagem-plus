import React from 'react';

export function FrequencyFunctionalTestCard() {
  const tests = [
    {
      title: 'Lançamento de frequência',
      text: 'Validar criação e salvamento do registro mantendo as regras atuais.',
    },
    {
      title: 'Visitantes e participantes',
      text: 'Confirmar contabilização e identificação sem alterar o comportamento esperado.',
    },
    {
      title: 'Histórico',
      text: 'Verificar consulta dos registros existentes após a alteração.',
    },
    {
      title: 'Consolidação',
      text: 'Confirmar impacto nos dados e indicadores relacionados.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">
        Teste funcional da melhoria Frequência
      </h2>
      <p className="mt-2 text-sm">
        Validação do primeiro ciclo de melhoria do módulo Frequência.
      </p>
      <div className="mt-4 space-y-3">
        {tests.map((test) => (
          <div key={test.title}>
            <h3 className="font-medium">{test.title}</h3>
            <p className="text-sm">{test.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
