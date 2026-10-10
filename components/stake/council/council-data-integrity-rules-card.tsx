import { MaterialSymbol } from '@/components/design-system';

export default function CouncilDataIntegrityRulesCard() {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="account_tree" size={24} />
        <div>
          <h2 className="font-semibold text-lg text-management">
            Regras de relacionamento e integridade dos dados
          </h2>
          <p className="text-sm text-on-surface-variant">
            Preparação do modelo futuro do Conselho antes de uma migração para banco de dados.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {[
          ['Estaca → Unidades', 'Uma Estaca pode possuir várias unidades relacionadas.'],
          ['Unidade → Líderes', 'As lideranças devem permanecer vinculadas ao histórico da unidade.'],
          ['Líder → Responsabilidades', 'Uma pessoa pode possuir responsabilidades conforme sua atuação.'],
          ['Registros → Histórico', 'Reuniões e conferências devem preservar registros antigos.'],
        ].map(([title, text]) => (
          <div key={title} className="rounded-lg bg-surface-container p-3">
            <h3 className="font-medium">{title}</h3>
            <p className="text-sm text-on-surface-variant">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
