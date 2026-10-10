import { MaterialSymbol } from "@/components/design-system";

type Props = {
  sessionTitle?: string;
};

export function StakeConferenceContentPanel({ sessionTitle = "Sessão da Conferência" }: Props) {
  return (
    <section className="rounded-2xl border p-4 space-y-3">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="record_voice_over" />
        <h2 className="font-semibold">Participantes e discursos</h2>
      </div>

      <p className="text-sm opacity-70">
        Registre oradores, mensagens, orações e informações da sessão.
        Este espaço é destinado ao histórico da conferência.
      </p>

      <div className="rounded-xl border p-3">
        <p className="font-medium">{sessionTitle}</p>
        <p className="text-sm opacity-70">
          Oradores, temas e participações serão apresentados aqui.
        </p>
      </div>
    </section>
  );
}
