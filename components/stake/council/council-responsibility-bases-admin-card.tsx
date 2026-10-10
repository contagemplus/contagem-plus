import { MaterialSymbol } from '@/components/design-system';

const bases = [
  { title: 'Mordomias', description: 'Cadastre e organize as áreas de responsabilidade dos líderes.' , icon:'assignment_ind'},
  { title: 'Organizações', description: 'Gerencie as organizações relacionadas às responsabilidades.' , icon:'groups'},
  { title: 'Visão da Área', description: 'Informações de referência dos indicadores da área.' , icon:'insights'},
  { title: 'Relatório Trimestral', description: 'Referências relacionadas aos relatórios da Igreja.' , icon:'description'},
];

export default function CouncilResponsibilityBasesAdminCard() {
  return (
    <section className="rounded-3xl border border-outline-variant bg-surface p-5 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-management">Bases de responsabilidades</h2>
        <p className="text-sm text-on-surface-variant">
          Cadastros utilizados pelo Conselho para organizar responsabilidades e mordomias.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {bases.map((item) => (
          <div key={item.title} className="rounded-2xl bg-surface-container p-4 flex gap-3">
            <MaterialSymbol name={item.icon} size={24} />
            <div>
              <h3 className="font-semibold">{item.title}</h3>
              <p className="text-sm text-on-surface-variant">{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
