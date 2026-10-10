import React from 'react';

export function CouncilProductionTechnicalArchitectureCard() {
  const layers = [
    ['Frontend', 'Interface do aplicativo e experiência dos líderes'],
    ['Camada de serviços/API', 'Regras de negócio e comunicação dos dados'],
    ['Banco de dados', 'Persistência das entidades e histórico'],
    ['Autenticação e permissões', 'Controle de acesso conforme função'],
    ['Armazenamento', 'Arquivos e materiais institucionais'],
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Arquitetura técnica da versão de produção</h2>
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
