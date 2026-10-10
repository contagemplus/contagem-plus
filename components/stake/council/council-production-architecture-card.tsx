import { MaterialSymbol } from '@/components/design-system';

export default function CouncilProductionArchitectureCard() {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface p-5 space-y-3">
      <div className="flex items-center gap-2">
        <MaterialSymbol name="database" size={22} />
        <h2 className="font-bold">Preparação da arquitetura de produção</h2>
      </div>
      <p className="text-sm text-on-surface-variant">
        Organização preparada para evoluir de dados locais para uma estrutura com usuários,
        permissões e dados sincronizados.
      </p>
      <div className="grid gap-2 text-sm">
        <div>Estaca → Unidades → Lideranças → Responsabilidades → Registros</div>
        <div>Dados organizados para futura sincronização e múltiplos usuários.</div>
      </div>
    </section>
  );
}
