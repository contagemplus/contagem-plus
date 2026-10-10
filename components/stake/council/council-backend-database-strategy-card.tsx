import React from 'react';

export function CouncilBackendDatabaseStrategyCard() {
  const layers = [
    ['Backend / Serviços', 'Regras de negócio e comunicação com os dados'],
    ['Banco de dados', 'Entidades, relacionamentos e histórico persistente'],
    ['Autenticação', 'Usuários, perfis e permissões'],
    ['Sincronização', 'Evolução entre dados locais e ambiente online'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Estratégia de backend e banco de dados</h2>
      <p className="mt-2 text-sm">
        Planejamento técnico para a futura arquitetura de produção do Conselho.
      </p>
      <div className="mt-4 space-y-3">
        {layers.map(([title, description]) => (
          <div key={title}>
            <h3 className="font-medium">{title}</h3>
            <p className="text-sm">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
