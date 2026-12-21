import { UnitFamily, Member } from '../types';

export type FamilyAttendanceStatus = 'plena' | 'parcial' | 'ausente';

export interface FamilyMemberAttendanceDetail {
  memberId: string;
  fullName: string;
  role: string;
  presentCount: number;
  totalEligible: number;
  rate: number;
  phone?: string;
}

export interface FamilyAttendanceItem {
  familyId: string;
  familyName: string;
  leaderMemberId?: string;
  leaderName?: string;
  leaderPhone?: string;
  status: FamilyAttendanceStatus;
  totalFamilyMembers: number;
  presentCount: number; // Quantos integrantes vieram a pelo menos 1 reunião
  averageAttendanceRate: number | null; // Média de constância dos integrantes elegíveis (0-100)
  members: FamilyMemberAttendanceDetail[];
}

export interface FamilyAttendanceSummary {
  totalFamilies: number;
  plenasCount: number;
  parciaisCount: number;
  ausentesCount: number;
  plenasPercentage: number;
  parciaisPercentage: number;
  ausentesPercentage: number;
  families: FamilyAttendanceItem[];
}

/**
 * Mapeia os papéis familiares para rótulos legíveis em Português.
 */
export function formatFamilyRole(role: string): string {
  switch (role) {
    case 'pai': return 'Pai';
    case 'mae': return 'Mãe';
    case 'filho': return 'Filho(a)';
    case 'outro': return 'Outro';
    default: return 'Integrante';
  }
}

/**
 * Calcula o engajamento e a participação por núcleos familiares na Reunião Sacramental.
 *
 * Regra Contagem+:
 * - Todos participaram (Plena): Todos os integrantes nominais elegíveis compareceram ao menos uma vez no período.
 * - Parcial: Pelo menos um integrante compareceu, mas outros integrantes elegíveis não compareceram (foco de ministração).
 * - Ausente: Nenhum integrante da família compareceu a nenhuma reunião no período.
 */
export function calculateFamilyAttendanceSummary(
  families: UnitFamily[],
  memberStats: Record<string, { presentCount: number; totalEligible: number }>,
  allMembers: Member[]
): FamilyAttendanceSummary {
  const memberMap = new Map<string, Member>();
  allMembers.forEach(m => memberMap.set(m.id, m));

  const items: FamilyAttendanceItem[] = [];

  for (const fam of families) {
    // Filtra integrantes nominais elegíveis da unidade
    const details: FamilyMemberAttendanceDetail[] = [];

    for (const link of fam.members) {
      const member = memberMap.get(link.memberId);
      if (!member) continue;
      if (member.isFriendOfChurch || member.participatesInAttendance === false) continue;

      const stat = memberStats[link.memberId] || { presentCount: 0, totalEligible: 0 };
      const rate = stat.totalEligible > 0 ? stat.presentCount / stat.totalEligible : 0;

      details.push({
        memberId: member.id,
        fullName: member.fullName,
        role: link.role,
        presentCount: stat.presentCount,
        totalEligible: stat.totalEligible,
        rate,
        phone: member.phone
      });
    }

    if (details.length === 0) continue;

    const presentMembersCount = details.filter(d => d.presentCount > 0).length;
    const eligibleDetails = details.filter(d => d.totalEligible > 0);
    const averageAttendanceRate = eligibleDetails.length > 0
      ? Math.round((eligibleDetails.reduce((acc, d) => acc + d.rate, 0) / eligibleDetails.length) * 100)
      : null;

    let status: FamilyAttendanceStatus = 'ausente';
    if (presentMembersCount === 0) {
      status = 'ausente';
    } else if (presentMembersCount === details.length) {
      // Todos os integrantes compareceram
      status = 'plena';
    } else {
      // Alguns compareceram, outros não
      status = 'parcial';
    }

    const leader = fam.leaderMemberId ? memberMap.get(fam.leaderMemberId) : undefined;

    items.push({
      familyId: fam.id,
      familyName: fam.name ? `Família ${fam.name}` : 'Família sem sobrenome',
      leaderMemberId: fam.leaderMemberId,
      leaderName: leader?.fullName,
      leaderPhone: leader?.phone,
      status,
      totalFamilyMembers: details.length,
      presentCount: presentMembersCount,
      averageAttendanceRate,
      members: details
    });
  }

  // Ordena alfabeticamente por sobrenome da família
  items.sort((a, b) => a.familyName.localeCompare(b.familyName));

  const plenas = items.filter(f => f.status === 'plena');
  const parciais = items.filter(f => f.status === 'parcial');
  const ausentes = items.filter(f => f.status === 'ausente');

  const total = items.length;

  return {
    totalFamilies: total,
    plenasCount: plenas.length,
    parciaisCount: parciais.length,
    ausentesCount: ausentes.length,
    plenasPercentage: total > 0 ? Math.round((plenas.length / total) * 100) : 0,
    parciaisPercentage: total > 0 ? Math.round((parciais.length / total) * 100) : 0,
    ausentesPercentage: total > 0 ? Math.round((ausentes.length / total) * 100) : 0,
    families: items
  };
}
