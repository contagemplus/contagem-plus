import { MaterialSymbol } from '@/components/design-system';

export default function CouncilDataConfigurationReviewCard() {
  return (
    <section className="rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="database" />
        <h2 className="font-semibold">Organização das informações</h2>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Revisão dos dados utilizados pelo Conselho para manter informações
        claras, necessárias e sem duplicidade.
      </p>
      <div className="mt-4 grid gap-3">
        <div><strong>Responsabilidades:</strong> líderes, mordomias e unidades relacionadas.</div>
        <div><strong>Orientações:</strong> conteúdos do Guia de Atuação.</div>
        <div><strong>Registros:</strong> reuniões, conferências e históricos.</div>
        <div><strong>Indicadores:</strong> informações de acompanhamento.</div>
      </div>
    </section>
  );
}
