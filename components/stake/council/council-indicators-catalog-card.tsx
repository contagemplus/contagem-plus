import { MaterialSymbol } from '@/components/design-system';

export function CouncilIndicatorsCatalogCard() {
  return (
    <section className="rounded-2xl border p-4">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="analytics" />
        <h2 className="font-semibold">Indicadores relacionados</h2>
      </div>
      <p className="mt-2 text-sm opacity-70">
        Consulte os indicadores da Visão da Área e do Relatório Trimestral
        relacionados às responsabilidades do Conselho.
      </p>
    </section>
  );
}
