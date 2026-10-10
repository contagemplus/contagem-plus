import Link from "next/link";
import { MaterialSymbol } from "@/components/design-system";

export default function HistoricoUnidadesPage() {
  return (
    <div className="space-y-6">
      <Link href="/estaca/conselho" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
        <MaterialSymbol name="arrow_back" size={18} /> Voltar para Conselho
      </Link>

      <header>
        <h1 className="text-2xl font-bold text-management">Histórico de acompanhamento</h1>
        <p className="text-sm text-on-surface-variant">
          Memória institucional do Conselho da Estaca sobre o acompanhamento das unidades.
        </p>
      </header>

      <section className="rounded-2xl border border-outline-variant bg-surface p-5">
        <h2 className="font-semibold">Registros</h2>
        <p className="mt-2 text-sm text-on-surface-variant">
          Estrutura preparada para registrar unidade, data, participantes, assuntos tratados e observações.
        </p>
      </section>
    </div>
  );
}
