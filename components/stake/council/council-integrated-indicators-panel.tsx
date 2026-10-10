import { MaterialSymbol } from "@/components/design-system";

export default function CouncilIntegratedIndicatorsPanel() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-3">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="analytics" size={24} />
        <h2 className="text-lg font-semibold">Responsabilidades e indicadores</h2>
      </div>
      <p className="text-sm text-on-surface-variant">
        Visualização integrada das responsabilidades do Conselho, unidades acompanhadas e indicadores relacionados.
      </p>
      <div className="grid gap-3">
        <div className="rounded-xl bg-surface-container p-3">
          <strong className="text-sm">Responsabilidade</strong>
          <p className="text-sm text-on-surface-variant">Relacionada ao membro do Conselho e sua mordomia.</p>
        </div>
        <div className="rounded-xl bg-surface-container p-3">
          <strong className="text-sm">Indicadores relacionados</strong>
          <p className="text-sm text-on-surface-variant">Preparado para integração com VA e RT.</p>
        </div>
      </div>
    </section>
  );
}
