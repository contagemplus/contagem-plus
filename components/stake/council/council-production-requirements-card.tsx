'use client';

import { MaterialSymbol } from '@/components/design-system';

export default function CouncilProductionRequirementsCard() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="checklist" size={24} />
        <h2 className="text-lg font-bold">Requisitos da versão de produção</h2>
      </div>

      <p className="text-sm text-on-surface-variant">
        Consolidação dos requisitos identificados para uma futura evolução do módulo Conselho.
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl bg-surface-container p-4">
          <h3 className="font-semibold">Funcionalidades essenciais</h3>
          <p className="text-sm">Liderança, responsabilidades, reuniões, conferências, indicadores e histórico.</p>
        </div>

        <div className="rounded-xl bg-surface-container p-4">
          <h3 className="font-semibold">Usuários e permissões</h3>
          <p className="text-sm">Acesso organizado conforme a função e responsabilidade do líder.</p>
        </div>

        <div className="rounded-xl bg-surface-container p-4">
          <h3 className="font-semibold">Dados e histórico</h3>
          <p className="text-sm">Preservação dos registros e evolução segura das estruturas existentes.</p>
        </div>

        <div className="rounded-xl bg-surface-container p-4">
          <h3 className="font-semibold">Arquitetura futura</h3>
          <p className="text-sm">Base preparada para múltiplas unidades e armazenamento persistente.</p>
        </div>
      </div>
    </section>
  );
}
