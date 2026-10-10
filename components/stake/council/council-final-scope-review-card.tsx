import React from 'react';

export default function CouncilFinalScopeReviewCard() {
  const items = [
    {
      title: 'O que existe hoje',
      text: 'Funcionalidades atuais desenvolvidas e validadas utilizando o armazenamento local.',
    },
    {
      title: 'O que será migrado futuramente',
      text: 'Dados, usuários, permissões e registros conforme a estratégia de produção.',
    },
    {
      title: 'O que ainda precisa ser desenvolvido',
      text: 'Infraestrutura de produção, backend, banco e serviços de sincronização.',
    },
    {
      title: 'O que não deve ser alterado agora',
      text: 'O funcionamento atual, testes locais e armazenamento baseado em localStorage.',
    },
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Revisão final de escopo antes da migração</h2>
      <p className="mt-2 text-sm">
        Consolidação dos limites entre a versão atual e uma futura versão de produção.
      </p>
      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <div key={item.title}>
            <h3 className="font-medium">{item.title}</h3>
            <p className="text-sm">{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
