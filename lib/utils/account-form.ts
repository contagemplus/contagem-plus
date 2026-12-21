import {
  getMissionaryOnlyCallingOptions,
  getUnitCallingOptions,
} from '@/lib/constants/account-management';
import type { UnitAccessScope } from '@/lib/types';

export interface SupportDateValidationResult {
  isValid: boolean;
  message: string;
}

/**
 * Valida a data opcional de apoio/designação no formato DD/MM/AAAA.
 */
export function validateSupportDate(supportDate: string): SupportDateValidationResult {
  const trimmed = supportDate.trim();
  if (!trimmed) return { isValid: true, message: '' };
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
    return { isValid: false, message: 'Informe a data completa (DD/MM/AAAA).' };
  }
  const [d, m, y] = trimmed.split('/').map(Number);
  const parsed = new Date(y, m - 1, d);
  const isRealDate =
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d &&
    y >= 1900 &&
    y <= new Date().getFullYear() + 1;
  return isRealDate
    ? { isValid: true, message: '' }
    : { isValid: false, message: 'Data inválida. Verifique o dia, mês e ano.' };
}

/**
 * Combina as opções padrão de chamados de uma unidade com os chamados detectados
 * do membro (e opcionalmente o valor atualmente salvo), deduplicando sem acentos.
 */
export function mergeUnitCallingOptions(
  unitName: string,
  scope: UnitAccessScope,
  detected: string[],
  currentValue?: string
): string[] {
  const baseOptions =
    scope === 'missionary_coordination'
      ? getMissionaryOnlyCallingOptions(unitName)
      : getUnitCallingOptions(unitName);

  const seen = new Set<string>();
  const merged: string[] = [];
  const addUnique = (opt: string) => {
    const clean = opt.trim();
    const key = clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (!clean || !key || seen.has(key)) return;
    seen.add(key);
    merged.push(clean);
  };

  if (currentValue) addUnique(currentValue);
  for (const opt of baseOptions) addUnique(opt);
  for (const opt of detected) addUnique(opt);
  return merged;
}
