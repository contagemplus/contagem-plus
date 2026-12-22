import type { StakeUnifiedBackupPayload } from '@/lib/services/local-backup';
import type {
  MissionaryCoordinationAction,
  MissionaryCoordinationMeeting,
  MissionaryCoordinationStatus,
  StakeCouncilMeeting,
  StakeSpeakingProgram,
} from '@/lib/types';

export interface MigrationGuideOverrideInput {
  guideType: 'sumo' | 'missionary' | 'stewardships';
  content: Record<string, unknown>;
}

export interface MigrationBundleInput extends StakeUnifiedBackupPayload {
  guideOverrides?: MigrationGuideOverrideInput[];
  councilMeetings?: StakeCouncilMeeting[];
  speakingPrograms?: StakeSpeakingProgram[];
  missionaryStatus?: MissionaryCoordinationStatus[];
  missionaryMeetings?: MissionaryCoordinationMeeting[];
  missionaryActions?: MissionaryCoordinationAction[];
}

export interface SqlQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount?: number;
}

export interface SqlQueryable {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<SqlQueryResult<T>>;
}

export interface SqlExecutor extends SqlQueryable {
  transaction<T>(fn: (tx: SqlQueryable) => Promise<T>): Promise<T>;
}

export interface MigrationValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  strippedForbiddenKeys: string[];
  schemaVersion?: number;
}

export interface SanitizedMigrationBundle extends MigrationBundleInput {
  stake: {
    id: string;
    name: string;
    status: 'active' | 'inactive';
    createdAt: string;
    updatedAt: string;
  };
}

export interface MigrationReconciliationReport {
  matched: boolean;
  mismatches: string[];
  counts: Record<string, { source: number; target: number }>;
  totals: {
    totalPresent: { source: number; target: number };
    totalAbsent: { source: number; target: number };
    totalVisitors: { source: number; target: number };
    totalNoMeeting: { source: number; target: number };
    totalRosterSnapshotItems: { source: number; target: number };
  };
  sampleChecks: {
    memberNameSnapshotMatched: boolean;
    birthDateMatched: boolean;
    unitHistoryMatched: boolean;
    sacramentalContentMatched: boolean;
    zeroLegacyPasswordColumns: boolean;
  };
}

export interface MigrationRunResult {
  dryRun: boolean;
  validation: MigrationValidationReport;
  reconciliation: MigrationReconciliationReport;
  stakeUuid: string;
  idMaps: {
    units: Record<string, string>;
    groups: Record<string, string>;
    members: Record<string, string>;
    sessions: Record<string, string>;
  };
}

export interface MigrationCliOptions {
  inputPath: string;
  dryRun: boolean;
  targetRef?: string;
  confirmTarget?: string;
  reportPath?: string;
}

export interface MigrationAggregateReport {
  status: 'ok' | 'mismatch';
  dryRun: boolean;
  executedAt: string;
  targetRef: string;
  schemaVersion?: number;
  strippedForbiddenKeysCount: number;
  warningsCount: number;
  counts: Record<string, { source: number; target: number }>;
  totals: MigrationReconciliationReport['totals'];
  sampleChecks: MigrationReconciliationReport['sampleChecks'];
  mismatches: string[];
}

export class MigrationValidationError extends Error {
  readonly report: MigrationValidationReport;

  constructor(report: MigrationValidationReport) {
    super(`Validação pré-migração falhou: ${report.errors.join('; ')}`);
    this.name = 'MigrationValidationError';
    this.report = report;
  }
}

export class ReconciliationMismatchError extends Error {
  readonly report: MigrationReconciliationReport;

  constructor(report: MigrationReconciliationReport) {
    super(`Reconciliação falhou (rollback aplicado): ${report.mismatches.join('; ')}`);
    this.name = 'ReconciliationMismatchError';
    this.report = report;
  }
}
