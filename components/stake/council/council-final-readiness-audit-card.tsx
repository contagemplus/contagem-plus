import { MaterialSymbol } from '@/components/design-system';

export default function CouncilFinalReadinessAuditCard() {
  const items = [
    {
      title: 'Funcionalidades',
      description: 'Verificar se responsabilidades, reuniões, conferências, indicadores e registros atendem aos fluxos definidos.',
    },
    {
      title: 'Dados',
      description: 'Revisar informações duplicadas, campos necessários e estruturas preparadas para evolução futura.',
    },
    {
      title: 'Experiência',
      description: 'Validar navegação, linguagem e facilidade de uso para cada perfil de liderança.',
    },
    {
      title: 'Arquitetura',
      description: 'Confirmar que o módulo está preparado para uma futura evolução para produção.',
    },
  ];

  return (
    <section className="rounded-2xl border bg-white p-5 space-y-4">
      <div className="flex items-start gap-3">
        <MaterialSymbol name="fact_check" size={24} />
        <div>
          <h2 className="font-bold text-lg">Auditoria final do Conselho</h2>
          <p className="text-sm text-on-surface-variant">
            Lista de verificação antes da evolução para uma arquitetura de produção.
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.title} className="rounded-xl border p-3">
            <h3 className="font-semibold">{item.title}</h3>
            <p className="text-sm text-on-surface-variant">{item.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
