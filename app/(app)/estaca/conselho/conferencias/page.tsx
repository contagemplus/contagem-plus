import { BackButton } from '@/components/design-system';
import StakeConferenceTransmissionManagementPanel from '@/components/stake/conferences/stake-conference-transmission-management-panel';
import StakeConferenceManagementPanel from '@/components/stake/conferences/stake-conference-management-panel';
import StakeConferenceAttendanceManagementPanel from '@/components/stake/conferences/stake-conference-attendance-management-panel';
import { StakeConferenceConsolidatedView } from '@/components/stake/conferences/stake-conference-consolidated-view';
import { StakeConferenceModuleReviewCard } from '@/components/stake/conferences/stake-conference-module-review-card';
import { CouncilModuleAuditSummaryCard } from '@/components/stake/council/council-module-audit-summary-card';

export default function ConferenciasPage() {
  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />
        <header>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-management">
            Conferências da Estaca
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-on-surface-variant font-medium">
            Organização, participação e histórico das conferências da Estaca.
          </p>
        </header>
      </div>
      <StakeConferenceConsolidatedView />
      <StakeConferenceModuleReviewCard />
      <CouncilModuleAuditSummaryCard />
      <StakeConferenceManagementPanel />
      <StakeConferenceAttendanceManagementPanel />
      <StakeConferenceTransmissionManagementPanel />
    </div>
  );
}
