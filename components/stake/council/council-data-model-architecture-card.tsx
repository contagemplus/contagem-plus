import { MaterialSymbol } from '@/components/design-system';

export default function CouncilDataModelArchitectureCard() {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface p-5 space-y-3">
      <div className="flex items-center gap-2">
        <MaterialSymbol name="account_tree" size={22} />
        <h2 className="font-bold">Modelo de dados futuro do Conselho</h2>
      </div>
      <p className="text-sm text-on-surface-variant">
        Estrutura conceitual preparada para uma futura evolução para banco de dados,
        usuários e sincronização entre unidades.
      </p>
      <div className="grid gap-2 text-sm">
        <div>Estaca → Unidades → Líderes → Responsabilidades</div>
        <div>Registros → Reuniões → Conferências → Histórico</div>
        <div>Indicadores relacionados às áreas de atuação.</div>
      </div>
    </section>
  );
}
