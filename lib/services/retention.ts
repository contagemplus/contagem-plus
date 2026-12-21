import { AttendanceRecord, AttendanceSession, Member } from '../types';
import { buildMemberAttendanceTimeline, calculateMemberRecentSummary } from '@/lib/analytics/member-attendance';

export interface AbsentMember extends Member {
  consecutiveAbsences: number;
  lastPresenceDate?: string | null;
}

export interface ReturnedMember extends Member {
  priorAbsences: number;
  returnSessionIndex: number;
  lastPresenceDate?: string | null;
}

export interface DropMember extends Member {
  antesPresentes: number;
  antesSize: number;
  agoraPresentes: number;
  agoraSize: number;
  agoraFaltas: number;
  lastPresenceDate?: string | null;
}

export interface RetentionResults {
  noRecentPresenceMembers: AbsentMember[];
  returnedRecentMembers: ReturnedMember[];
  dropRecentMembers: DropMember[];
  noRecentPresence: number;
  returnedRecent: number;
  dropRecent: number;
}

/**
 * Lógica Avançada de Retenção e Acompanhamento:
 * - Filtro Base: APENAS membros atualmente na lista de frequência (participatesInAttendance === true).
 * - Analisa apenas reuniões elegíveis concluídas (linha do tempo individual por membro).
 * - Regra "Sem presença": Membros com 4 ou mais reuniões elegíveis consecutivas mais recentes sem presença.
 * - Regra "Retornaram": Membros que ficaram 4+ reuniões elegíveis ausentes, mas registraram presença em uma das últimas 3 reuniões elegíveis.
 * - Regra "Sinal de queda recente": Queda de frequência considerável analisando período anterior vs recente de reuniões elegíveis.
 */
export function calculateRetentionAlerts(
  members: Member[],
  sessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[]
): RetentionResults {
  // Filtro Base: Apenas membros na lista de frequência atual
  const activeMembers = members.filter(m => m.participatesInAttendance);

  if (activeMembers.length === 0) {
    return {
      noRecentPresenceMembers: [],
      returnedRecentMembers: [],
      dropRecentMembers: [],
      noRecentPresence: 0,
      returnedRecent: 0,
      dropRecent: 0
    };
  }

  const noRecentList: AbsentMember[] = [];
  const returnedList: ReturnedMember[] = [];
  const dropList: DropMember[] = [];

  for (const member of activeMembers) {
    // 1. Montar a timeline individual de reuniões elegíveis, já ordenada (mais recente -> mais antiga)
    const timeline = buildMemberAttendanceTimeline(member.id, sessions, getRecordsForSession);


    const summary = calculateMemberRecentSummary(timeline);

    // Regra "Sem presença": 4 ou mais reuniões elegíveis consecutivas até a data atual sem presença
    // summary.meetingsSinceLastPresence já cobre tanto "ausências consecutivas mais recentes" 
    // quanto "total de elegíveis se nunca veio"
    if (summary.meetingsSinceLastPresence !== null && summary.meetingsSinceLastPresence >= 4) {
      // Allow if they have history OR if they have no history but were recently added/have history
      const hasHistory = summary.hasAnyPresence;
      const isNewWithNoHistory = !hasHistory && timeline.length >= 4;
      
      if (hasHistory || isNewWithNoHistory) {
        noRecentList.push({
          ...member,
          consecutiveAbsences: summary.meetingsSinceLastPresence,
          lastPresenceDate: summary.lastPresenceDate
        });
      }
      continue;
    }

    // 2. Regra "Retornaram" (Retorno Observado)
    // Identificar presença em uma das 3 reuniões elegíveis mais recentes (índices 0, 1 ou 2 na timeline)
    // que tenha sido precedida por 4+ reuniões elegíveis consecutivas sem presença.
    const maxReturnCheck = Math.min(2, timeline.length - 1);
    let foundReturn = false;

    for (let ret = 0; ret <= maxReturnCheck; ret++) {
      if (timeline[ret].present) {
        // Contar ausências consecutivas imediatamente anteriores a essa presença
        let absencesPrior = 0;
        let hadPreviousPresence = false;
        for (let j = ret + 1; j < timeline.length; j++) {
          if (!timeline[j].present) {
            absencesPrior++;
          } else {
            hadPreviousPresence = true;
            break;
          }
        }
        
        if (absencesPrior >= 4 && hadPreviousPresence) {
          returnedList.push({
            ...member,
            priorAbsences: absencesPrior,
            returnSessionIndex: ret,
            lastPresenceDate: timeline[ret].session.sessionDate
          });
          foundReturn = true;
          break; 
        }
      }
    }

    if (foundReturn) {
      continue;
    }

    // 3. Regra "Sinal de Queda Recente"
    // Período recente: até 4 reuniões elegíveis (mínimo 3).
    // Período anterior: até 4 reuniões elegíveis anteriores ao período recente (mínimo 3).
    const agoraSize = Math.min(4, timeline.length);
    const antesSize = Math.min(4, Math.max(0, timeline.length - 4));

    if (agoraSize >= 3 && antesSize >= 3) {
      let agoraPresentes = 0;
      for (let i = 0; i < agoraSize; i++) {
        if (timeline[i].present) agoraPresentes++;
      }
      
      let antesPresentes = 0;
      for (let i = agoraSize; i < agoraSize + antesSize; i++) {
        if (timeline[i].present) antesPresentes++;
      }
      
      const agoraFaltas = agoraSize - agoraPresentes;
      
      if ((antesPresentes / antesSize) >= 0.75 && (agoraFaltas / agoraSize) >= 0.5) {
        dropList.push({
          ...member,
          antesPresentes,
          antesSize,
          agoraPresentes,
          agoraSize,
          agoraFaltas,
          lastPresenceDate: summary.lastPresenceDate
        });
      }
    }
  }

  // Ordenações:
  noRecentList.sort((a, b) => b.consecutiveAbsences - a.consecutiveAbsences || a.fullName.localeCompare(b.fullName, 'pt-BR'));
  returnedList.sort((a, b) => a.returnSessionIndex - b.returnSessionIndex || a.fullName.localeCompare(b.fullName, 'pt-BR'));
  dropList.sort((a, b) => b.agoraSize - b.agoraPresentes - (a.agoraSize - a.agoraPresentes) || a.fullName.localeCompare(b.fullName, 'pt-BR'));

  return {
    noRecentPresenceMembers: noRecentList,
    returnedRecentMembers: returnedList,
    dropRecentMembers: dropList,
    noRecentPresence: noRecentList.length,
    returnedRecent: returnedList.length,
    dropRecent: dropList.length
  };
}
