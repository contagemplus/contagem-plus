import { db } from '../storage';
import { RetroactivePermission, Unit } from '../types';
import { format, subDays, startOfDay, isSunday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatLocalDate, parseLocalDate } from '../attendance-utils';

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

  const token = `ret_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const permissionId = `perm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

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
}

/**
 * Lista as liberações retroativas com detalhes de status de preenchimento.
 */
export function listRetroactivePermissions(stakeId: string): RetroactivePermissionItem[] {
  const permissions = db.getRetroactivePermissions().filter(p => p.stakeId === stakeId);

  return permissions
    .map(p => {
      const unit = db.getUnit(p.unitId);
      const sundayDate = parseLocalDate(p.targetSunday);
      const existingSession = db.getSessionByDate(p.unitId, p.targetSunday);
      const isCompleted = Boolean(
        existingSession &&
        (existingSession.status === 'completed' || existingSession.status === 'no_meeting')
      );

      let createdAtDisplay = '';
      try {
        createdAtDisplay = format(new Date(p.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
      } catch {
        createdAtDisplay = p.createdAt;
      }

      return {
        ...p,
        unitName: unit?.name || p.unitId,
        targetSundayDisplay: format(sundayDate, 'dd/MM/yyyy'),
        createdAtDisplay,
        isCompleted: isCompleted || p.status === 'used',
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
