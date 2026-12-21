import { Member, MemberUnitHistoryEntry, UnitCalling, StakeCalling, UnitProfile } from '../types';
import { formatLocalDate } from '../utils/local-date';

/**
 * Normaliza qualquer formato de data (YYYY-MM-DD ou ISO com horário) para apenas YYYY-MM-DD.
 */
export function normalizeDateOnly(dateStr?: string | null): string {
  if (!dateStr) return '';
  return dateStr.trim().split('T')[0];
}

/**
 * Obtém o histórico completo de vínculos de unidade do membro.
 * Caso o membro não possua `unitHistory` explícito (dados legados),
 * infere um período contínuo a partir de sua data de criação na unidade atual.
 */
export function getMemberUnitHistory(member: Member): MemberUnitHistoryEntry[] {
  if (Array.isArray(member.unitHistory) && member.unitHistory.length > 0) {
    return [...member.unitHistory];
  }

  const initialStartDate = member.createdAt
    ? normalizeDateOnly(member.createdAt)
    : '2020-01-01';

  return [
    {
      unitId: member.unitId,
      startDate: initialStartDate,
    },
  ];
}

/**
 * Determina a qual unidade o membro pertencia em uma data específica (YYYY-MM-DD).
 * Regra:
 * 1. Verifica os intervalos de `unitHistory` (startDate até endDate).
 * 2. Se a data for anterior ao primeiro registro, retorna a primeira unidade registrada.
 * 3. Se a data for posterior ao último registro encerrado (caso atípico), retorna a unidade atual.
 * 4. Para registros legados sem histórico, retorna `member.unitId`.
 */
export function getMemberUnitAtDate(member: Member, dateStr: string): string {
  const targetDate = normalizeDateOnly(dateStr);
  if (!targetDate) return member.unitId;

  const history = getMemberUnitHistory(member);

  // Itera do período mais recente para o mais antigo para priorizar
  // a nova unidade a partir da data efetiva de início
  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i];
    const start = normalizeDateOnly(entry.startDate);
    const end = entry.endDate ? normalizeDateOnly(entry.endDate) : null;

    if (start && targetDate >= start) {
      if (!end || targetDate <= end) {
        return entry.unitId;
      }
    }
  }

  // Se a data solicitada for anterior ao início registrado mais antigo,
  // considera a unidade mais antiga do histórico
  if (history.length > 0) {
    const firstEntry = history[0];
    const firstStart = normalizeDateOnly(firstEntry.startDate);
    if (firstStart && targetDate < firstStart) {
      return firstEntry.unitId;
    }
  }

  return member.unitId;
}

/**
 * Filtra membros que pertenciam a uma determinada unidade em uma data específica.
 * Essencial para:
 * - Histórico de frequência
 * - Frequência retroativa
 * - Indicadores e relatórios históricos consolidados
 */
export function getMembersForUnitAtDate(
  allMembers: readonly Member[],
  unitId: string,
  dateStr: string
): Member[] {
  return allMembers.filter(m => getMemberUnitAtDate(m, dateStr) === unitId);
}

/**
 * Registra a transferência de um membro para uma nova unidade:
 * 1. Encerra o período na unidade anterior com a data efetiva (ou hoje).
 * 2. Inicia o novo período na unidade de destino a partir da data efetiva.
 * 3. Atualiza `member.unitId` para a nova unidade.
 * 4. Preserva integralmente o histórico passado, dados individuais e Amigos da Igreja.
 */
export function recordMemberUnitTransfer(
  member: Member,
  targetUnitId: string,
  options?: {
    effectiveDate?: string;
    notes?: string;
  }
): Member {
  if (member.unitId === targetUnitId) {
    return member;
  }

  const effectiveDate = options?.effectiveDate
    ? normalizeDateOnly(options.effectiveDate)
    : formatLocalDate(new Date());

  const currentHistory = getMemberUnitHistory(member);
  const updatedHistory: MemberUnitHistoryEntry[] = [];

  // 1. Encerra o período ativo anterior
  let closedPrevious = false;
  for (const entry of currentHistory) {
    if (!entry.endDate && entry.unitId === member.unitId) {
      updatedHistory.push({
        ...entry,
        endDate: effectiveDate,
      });
      closedPrevious = true;
    } else {
      updatedHistory.push({ ...entry });
    }
  }

  if (!closedPrevious && updatedHistory.length > 0) {
    const last = updatedHistory[updatedHistory.length - 1];
    if (!last.endDate) {
      last.endDate = effectiveDate;
    }
  }

  // 2. Adiciona o novo período na unidade de destino
  updatedHistory.push({
    unitId: targetUnitId,
    startDate: effectiveDate,
    notes: options?.notes || 'Transferência de unidade',
  });

  const now = new Date().toISOString();

  return {
    ...member,
    unitId: targetUnitId,
    assignedGroupId: undefined,
    unitHistory: updatedHistory,
    updatedAt: now,
  };
}

export interface UnitPeriodSummary {
  unitId: string;
  unitName: string;
  startDate: string;
  endDate?: string;
  isCurrent: boolean;
  notes?: string;
}

/**
 * Retorna os períodos históricos de vínculo de um membro formatados para exibição.
 */
export function getMemberUnitPeriodsSummary(
  member: Member,
  unitsMap: Map<string, { id: string; name: string }>
): UnitPeriodSummary[] {
  const history = getMemberUnitHistory(member);

  return history.map(entry => {
    const unit = unitsMap.get(entry.unitId);
    const unitName = unit?.name || 'Unidade anterior';
    const isCurrent = !entry.endDate && entry.unitId === member.unitId;

    return {
      unitId: entry.unitId,
      unitName,
      startDate: entry.startDate,
      endDate: entry.endDate,
      isCurrent,
      notes: entry.notes,
    };
  });
}

/**
 * Trata os chamados do membro durante uma transferência entre unidades:
 * - Desvincula chamados da UNIDADE de origem (o chamado permanece em aberto,
 *   com posição vaga, na unidade de origem, sem ser transferido ou atribuído a outrem).
 * - Preserva integralmente os chamados e designações da ESTACA (Módulo SUMO),
 *   pois responsabilidades da Estaca pertencem à Estaca e continuam ativas.
 */
export function handleMemberCallingsOnTransfer(
  store: {
    getUnitCallings: (unitId: string) => UnitCalling[];
    saveUnitCalling: (calling: UnitCalling) => void;
    getStakeCallings?: (stakeId?: string) => StakeCalling[];
    getUnitProfile?: (unitId: string) => UnitProfile | undefined;
    saveUnitProfile?: (profile: UnitProfile) => void;
  },
  memberId: string,
  fromUnitId: string
): { releasedUnitCallingsCount: number; preservedStakeCallingsCount: number } {
  let releasedUnitCallingsCount = 0;

  // 1. Desvincula chamados da unidade de origem deixando posição vaga
  const unitCallings = store.getUnitCallings(fromUnitId);
  for (const c of unitCallings) {
    if (c.memberId === memberId) {
      store.saveUnitCalling({
        ...c,
        memberId: undefined,
        memberName: undefined,
        dateAssigned: undefined,
      });
      releasedUnitCallingsCount++;
    }
  }

  // 2. Limpa posições de liderança no perfil da unidade de origem deixando vaga
  if (typeof store.getUnitProfile === 'function' && typeof store.saveUnitProfile === 'function') {
    const profile = store.getUnitProfile(fromUnitId);
    if (profile?.leadership) {
      let modified = false;
      for (const g of profile.leadership) {
        for (const pos of g.positions) {
          if (pos.memberId === memberId) {
            pos.memberId = undefined;
            pos.name = undefined;
            pos.phone = undefined;
            pos.isOpen = true;
            modified = true;
          }
        }
      }
      if (modified) {
        store.saveUnitProfile({ ...profile, updatedAt: new Date().toISOString() });
      }
    }
  }

  // 3. Chamados da Estaca permanecem intocados
  let preservedStakeCallingsCount = 0;
  if (typeof store.getStakeCallings === 'function') {
    const stakeCallings = store.getStakeCallings();
    preservedStakeCallingsCount = stakeCallings.filter(sc => sc.memberId === memberId && sc.status === 'active').length;
  }

  return {
    releasedUnitCallingsCount,
    preservedStakeCallingsCount,
  };
}

