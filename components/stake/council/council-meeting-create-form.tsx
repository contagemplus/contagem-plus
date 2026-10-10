import { MaterialSymbol } from "@/components/design-system";

type Props = {
  canEdit?: boolean;
};

export function CouncilMeetingCreateForm({ canEdit = false }: Props) {
  if (!canEdit) {
    return null;
  }

  return (
    <section className="rounded-xl border p-4 space-y-4">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="event_note" />
        <h2 className="font-semibold">Nova reunião do Conselho</h2>
      </div>

      <p className="text-sm text-muted-foreground">
        Registre as informações principais da reunião. Os campos preenchidos
        aparecerão posteriormente no resumo da ata.
      </p>

      <div className="grid gap-3">
        <input className="rounded border p-3" placeholder="Data da reunião" />
        <input className="rounded border p-3" placeholder="Horário" />
        <input className="rounded border p-3" placeholder="Local ou link da reunião" />
        <input className="rounded border p-3" placeholder="Quem presidiu a reunião" />
        <input className="rounded border p-3" placeholder="Quem dirigiu a reunião" />
        <input className="rounded border p-3" placeholder="Primeira oração" />
        <textarea className="rounded border p-3" placeholder="Mensagem espiritual e quem compartilhou" />
        <textarea className="rounded border p-3" placeholder="Assuntos da reunião" />
        <textarea className="rounded border p-3" placeholder="Informações da reunião" />
        <textarea className="rounded border p-3" placeholder="Encaminhamentos" />
        <input className="rounded border p-3" placeholder="Última oração" />
      </div>

      <button className="rounded bg-primary px-4 py-2 text-primary-foreground">
        Salvar reunião
      </button>
    </section>
  );
}
