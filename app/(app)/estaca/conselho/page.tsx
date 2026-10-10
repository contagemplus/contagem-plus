import CouncilMigrationTestStrategyCard from '@/components/stake/council/council-migration-test-strategy-card';
import CouncilModuleMigrationOrderCard from '@/components/stake/council/council-module-migration-order-card';
import { MaterialSymbol } from '@/components/design-system';
import CouncilOverviewCard from '@/components/stake/council/council-overview-card';
import CouncilResponsibilitiesOverviewCard from '@/components/stake/council/council-responsibilities-overview-card';
import CouncilMembersListCard from '@/components/stake/council/council-members-list-card';
import CouncilResponsibilityBaseManager from '@/components/stake/council/council-responsibility-base-manager';
import { CouncilGuideOverviewCard } from '@/components/stake/council/council-guide-overview-card';
import UnitFollowUpHistoryCard from '@/components/stake/management/unit-follow-up-history-card';
import CouncilProductionRoadmapCard from '@/components/stake/council/council-production-roadmap-card';
import CouncilFinalScopeReviewCard from '@/components/stake/council/council-final-scope-review-card';
import Link from 'next/link';
import StakeConferenceManagementPanel from '@/components/stake/conferences/stake-conference-management-panel';
import CouncilSimplificationSummaryCard from '@/components/stake/council/council-simplification-summary-card';
import CouncilNavigationReviewCard from '@/components/stake/council/council-navigation-review-card';
import CouncilAccessProfileCard from '@/components/stake/council/council-access-profile-card';
import StakeScopeOrganizationCard from '@/components/stake/management/stake-scope-organization-card';
import CouncilProductionReadinessCard from '@/components/stake/council/council-production-readiness-card';
import CouncilProductionArchitectureCard from '@/components/stake/council/council-production-architecture-card';
import CouncilDataModelArchitectureCard from '@/components/stake/council/council-data-model-architecture-card';
import CouncilMigrationMappingCard from '@/components/stake/council/council-migration-mapping-card';
import CouncilDataInventoryCard from '@/components/stake/council/council-data-inventory-card';
import CouncilEntityFieldsDefinitionCard from '@/components/stake/council/council-entity-fields-definition-card';
import CouncilDataIntegrityRulesCard from '@/components/stake/council/council-data-integrity-rules-card';
import CouncilMigrationCompatibilityCard from '@/components/stake/council/council-migration-compatibility-card';
import CouncilProductionImplementationPlanCard from '@/components/stake/council/council-production-implementation-plan-card';
import CouncilFinalReadinessAuditCard from '@/components/stake/council/council-final-readiness-audit-card';
import CouncilProductionRequirementsCard from '@/components/stake/council/council-production-requirements-card';
import CouncilAuthPermissionArchitectureCard from '@/components/stake/council/council-auth-permission-architecture-card';
import { CouncilAuditHistoryArchitectureCard } from '@/components/stake/council/council-audit-history-architecture-card';
import CouncilDependentModulesReviewCard from '@/components/stake/council/council-dependent-modules-review-card';
import CouncilMigrationRollbackPlanCard from '@/components/stake/council/council-migration-rollback-plan-card';

export default function ConselhoPage() {
  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="space-y-2">
        <Link href="/estaca" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          <MaterialSymbol name="arrow_back" size={18} /> Voltar para Estaca
        </Link>
        <h1 className="text-2xl font-bold text-management">Conselho</h1>
        <p className="text-sm text-on-surface-variant">
          Espaço para apoiar os líderes da Estaca em suas responsabilidades, mordomias e acompanhamento das unidades.
        </p>
      </header>

      <CouncilOverviewCard />

      <CouncilSimplificationSummaryCard />
      <CouncilNavigationReviewCard />
      <CouncilAccessProfileCard />
      <StakeScopeOrganizationCard />
      <CouncilProductionReadinessCard />
      <CouncilProductionArchitectureCard />
      <CouncilDataModelArchitectureCard />
      <CouncilMigrationMappingCard />
      <CouncilDataInventoryCard />
      <CouncilEntityFieldsDefinitionCard />
      <CouncilDataIntegrityRulesCard />
      <CouncilMigrationCompatibilityCard />
      <CouncilProductionImplementationPlanCard />
      <CouncilFinalReadinessAuditCard />
      <CouncilProductionRequirementsCard />
      <CouncilAuthPermissionArchitectureCard />
      <CouncilAuditHistoryArchitectureCard />
      <CouncilProductionRoadmapCard />
      <CouncilDependentModulesReviewCard />
      <CouncilModuleMigrationOrderCard />
      <CouncilMigrationRollbackPlanCard />
      <CouncilFinalScopeReviewCard />

      <CouncilResponsibilitiesOverviewCard />

      <CouncilMembersListCard />
      <CouncilResponsibilityBaseManager />
      <CouncilGuideOverviewCard />
      <UnitFollowUpHistoryCard />
      <Link href="/estaca/conselho/conferencias"><StakeConferenceManagementPanel /></Link>
    </div>
  );
}
