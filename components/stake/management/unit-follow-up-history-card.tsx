import Link from "next/link";
import { MaterialSymbol } from "@/components/design-system";

export default function UnitFollowUpHistoryCard() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-3">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="history" size={24} />
        <h2 className="text-lg font-semibold">Histórico de acompanhamento</h2>
      </div>
      <p className="text-sm text-on-surface-variant">
        Registro institucional de visitas, conversas com líderes e informações importantes das unidades.
      </p>
      <Link href="/estaca/conselho/historico-unidades" className="text-sm font-semibold text-primary">
        Acessar histórico
      </Link>
    </section>
  );
}
