import { parseISO, isValid, differenceInMonths, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Member } from '@/lib/types';

/**
 * Obtém a data de batismo do membro, com suporte a registros legados em friendInfo.
 */
export function getMemberBaptismDate(member: Partial<Member> | null | undefined): string | undefined {
  if (!member) return undefined;
  return member.baptismDate || member.friendInfo?.baptismDate || undefined;
}

export type DerivedMemberStatus = 'amigo_da_igreja' | 'novo_membro' | 'membro';

/**
 * Faz parse da data de batismo que pode vir como YYYY-MM-DD ou DD/MM/AAAA ou DD/MM
 * Retorna null se não houver ano para calcular a diferença de meses.
 */
function parseBaptismDateForCalculations(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const raw = dateStr.trim();
  if (raw.includes('/')) {
    const parts = raw.split('/');
    if (parts.length === 3) {
      let y = parseInt(parts[2], 10);
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[0], 10);
      if (parts[2].trim().length === 2 && !isNaN(y)) {
        const currentTwoDigits = new Date().getFullYear() % 100;
        y = y <= currentTwoDigits ? 2000 + y : 1900 + y;
      }
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return new Date(y, m - 1, d);
      }
    } else if (parts.length === 2) {
      const p2 = parseInt(parts[1], 10);
      const p1 = parseInt(parts[0], 10);
      if (!isNaN(p1) && !isNaN(p2) && p2 > 1000) {
        return new Date(p2, p1 - 1, 1);
      }
    }
    return null;
  }
  if (raw.includes('-')) {
    const clean = raw.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        const d = parseInt(parts[2], 10);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
          return new Date(y, m - 1, d);
        }
      } else {
        // DD-MM-YYYY
        const d = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        let y = parseInt(parts[2], 10);
        if (parts[2].trim().length === 2 && !isNaN(y)) {
          const currentTwoDigits = new Date().getFullYear() % 100;
          y = y <= currentTwoDigits ? 2000 + y : 1900 + y;
        }
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
          return new Date(y, m - 1, d);
        }
      }
    }
  }
  const parsed = parseISO(raw);
  return isValid(parsed) ? parsed : null;
}

/**
 * Calcula dinamicamente o status do membro.
 * 
 * Regra:
 * Amigo da Igreja: isFriendOfChurch = true E sem batismo
 * Novo membro: baptismDate < 12 meses
 * Membro: demais casos
 */
export function calculateMemberStatusAtDate(member: Partial<Member> | null | undefined, referenceDate: string | Date): DerivedMemberStatus {
  if (!member) {
    return 'membro';
  }

  const bDateStr = getMemberBaptismDate(member);
  
  if (!bDateStr) {
    if (member.isFriendOfChurch) return 'amigo_da_igreja';
    return 'membro';
  }

  try {
    const baptismDate = parseBaptismDateForCalculations(bDateStr);
    
    if (!baptismDate) {
      return 'membro';
    }

    const ref = typeof referenceDate === 'string' ? parseISO(referenceDate) : referenceDate;
    if (!isValid(ref)) return 'membro';

    const monthsDiff = differenceInMonths(ref, baptismDate);

    if (monthsDiff >= 0 && monthsDiff < 12) {
      return 'novo_membro';
    }
  } catch {
    return 'membro';
  }

  return 'membro';
}

export function calculateMemberStatus(member: Partial<Member> | null | undefined): DerivedMemberStatus {
  return calculateMemberStatusAtDate(member, new Date());
}

export function getMemberStatusLabel(status: DerivedMemberStatus): string {
  switch (status) {
    case 'amigo_da_igreja':
      return 'Amigo da Igreja';
    case 'novo_membro':
      return 'Novo Membro';
    case 'membro':
      return 'Membro';
    default:
      return 'Membro';
  }
}

/**
 * Retorna o número de meses transcorridos desde a data de batismo.
 */
export function getMonthsSinceBaptism(member: Partial<Member> | null | undefined): number | null {
  const bDateStr = getMemberBaptismDate(member);
  if (!bDateStr) return null;

  try {
    const bDate = parseBaptismDateForCalculations(bDateStr);
    if (!bDate) return null;
    
    const now = new Date();
    const diff = differenceInMonths(now, bDate);
    return diff >= 0 ? diff : 0;
  } catch {
    return null;
  }
}

/**
 * Formata a data de batismo no padrão brasileiro (DD/MM/AAAA).
 */
export function formatBaptismDate(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  try {
    // Pode ser YYYY-MM-DD ou DD/MM/AAAA
    if (dateStr.includes('/')) {
      return dateStr;
    }
    const parsed = parseISO(dateStr);
    if (!isValid(parsed)) return dateStr;
    return format(parsed, 'dd/MM/yyyy', { locale: ptBR });
  } catch {
    return dateStr;
  }
}

/**
 * Gera o texto descritivo do tempo desde o batismo para novo membro.
 * Exemplo com separador padrão: "Novo membro • há 8 meses"
 * Exemplo sem bala (espaço): "Novo membro há 7 meses"
 */
export function getNewMemberDurationText(
  member: Partial<Member> | null | undefined,
  separator: ' • ' | ' ' = ' • '
): string | null {
  const status = calculateMemberStatus(member);
  if (status !== 'novo_membro') return null;

  const months = getMonthsSinceBaptism(member);
  if (months === null) {
    return 'Novo membro';
  }

  if (months === 0) {
    return `Novo membro${separator}há menos de 1 mês`;
  }
  if (months === 1) {
    return `Novo membro${separator}há 1 mês`;
  }
  return `Novo membro${separator}há ${months} meses`;
}
