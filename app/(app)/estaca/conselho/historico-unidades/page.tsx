import { BackButton } from "@/components/design-system";

export default function HistoricoUnidadesPage() {
  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />
        <header>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-management">
            Histórico de acompanhamento
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-on-surface-variant font-medium">
            Memória institucional do Conselho da Estaca sobre o acompanhamento das unidades.
          </p>
        </header>
      </div>

      <section className="rounded-2xl border border-outline-variant bg-surface p-5">
        <h2 className="font-semibold">Registros</h2>
        <p className="mt-2 text-sm text-on-surface-variant">
          Estrutura preparada para registrar unidade, data, participantes, assuntos tratados e observações.
        </p>
      </section>
    </div>
  );
}
