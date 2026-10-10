export function SumoGuideSummaryCard({
  responsibilities = [],
}: {
  responsibilities?: { type?: string }[];
}) {
  const counts = {
    mordomias: responsibilities.filter((r) => r.type === 'MORDOMIA').length,
    va: responsibilities.filter((r) => r.type === 'VA').length,
    rt: responsibilities.filter((r) => r.type === 'RT').length,
    geral: responsibilities.filter((r) => r.type === 'GERAL').length,
  };

  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">📘 Resumo do Guia de Atuação</h3>
      <div className="mt-3 grid gap-2 text-sm">
        <div>📌 Mordomias: {counts.mordomias}</div>
        <div>📊 Visão da Área: {counts.va}</div>
        <div>📋 Relatório Trimestral: {counts.rt}</div>
        <div>📖 Orientações Gerais: {counts.geral}</div>
      </div>
    </section>
  );
}
