import { MaterialSymbol } from '@/components/design-system';

export function StakeConferenceModuleReviewCard() {
  const items = [
    'Informações gerais da conferência',
    'Sessões e programação',
    'Participantes e discursos',
    'Organização e transmissão',
    'Participação e histórico',
    'Materiais institucionais',
  ];

  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-3">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="fact_check" />
        <h2 className="font-semibold">Estrutura da Conferência</h2>
      </div>
      <p className="text-sm text-on-surface-variant">
        Visão dos principais blocos de informação da conferência para facilitar a consulta dos líderes.
      </p>
      <div className="grid gap-2">
        {items.map((item) => (
          <div key={item} className="text-sm rounded-xl bg-surface-container p-3">
            {item}
          </div>
        ))}
      </div>
    </section>
  );
}
