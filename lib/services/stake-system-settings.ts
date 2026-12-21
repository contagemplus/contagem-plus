import { db } from '../storage';
import type { StakeIndicatorSettings } from '../types';
import { CONTAGEM_STAKE_ID } from './stakes';

export const DEFAULT_ACTIVITY_MEETINGS_WINDOW = 12;
export const MIN_ACTIVITY_MEETINGS_WINDOW = 1;
export const MAX_ACTIVITY_MEETINGS_WINDOW = 52;

/**
 * Normaliza o parâmetro de domingos/reuniões sacramentais para classificação Ativo/Inativo.
 * Caso o valor seja inválido ou ausente, retorna o padrão institucional (12).
 */
export function sanitizeActivityMeetingsWindow(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_ACTIVITY_MEETINGS_WINDOW;
  const rounded = Math.trunc(numeric);
  if (rounded < MIN_ACTIVITY_MEETINGS_WINDOW || rounded > MAX_ACTIVITY_MEETINGS_WINDOW) {
    return DEFAULT_ACTIVITY_MEETINGS_WINDOW;
  }
  return rounded;
}

/**
 * Obtém as configurações de indicadores da Estaca (com fallback seguro para os padrões).
 */
export function getStakeIndicatorSettings(
  stakeId: string = CONTAGEM_STAKE_ID
): StakeIndicatorSettings {
  const saved = db.getStakeIndicatorSettings?.(stakeId);
  return {
    stakeId,
    activityMeetingsWindow: sanitizeActivityMeetingsWindow(
      saved?.activityMeetingsWindow
    ),
    updatedAt: saved?.updatedAt,
  };
}

/**
 * Retorna a janela configurada de domingos sacramentais para a Estaca (padrão: 12).
 */
export function getActivityMeetingsWindowForStake(
  stakeId: string = CONTAGEM_STAKE_ID
): number {
  return getStakeIndicatorSettings(stakeId).activityMeetingsWindow;
}

/**
 * Retorna a janela configurada de domingos sacramentais aplicável a uma Unidade.
 */
export function getActivityMeetingsWindowForUnit(unitId: string): number {
  const unit = unitId ? db.getUnit(unitId) : undefined;
  const stakeId = unit?.stakeId || CONTAGEM_STAKE_ID;
  return getActivityMeetingsWindowForStake(stakeId);
}

/**
 * Salva os parâmetros configurados para os indicadores da Estaca.
 */
export function updateStakeIndicatorSettings(
  stakeId: string,
  input: { activityMeetingsWindow: number }
): StakeIndicatorSettings {
  if (!stakeId?.trim()) {
    throw new Error('Identificador da estaca é obrigatório.');
  }

  const numeric = Number(input.activityMeetingsWindow);
  if (
    !Number.isFinite(numeric) ||
    !Number.isInteger(numeric) ||
    numeric < MIN_ACTIVITY_MEETINGS_WINDOW ||
    numeric > MAX_ACTIVITY_MEETINGS_WINDOW
  ) {
    throw new Error(
      `Informe uma quantidade inteira entre ${MIN_ACTIVITY_MEETINGS_WINDOW} e ${MAX_ACTIVITY_MEETINGS_WINDOW} domingos.`
    );
  }

  const nextSettings: StakeIndicatorSettings = {
    stakeId,
    activityMeetingsWindow: numeric,
    updatedAt: new Date().toISOString(),
  };

  db.saveStakeIndicatorSettings(nextSettings);
  return getStakeIndicatorSettings(stakeId);
}

/**
 * Restaura as configurações dos indicadores para os valores padrão (12 domingos).
 */
export function resetStakeIndicatorSettings(
  stakeId: string = CONTAGEM_STAKE_ID
): StakeIndicatorSettings {
  return updateStakeIndicatorSettings(stakeId, {
    activityMeetingsWindow: DEFAULT_ACTIVITY_MEETINGS_WINDOW,
  });
}

/**
 * Gera a descrição textual padronizada do critério de atividade para modais e relatórios.
 */
export function formatActivityWindowCriteria(
  windowSize: number = DEFAULT_ACTIVITY_MEETINGS_WINDOW
): string {
  const safeWindow = sanitizeActivityMeetingsWindow(windowSize);
  if (safeWindow === 1) {
    return 'Pelo menos 1 presença na última reunião sacramental';
  }
  return `Pelo menos 1 presença nas últimas ${safeWindow} reuniões sacramentais`;
}
