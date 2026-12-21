import type { AttendanceRecord, AttendanceSession, Member, Unit, UnitGroup } from '../types';

export const CORRUPTED_DB_BACKUP_KEY = 'contagem_plus_data_v3__corrupted_backup';
export const CORRUPTED_ATAS_BACKUP_KEY = 'contagem_atas_sacramentais__corrupted_backup';

export interface SnapshotValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ReferentialIntegrityReport {
  orphanRecordSessionIds: string[];
  orphanRecordMemberIds: string[];
  orphanSessionUnitIds: string[];
  duplicateSessionScopes: string[];
  duplicateMemberIds: string[];
  orphanMemberGroupIds: string[];
  hasIssues: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function validateArrayOfObjects(
  raw: unknown,
  field: string,
  requireId: boolean,
  errors: string[]
): void {
  if (!Array.isArray(raw)) {
    errors.push(`Coleção "${field}" ausente ou inválida (esperado array).`);
    return;
  }
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!isPlainObject(item)) {
      errors.push(`Item inválido em "${field}[${i}]" (esperado objeto).`);
      return;
    }
    if (requireId && (typeof item.id !== 'string' || !item.id.trim())) {
      errors.push(`Identificador inválido em "${field}[${i}].id".`);
      return;
    }
  }
}

/**
 * Valida estruturalmente um snapshot de DbData antes de restauração/migração.
 * Não altera o objeto recebido nem descarta registros.
 */
export function validateDbDataSnapshot(input: unknown): SnapshotValidationResult {
  const errors: string[] = [];
  if (!isPlainObject(input)) {
    return { valid: false, errors: ['Snapshot deve ser um objeto JSON válido.'] };
  }

  validateArrayOfObjects(input.stakes, 'stakes', false, errors);
  validateArrayOfObjects(input.units, 'units', true, errors);
  validateArrayOfObjects(input.members, 'members', true, errors);
  validateArrayOfObjects(input.sessions, 'sessions', true, errors);
  validateArrayOfObjects(input.records, 'records', false, errors);

  return { valid: errors.length === 0, errors };
}

/**
 * Auditoria somente leitura de integridade referencial e duplicidade.
 * Retorna amostras deduplicadas (até 50 itens por categoria) sem modificar dados.
 */
export function auditReferentialIntegrity(data: {
  units: Unit[];
  groups: UnitGroup[];
  members: Member[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
}): ReferentialIntegrityReport {
  const unitIds = new Set(data.units.map((u) => u.id));
  const groupIds = new Set(data.groups.map((g) => g.id));
  const sessionIds = new Set(data.sessions.map((s) => s.id));
  const memberIds = new Set<string>();
  const duplicateMemberIds = new Set<string>();
  const orphanMemberGroupIds = new Set<string>();

  for (const m of data.members) {
    if (memberIds.has(m.id)) {
      duplicateMemberIds.add(m.id);
    } else {
      memberIds.add(m.id);
    }
    if (m.assignedGroupId && !groupIds.has(m.assignedGroupId)) {
      orphanMemberGroupIds.add(`${m.id}->${m.assignedGroupId}`);
    }
  }

  const orphanSessionUnitIds = new Set<string>();
  const seenScopes = new Set<string>();
  const duplicateSessionScopes = new Set<string>();

  for (const s of data.sessions) {
    if (!unitIds.has(s.unitId)) {
      orphanSessionUnitIds.add(s.id);
    }
    const scopeKey = `${s.unitId}::${s.groupId || 'main'}::${s.sessionDate}`;
    if (seenScopes.has(scopeKey)) {
      duplicateSessionScopes.add(scopeKey);
    } else {
      seenScopes.add(scopeKey);
    }
  }

  const orphanRecordSessionIds = new Set<string>();
  const orphanRecordMemberIds = new Set<string>();

  for (const r of data.records) {
    if (!sessionIds.has(r.sessionId)) {
      orphanRecordSessionIds.add(r.sessionId);
    }
    if (!memberIds.has(r.memberId)) {
      orphanRecordMemberIds.add(r.memberId);
    }
  }

  const report: ReferentialIntegrityReport = {
    orphanRecordSessionIds: Array.from(orphanRecordSessionIds).slice(0, 50),
    orphanRecordMemberIds: Array.from(orphanRecordMemberIds).slice(0, 50),
    orphanSessionUnitIds: Array.from(orphanSessionUnitIds).slice(0, 50),
    duplicateSessionScopes: Array.from(duplicateSessionScopes).slice(0, 50),
    duplicateMemberIds: Array.from(duplicateMemberIds).slice(0, 50),
    orphanMemberGroupIds: Array.from(orphanMemberGroupIds).slice(0, 50),
    hasIssues: false,
  };

  report.hasIssues =
    report.orphanRecordSessionIds.length > 0 ||
    report.orphanRecordMemberIds.length > 0 ||
    report.orphanSessionUnitIds.length > 0 ||
    report.duplicateSessionScopes.length > 0 ||
    report.duplicateMemberIds.length > 0 ||
    report.orphanMemberGroupIds.length > 0;

  return report;
}
