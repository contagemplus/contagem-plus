import { db } from '../storage';
import { RetroactivePermission, Unit } from '../types';
import { format, subDays, startOfDay, isSunday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatLocalDate, parseLocalDate } from '../utils/local-date';

export const RETROACTIVE_EXPIRATION_HOURS = 48;
export const RETROACTIVE_EXPIRATION_MS = RETROACTIVE_EXPIRATION_HOURS * 60 * 60 * 1000;

export type RetroactiveValidationReason =
  | 'missing_token'
  | 'not_found'
  | 'used'
  | 'expired'
  | 'revoked'
  | 'forbidden'
  | 'unit_mismatch'
  | 'date_mismatch';

export interface RetroactiveValidationResult {
  valid: boolean;
  reason?: RetroactiveValidationReason;
  permission?: RetroactivePermission;
}

/**
 * Verifica se uma permissão retroativa expirou (status 'expired' ou >= 48h desde createdAt / expiresAt).
 */
export function isRetroactivePermissionExpired(
  permission: Pick<RetroactivePermission, 'status' | 'createdAt' | 'expiresAt'>,
  nowMs = Date.now()
): boolean {
  if (permission.status === 'expired') return true;
  if (permission.status === 'used' || permission.status === 'revoked') return false;
  if (permission.expiresAt) {
    const expiresMs = Date.parse(permission.expiresAt);
    if (Number.isFinite(expiresMs)) {
      return nowMs >= expiresMs;
    }
  }
  const createdMs = Date.parse(permission.createdAt);
  if (!Number.isFinite(createdMs)) return true;
  return nowMs - createdMs >= RETROACTIVE_EXPIRATION_MS;
}

/**
 * Valida token de permissão retroativa (48h de validade, uso único 'used', unidade e domingo).
 * Quando uma permissão ativa ultrapassa 48h, persiste automaticamente status = 'expired'.
 */
export function validateRetroactivePermission(
  token: string | null | undefined,
  options?: {
    unitId?: string;
    targetSunday?: string;
    nowMs?: number;
  }
): RetroactiveValidationResult {
  const cleanToken = token?.trim();
  if (!cleanToken) {
    return { valid: false, reason: 'missing_token' };
  }

  const permission = db.getRetroactivePermissionByToken(cleanToken);
  if (!permission) {
    return { valid: false, reason: 'not_found' };
  }

  if (permission.status === 'used') {
    return { valid: false, reason: 'used', permission };
  }

  if (permission.status === 'revoked') {
    return { valid: false, reason: 'revoked', permission };
  }

  const nowMs = options?.nowMs ?? Date.now();
  if (isRetroactivePermissionExpired(permission, nowMs)) {
    const expiredPermission: RetroactivePermission =
      permission.status === 'expired'
        ? permission
        : { ...permission, status: 'expired' };
    if (permission.status !== 'expired') {
      db.saveRetroactivePermission(expiredPermission);
    }
    return { valid: false, reason: 'expired', permission: expiredPermission };
  }

  if (options?.unitId && permission.unitId !== options.unitId) {
    return { valid: false, reason: 'unit_mismatch', permission };
  }

  if (options?.targetSunday && permission.targetSunday !== options.targetSunday) {
    return { valid: false, reason: 'date_mismatch', permission };
  }

  return { valid: true, permission };
}

export interface PendingSundayOption {
  date: string; // YYYY-MM-DD
  displayDate: string; // DD/MM/AAAA
  label: string; // "Último domingo (DD/MM/AAAA)", etc.
  relativeText: string;
}

export interface GeneratedRetroactiveLinkResult {
  permission: RetroactivePermission;
  directUrl: string;
  whatsappUrl: string;
  whatsappMessageText: string;
  unit: Unit;
  targetSundayDisplay: string;
}

/**
 * Calcula apenas os domingos nos quais a unidade NÃO lançou a frequência.
 * Analisa as últimas 26 semanas (~6 meses).
 */
export function getPendingSundaysForUnit(unitId: string, limitWeeks = 26): PendingSundayOption[] {
  const pendingSundays: PendingSundayOption[] = [];
  const today = startOfDay(new Date());

  // Encontrar o domingo mais recente (hoje se domingo, ou o domingo imediatamente anterior)
  let currentSunday = new Date(today);
  while (currentSunday.getDay() !== 0) {
    currentSunday = subDays(currentSunday, 1);
  }

  // Verificar semana a semana no passado
  for (let i = 0; i < limitWeeks; i++) {
    const sundayDateStr = formatLocalDate(currentSunday);
    const existingSession = db.getSessionByDate(unitId, sundayDateStr);

    // Se já tiver sessão concluída ou registrada como sem reunião, NÃO está pendente
    const isCompletedSession =
      existingSession &&
      (existingSession.status === 'completed' ||
        existingSession.status === 'no_meeting' ||
        db.getRecordsForSession(existingSession.id).length > 0);

    if (!isCompletedSession) {
      const parsed = parseLocalDate(sundayDateStr);
      const displayDate = format(parsed, 'dd/MM/yyyy');

      let relativeText = '';
      if (i === 0) {
        relativeText = 'Último domingo';
      } else if (i === 1) {
        relativeText = 'Domingo retrasado';
      } else {
        relativeText = `Há ${i + 1} semanas`;
      }

      pendingSundays.push({
        date: sundayDateStr,
        displayDate,
        relativeText,
        label: `${displayDate} · ${relativeText}`,
      });
    }

    currentSunday = subDays(currentSunday, 7);
  }

  return pendingSundays;
}

/**
 * Gera o link de liberação retroativa, grava a permissão e monta a mensagem do WhatsApp.
 */
export function createRetroactiveLink(input: {
  stakeId: string;
  unitId: string;
  targetSunday: string;
  reason: string;
  originUrl?: string;
}): GeneratedRetroactiveLinkResult {
  const { stakeId, unitId, targetSunday, reason } = input;
  const unit = db.getUnit(unitId);
  if (!unit) {
    throw new Error('Unidade não encontrada.');
  }

  // Validação: conferir se é domingo
  const sundayDate = parseLocalDate(targetSunday);
  if (sundayDate.getDay() !== 0) {
    throw new Error('A data selecionada precisa ser um domingo.');
  }

  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Gerador criptográfico seguro indisponível neste ambiente.');
  }
  const randomHex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const token = `ret_${randomHex}`;
  const permissionId = `perm_${Date.now()}_${randomHex.slice(0, 8)}`;

  const permission: RetroactivePermission = {
    id: permissionId,
    token,
    stakeId,
    unitId,
    targetSunday,
    reason: reason.trim() || 'Lançamento retroativo autorizado pela liderança da Estaca',
    createdAt: new Date().toISOString(),
    status: 'active',
  };

  db.saveRetroactivePermission(permission);

  // Formatar URL direta
  const origin = input.originUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const directPath = `/unidade/frequencia/nova?date=${targetSunday}&retroativo=true&unitId=${encodeURIComponent(unitId)}&token=${token}`;
  const directUrl = origin ? `${origin}${directPath}` : directPath;

  const targetSundayDisplay = format(sundayDate, 'dd/MM/yyyy');

  // Mensagem pronta para o WhatsApp: formato visual limpo com identificação da unidade e domingo
  const whatsappMessageText = `*Contagem+ | Frequência Retroativa*
${unit.name} · Domingo ${targetSundayDisplay}

Acesse o link direto para realizar o lançamento:
${directUrl}`;

  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappMessageText)}`;

  return {
    permission,
    directUrl,
    whatsappUrl,
    whatsappMessageText,
    unit,
    targetSundayDisplay,
  };
}

export interface RetroactivePermissionItem extends RetroactivePermission {
  unitName: string;
  targetSundayDisplay: string;
  createdAtDisplay: string;
  isCompleted: boolean;
  isExpired: boolean;
  isRevoked: boolean;
  hasRawToken: boolean;
}

/**
 * Revoga manualmente uma permissão retroativa ativa no armazenamento local.
 */
export function revokeRetroactivePermission(
  permissionId: string
): RetroactivePermission | null {
  const existing = db.getRetroactivePermissions().find((p) => p.id === permissionId);
  if (!existing || existing.status !== 'active') return null;
  const revoked: RetroactivePermission = {
    ...existing,
    status: 'revoked',
  };
  db.saveRetroactivePermission(revoked);
  return revoked;
}

/**
 * Lista as liberações retroativas com detalhes de status de preenchimento, revogação e expiração (48h).
 */
export function listRetroactivePermissions(stakeId: string): RetroactivePermissionItem[] {
  const permissions = db.getRetroactivePermissions().filter(p => p.stakeId === stakeId);
  const nowMs = Date.now();

  return permissions
    .map(p => {
      const unit = db.getUnit(p.unitId);
      const sundayDate = parseLocalDate(p.targetSunday);
      const existingSession = db.getSessionByDate(p.unitId, p.targetSunday);
      const isSessionCompleted = Boolean(
        existingSession &&
        (existingSession.status === 'completed' || existingSession.status === 'no_meeting')
      );
      const isRevoked = p.status === 'revoked';
      const isCompleted = !isRevoked && (isSessionCompleted || p.status === 'used');
      const expired = !isCompleted && !isRevoked && isRetroactivePermissionExpired(p, nowMs);
      let effectiveStatus = p.status;

      if (expired && p.status === 'active') {
        effectiveStatus = 'expired';
        db.saveRetroactivePermission({ ...p, status: 'expired' });
      }

      let createdAtDisplay = '';
      try {
        createdAtDisplay = format(new Date(p.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
      } catch {
        createdAtDisplay = p.createdAt;
      }

      return {
        ...p,
        status: effectiveStatus,
        unitName: unit?.name || p.unitId,
        targetSundayDisplay: format(sundayDate, 'dd/MM/yyyy'),
        createdAtDisplay,
        isCompleted,
        isExpired: effectiveStatus === 'expired',
        isRevoked: effectiveStatus === 'revoked',
        hasRawToken: Boolean(p.token && p.token.trim().length > 0),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
