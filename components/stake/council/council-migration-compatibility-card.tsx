import { MaterialSymbol } from '@/components/design-system';

export default function CouncilMigrationCompatibilityCard() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="sync" size={24} />
        <h2 className="text-lg font-semibold text-management">
          Estratégia de migração e compatibilidade dos dados
        </h2>
      </div>

      <p className="text-sm text-on-surface-variant">
        Preparação para evoluir o armazenamento atual do Conselho para uma
        arquitetura de produção, preservando informações existentes.
      </p>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl bg-surface-container p-4">
          <h3 className="font-semibold">Dados atuais</h3>
          <p className="text-sm mt-1">Estruturas existentes no aplicativo e armazenamento local.</p>
        </div>
        <div className="rounded-xl bg-surface-container p-4">
          <h3 className="font-semibold">Camada de compatibilidade</h3>
          <p className="text-sm mt-1">Adaptação gradual dos formatos sem interromper o uso.</p>
        </div>
        <div className="rounded-xl bg-surface-container p-4">
          <h3 className="font-semibold">Modelo futuro</h3>
          <p className="text-sm mt-1">Preparação para banco de dados, usuários e histórico.</p>
        </div>
      </div>
    </section>
  );
}
