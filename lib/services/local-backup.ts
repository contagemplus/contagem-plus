import { db } from '../storage';
import { auditReferentialIntegrity, type ReferentialIntegrityReport } from '../storage/validation';
import { SacramentalMinutesService, WelcomeMemberTemplatesService } from './sacramental-minutes';
import { getStakeIndicatorSettings } from './stake-system-settings';
import type {
  AttendanceRecord,
  AttendanceSession,
  Member,
  SacramentalMeetingRecord,
  Stake,
  StakeIndicatorSettings,
  Unit,
  UnitCalling,
  UnitFamily,
  UnitGroup,
  UnitProfile,
  WelcomeMemberTemplates,
} from '../types';

export const BACKUP_SCHEMA_VERSION = 2;
export const MAX_BACKUP_IMPORT_BYTES = 10 * 1024 * 1024;

export interface StakeUnifiedBackupPayload {
  schemaVersion: number;
  storageVersion: number;
  exportedAt: string;
  stake?: Stake;
  indicatorSettings: StakeIndicatorSettings;
  units: Unit[];
  groups: UnitGroup[];
  unitProfiles: UnitProfile[];
  members: Member[];
  families: UnitFamily[];
  unitCallings: UnitCalling[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  sacramentalMinutes: SacramentalMeetingRecord[];
  welcomeTemplates: Record<string, WelcomeMemberTemplates>;
  integritySummary: ReferentialIntegrityReport;
}

/**
 * Gera backup operacional unificado da Estaca (inclui atas, modelos, registros e famílias).
 * Omite explicitamente contas/usuários/convites/tokens para não exportar hashes nem credenciais locais.
 */
export function buildStakeUnifiedBackup(stakeId: string): StakeUnifiedBackupPayload {
  const raw = db.getRawData();
  const units = db.getUnitsByStake(stakeId);
  const unitIds = new Set(units.map((u) => u.id));

  const groups = (raw.groups || []).filter((g) => unitIds.has(g.responsibleUnitId));
  const unitProfiles = (raw.unitProfiles || []).filter((p) => unitIds.has(p.unitId));
  const members = db.getMembers().filter((m) => unitIds.has(m.unitId));
  const families = (raw.families || []).filter((f) => unitIds.has(f.unitId));
  const unitCallings = (raw.unitCallings || []).filter((c) => unitIds.has(c.unitId));
  const sessions = units.flatMap((u) => db.getAllSessionsForUnit(u.id));
  const sessionIds = new Set(sessions.map((s) => s.id));
  const records = (raw.records || []).filter((r) => sessionIds.has(r.sessionId));
  const sacramentalMinutes = units.flatMap((u) => SacramentalMinutesService.getAll(u.id));
  const welcomeTemplates = WelcomeMemberTemplatesService.getAllForUnits(unitIds);

  const integritySummary = auditReferentialIntegrity({
    units,
    groups,
    members,
    sessions,
    records,
  });

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    storageVersion: raw._version ?? 0,
    exportedAt: new Date().toISOString(),
    stake: db.getStake(stakeId),
    indicatorSettings: getStakeIndicatorSettings(stakeId),
    units,
    groups,
    unitProfiles,
    members,
    families,
    unitCallings,
    sessions,
    records,
    sacramentalMinutes,
    welcomeTemplates,
    integritySummary,
  };
}

/**
 * Valida tamanho, formato JSON e coleções obrigatórias de um arquivo de backup antes de qualquer uso.
 */
export function validateUnifiedBackupPayload(rawJson: string): {
  valid: boolean;
  errors: string[];
  schemaVersion?: number;
} {
  if (typeof rawJson !== 'string') {
    return { valid: false, errors: ['Conteúdo de backup inválido.'] };
  }
  const byteLength =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(rawJson).byteLength
      : rawJson.length;
  if (byteLength > MAX_BACKUP_IMPORT_BYTES) {
    return {
      valid: false,
      errors: ['Arquivo de backup excede o limite máximo permitido (10 MB).'],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, errors: ['JSON de backup malformado.'] };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, errors: ['Estrutura raiz do backup deve ser um objeto JSON.'] };
  }

  const obj = parsed as Record<string, unknown>;
  const errors: string[] = [];

  if (typeof obj.schemaVersion !== 'number' || !Number.isInteger(obj.schemaVersion) || obj.schemaVersion < 1) {
    errors.push('Versão de esquema (schemaVersion) ausente ou inválida.');
  }

  for (const field of ['units', 'members', 'sessions', 'records'] as const) {
    if (!Array.isArray(obj[field])) {
      errors.push(`Coleção obrigatória "${field}" ausente ou inválida.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    schemaVersion: typeof obj.schemaVersion === 'number' ? obj.schemaVersion : undefined,
  };
}
