import { MaterialSymbol } from '@/components/design-system';

const fields = [
  'Tema da conferência',
  'Escritura tema',
  'Autoridade visitante',
  'Presidente da reunião',
  'Informações gerais',
];

export default function StakeConferenceEditorPanel() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="edit_calendar" size={24} />
        <div>
          <h2 className="text-lg font-semibold">Editar Conferência da Estaca</h2>
          <p className="text-sm text-on-surface-variant">
            Cadastro das informações principais da conferência.
          </p>
        </div>
      </div>
      <div className="grid gap-3">
        {fields.map((field) => (
          <div key={field} className="rounded-xl border border-outline-variant p-3">
            <span className="text-sm">{field}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
