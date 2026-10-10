import React from 'react';

export default function CouncilAuthPermissionArchitectureCard() {
  const profiles = [
    'Presidência da Estaca',
    'Conselheiros e Secretários',
    'Membros do Sumo Conselho',
    'Lideranças de unidade',
  ];

  return (
    <section className="rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Arquitetura de autenticação e permissões</h2>
      <p className="mt-2 text-sm">
        Estrutura futura para relacionar usuários, perfis e escopos de acesso.
      </p>
      <ul className="mt-3 list-disc pl-5 text-sm">
        {profiles.map((profile) => <li key={profile}>{profile}</li>)}
      </ul>
    </section>
  );
}
