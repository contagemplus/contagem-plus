import { MaterialSymbol } from '@/components/design-system';

export function CouncilMemberManagementPanel() {
  return (
    <section className="rounded-3xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="manage_accounts" size={26} className="text-management" />
        <h2 className="text-lg font-semibold text-management">Gerenciar membros do Conselho</h2>
      </div>
      <p className="text-sm text-on-surface-variant">
        Área preparada para a Presidência da Estaca e Secretários manterem os dados dos membros
        do Conselho, suas responsabilidades, mordomias e organizações relacionadas.
      </p>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl bg-surface-container p-4">
          <span className="text-sm font-semibold">Dados do membro</span>
          <p className="mt-1 text-sm text-on-surface-variant">Nome, contato e unidade de origem.</p>
        </div>
        <div className="rounded-2xl bg-surface-container p-4">
          <span className="text-sm font-semibold">Responsabilidades</span>
          <p className="mt-1 text-sm text-on-surface-variant">Mordomias, organizações e unidades acompanhadas.</p>
        </div>
        <div className="rounded-2xl bg-surface-container p-4">
          <span className="text-sm font-semibold">Histórico</span>
          <p className="mt-1 text-sm text-on-surface-variant">Registro das alterações realizadas.</p>
        </div>
      </div>
    </section>
  );
}
