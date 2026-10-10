import { MaterialSymbol } from '@/components/design-system';

export function StakeConferenceProgramEditorPanel() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="event_note" size={24} />
        <div>
          <h2 className="text-lg font-semibold">Programação da Conferência</h2>
          <p className="text-sm text-on-surface-variant">
            Organização das sessões, participantes e informações públicas da conferência.
          </p>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        <p>• Sessões da conferência</p>
        <p>• Horários e locais</p>
        <p>• Participantes, orações e discursos</p>
        <p>• Informações de transmissão</p>
      </div>
    </section>
  );
}
