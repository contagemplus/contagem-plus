import { MaterialSymbol } from '@/components/design-system';

export default function CouncilProductionImplementationPlanCard() {
  const steps = [
    '1. Preparação do banco de dados e estrutura das entidades',
    '2. Implementação de usuários e permissões',
    '3. Camada de adaptação dos dados atuais',
    '4. Migração gradual e validação do histórico',
    '5. Sincronização e evolução contínua',
  ];

  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="account_tree" size={24} />
        <div>
          <h2 className="font-bold text-lg">Plano de implementação da arquitetura de produção</h2>
          <p className="text-sm text-on-surface-variant">
            Sequência recomendada para evoluir o Conselho para uma arquitetura multiusuário.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {steps.map((step) => (
          <div key={step} className="rounded-xl bg-surface-container p-3 text-sm">
            {step}
          </div>
        ))}
      </div>
    </section>
  );
}
