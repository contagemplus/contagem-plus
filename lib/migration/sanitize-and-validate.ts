import { normalizeAddressJson, normalizeIsoDate } from '@/lib/repositories/mappers';
import { validateUnifiedBackupPayload } from '@/lib/services/local-backup';
import { auditReferentialIntegrity } from '@/lib/storage/validation';
import type {
  MigrationBundleInput,
  MigrationValidationReport,
  SanitizedMigrationBundle,
} from './types';

export const FORBIDDEN_MIGRATION_KEYS = [
  'auth_user',
  'contagem_stake_user',
  'users',
  'userAccounts',
  'passwordHash',
  'passwordResetTokens',
  'userInvites',
  '.session-secret',
  '__corrupted_backup',
  'contagem_plus_reorg_lock',
] as const;

const FORBIDDEN_KEY_SET = new Set<string>(FORBIDDEN_MIGRATION_KEYS);

function stripForbiddenKeysDeep(
  value: unknown,
  found: Set<string>,
  prefix = ''
): unknown {
  if (Array.isArray(value)) {
    return value.map((item, idx) => stripForbiddenKeysDeep(item, found, `${prefix}[${idx}]`));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const src = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) {
    if (FORBIDDEN_KEY_SET.has(k) || k.includes('__corrupted_backup')) {
      found.add(prefix ? `${prefix}.${k}` : k);
      continue;
    }
    out[k] = stripForbiddenKeysDeep(v, found, prefix ? `${prefix}.${k}` : k);
  }
  return out;
}

function findDuplicateIds(items: Array<{ id?: string }>, label: string, errors: string[]): void {
  const seen = new Set<string>();
  for (const item of items) {
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    if (!id) {
      errors.push(`Item sem identificador em "${label}".`);
      continue;
    }
    if (seen.has(id)) {
      errors.push(`legacy_id duplicado em "${label}": ${id}.`);
    }
    seen.add(id);
  }
}

export function parseAndValidateMigrationBundle(
  rawInput: string | MigrationBundleInput | Record<string, unknown>
): {
  report: MigrationValidationReport;
  bundle?: SanitizedMigrationBundle;
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const strippedSet = new Set<string>();

  let parsedObj: Record<string, unknown>;
  let schemaVersion: number | undefined;

  if (typeof rawInput === 'string') {
    const baseCheck = validateUnifiedBackupPayload(rawInput);
    schemaVersion = baseCheck.schemaVersion;
    if (!baseCheck.valid) {
      return {
        report: {
          valid: false,
          errors: baseCheck.errors,
          warnings,
          strippedForbiddenKeys: [],
          schemaVersion,
        },
      };
    }
    parsedObj = JSON.parse(rawInput) as Record<string, unknown>;
  } else if (rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)) {
    parsedObj = rawInput as Record<string, unknown>;
    schemaVersion = typeof parsedObj.schemaVersion === 'number' ? parsedObj.schemaVersion : undefined;
    if (!schemaVersion || !Number.isInteger(schemaVersion) || schemaVersion < 2) {
      errors.push('Versão de esquema (schemaVersion) deve ser >= 2.');
    }
    for (const field of ['units', 'members', 'sessions', 'records'] as const) {
      if (!Array.isArray(parsedObj[field])) {
        errors.push(`Coleção obrigatória "${field}" ausente ou inválida.`);
      }
    }
  } else {
    return {
      report: {
        valid: false,
        errors: ['Entrada de migração inválida.'],
        warnings,
        strippedForbiddenKeys: [],
      },
    };
  }

  if (schemaVersion !== undefined && schemaVersion < 2) {
    errors.push('Versão de esquema (schemaVersion) deve ser >= 2.');
  }

  if (errors.length > 0) {
    return {
      report: { valid: false, errors, warnings, strippedForbiddenKeys: [], schemaVersion },
    };
  }

  // Sanitização profunda sem mutar o objeto de origem
  const cleaned = stripForbiddenKeysDeep(parsedObj, strippedSet) as MigrationBundleInput;
  const strippedForbiddenKeys = Array.from(strippedSet).sort();
  if (strippedForbiddenKeys.length > 0) {
    warnings.push(
      `Campos proibidos/legados descartados na sanitização: ${strippedForbiddenKeys.join(', ')}.`
    );
  }

  const nowIso = new Date().toISOString();
  const stake = cleaned.stake?.id
    ? {
        id: cleaned.stake.id,
        name: cleaned.stake.name || 'Estaca Migrada',
        status: (cleaned.stake.status === 'inactive' ? 'inactive' : 'active') as 'active' | 'inactive',
        createdAt: cleaned.stake.createdAt || nowIso,
        updatedAt: cleaned.stake.updatedAt || nowIso,
      }
    : {
        id: cleaned.units[0]?.stakeId || 'estaca-contagem',
        name: 'Estaca Contagem',
        status: 'active' as const,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  const units = (cleaned.units || []).map((u) => ({ ...u, stakeId: u.stakeId || stake.id }));
  const groups = cleaned.groups || [];
  const unitProfiles = cleaned.unitProfiles || [];
  const families = cleaned.families || [];
  const unitCallings = cleaned.unitCallings || [];
  const sacramentalMinutes = cleaned.sacramentalMinutes || [];
  const welcomeTemplates = cleaned.welcomeTemplates || {};

  // Duplicidades de legacy_id
  findDuplicateIds(units, 'units', errors);
  findDuplicateIds(groups, 'groups', errors);
  findDuplicateIds(cleaned.members || [], 'members', errors);
  findDuplicateIds(families, 'families', errors);
  findDuplicateIds(unitCallings, 'unitCallings', errors);
  findDuplicateIds(cleaned.sessions || [], 'sessions', errors);
  findDuplicateIds(cleaned.records || [], 'records', errors);
  findDuplicateIds(sacramentalMinutes, 'sacramentalMinutes', errors);

  // Normalização segura de membros (address string legado, datas ISO)
  const members = (cleaned.members || []).map((m) => {
    const out = { ...m };
    if (typeof m.address === 'string') {
      out.address = normalizeAddressJson(m.address);
      warnings.push(`Membro ${m.id}: endereço em texto simples convertido para objeto.`);
    }
    if (m.birthDate) {
      const normalized = normalizeIsoDate(m.birthDate);
      if (!normalized) {
        errors.push(`Data de nascimento inválida no membro ${m.id}.`);
      } else if (normalized !== m.birthDate) {
        out.birthDate = normalized;
        warnings.push(`Membro ${m.id}: birthDate normalizada para ${normalized}.`);
      }
    }
    if (m.baptismDate) {
      const normalized = normalizeIsoDate(m.baptismDate);
      if (normalized && normalized !== m.baptismDate) {
        out.baptismDate = normalized;
      }
    }
    if (m.aaronicPriesthoodDate) {
      const normalized = normalizeIsoDate(m.aaronicPriesthoodDate);
      if (normalized && normalized !== m.aaronicPriesthoodDate) {
        out.aaronicPriesthoodDate = normalized;
      }
    }
    if (Array.isArray(m.unitHistory)) {
      out.unitHistory = m.unitHistory.map((h) => ({
        ...h,
        startDate: normalizeIsoDate(h.startDate) || h.startDate,
        endDate: h.endDate ? normalizeIsoDate(h.endDate) || h.endDate : undefined,
      }));
    }
    return out;
  });

  // Normalização e checagem de sessões (duplicata lógica + visitorsCount >= 0)
  const unitIdSet = new Set(units.map((u) => u.id));
  const sessionKeySet = new Set<string>();
  const sessions = (cleaned.sessions || []).map((s) => {
    const normalizedDate = normalizeIsoDate(s.sessionDate);
    if (!normalizedDate) {
      errors.push(`Data de sessão inválida em ${s.id}: ${s.sessionDate}.`);
    } else if (normalizedDate !== s.sessionDate) {
      warnings.push(`Sessão ${s.id}: sessionDate normalizada para ${normalizedDate}.`);
    }
    if (typeof s.visitorsCount === 'number' && s.visitorsCount < 0) {
      errors.push(`visitorsCount negativo em sessão ${s.id}.`);
    }
    if (s.numericCount !== undefined && s.numericCount !== null && s.numericCount < 0) {
      errors.push(`numericCount negativo em sessão ${s.id}.`);
    }
    if (s.onlineCount !== undefined && s.onlineCount !== null && s.onlineCount < 0) {
      errors.push(`onlineCount negativo em sessão ${s.id}.`);
    }
    const key = `${s.unitId}::${normalizedDate || s.sessionDate}::${s.groupId || 'main'}`;
    if (sessionKeySet.has(key)) {
      errors.push(`Sessão duplicada (unidade/data/grupo): ${key}.`);
    }
    sessionKeySet.add(key);
    return {
      ...s,
      sessionDate: normalizedDate || s.sessionDate,
    };
  });

  // Checagem referencial adicional de membros, famílias, chamados e atas
  for (const m of members) {
    if (!unitIdSet.has(m.unitId)) {
      errors.push(`Membro ${m.id} referencia unidade inexistente: ${m.unitId}.`);
    }
  }
  for (const f of families) {
    if (!unitIdSet.has(f.unitId)) {
      errors.push(`Família ${f.id} referencia unidade inexistente: ${f.unitId}.`);
    }
  }
  for (const c of unitCallings) {
    if (!unitIdSet.has(c.unitId)) {
      errors.push(`Chamado ${c.id} referencia unidade inexistente: ${c.unitId}.`);
    }
  }
  for (const min of sacramentalMinutes) {
    if (!unitIdSet.has(min.unitId)) {
      errors.push(`Ata ${min.id} referencia unidade inexistente: ${min.unitId}.`);
    }
  }

  // Auditoria referencial padrão do projeto (órfãos de members/sessions/records/groups)
  const integrity = auditReferentialIntegrity({
    units,
    groups,
    members,
    sessions,
    records: cleaned.records || [],
  });
  if (integrity.orphanSessionUnitIds.length > 0) {
    errors.push(`Sessões com unidade órfã: ${integrity.orphanSessionUnitIds.join(', ')}.`);
  }
  if (integrity.orphanMemberGroupIds.length > 0) {
    errors.push(`Membros com grupo órfão: ${integrity.orphanMemberGroupIds.join(', ')}.`);
  }
  if (integrity.orphanRecordSessionIds.length > 0) {
    errors.push(`Registros com sessão órfã: ${integrity.orphanRecordSessionIds.join(', ')}.`);
  }
  if (integrity.orphanRecordMemberIds.length > 0) {
    errors.push(`Registros com membro órfão: ${integrity.orphanRecordMemberIds.join(', ')}.`);
  }
  if (integrity.duplicateSessionScopes.length > 0) {
    errors.push(`Sessões duplicadas no escopo: ${integrity.duplicateSessionScopes.join(', ')}.`);
  }
  if (integrity.duplicateMemberIds.length > 0) {
    errors.push(`Membros duplicados: ${integrity.duplicateMemberIds.join(', ')}.`);
  }

  const valid = errors.length === 0;
  const report: MigrationValidationReport = {
    valid,
    errors,
    warnings,
    strippedForbiddenKeys,
    schemaVersion,
  };

  if (!valid) {
    return { report };
  }

  return {
    report,
    bundle: {
      ...cleaned,
      stake,
      units,
      groups,
      unitProfiles,
      members,
      families,
      unitCallings,
      sessions,
      records: cleaned.records || [],
      sacramentalMinutes,
      welcomeTemplates,
    },
  };
}
