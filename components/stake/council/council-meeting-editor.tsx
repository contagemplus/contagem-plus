import { MaterialSymbol } from '@/components/design-system';

export function CouncilMeetingEditor() {
  return (
    <section className="rounded-xl border p-4 space-y-3">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="edit_note" />
        <h2 className="font-semibold">Editar reunião do Conselho</h2>
      </div>
      <p className="text-sm opacity-70">
        Registre as informações da reunião. Campos não preenchidos não serão exibidos na visualização.
      </p>
    </section>
  );
}
