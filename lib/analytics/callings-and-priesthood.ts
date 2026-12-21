import { getMemberBaptismDate, type NewMemberAttendanceDetail } from './new-member-retention';
import type { Member, UnitCalling } from '../types';

export interface AaronicPriesthoodAnalytics {
  totalMen: number;
  withPriesthoodCount: number;
  withoutPriesthoodCount: number;
  percentage: number;
  withoutPriesthoodList: Member[];
  withPriesthoodList: Member[];
}

export interface NormalizedUnitCalling extends UnitCalling {
  isAutoLinkedToBishop: boolean;
}

export interface MemberCallingsItem {
  member: Member;
  callings: NormalizedUnitCalling[];
}

export interface UnitCallingsAnalytics {
  totalCallings: number;
  occupiedCallings: number;
  vacantCallings: number;
  occupancyRate: number;
  uniquePresentMembers: number;
  membersWithCallingCount: number;
  membersWithMultipleCallingsCount: number;
  presentWithoutCallingCount: number;
  unmatchedOccupiedCallingsCount: number;
  membersWithCallingList: MemberCallingsItem[];
  membersWithMultipleCallingsList: MemberCallingsItem[];
  presentWithoutCallingList: Member[];
  vacantCallingsList: NormalizedUnitCalling[];
  unmatchedOccupiedCallingsList: NormalizedUnitCalling[];
  normalizedCallings: NormalizedUnitCalling[];
  memberCallingsCountById: Record<string, number>;
}

function normalizeMemberName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Calcula o avanço no Sacerdócio Aarônico dos homens recém-conversos na janela de retenção.
 */
export function calculateAaronicPriesthoodAnalytics(
  nominalList: readonly NewMemberAttendanceDetail[]
): AaronicPriesthoodAnalytics {
  const maleNewMembers = nominalList
    .map((item) => item.member)
    .filter((m): m is Member => Boolean(m) && m.gender === 'M' && !m.isFriendOfChurch);

  const withPriesthood = maleNewMembers
    .filter((m) => Boolean(m.hasAaronicPriesthood))
    .sort((a, b) => {
      const dateA = a.aaronicPriesthoodDate || getMemberBaptismDate(a) || '';
      const dateB = b.aaronicPriesthoodDate || getMemberBaptismDate(b) || '';
      return dateB.localeCompare(dateA);
    });

  const withoutPriesthood = maleNewMembers
    .filter((m) => !m.hasAaronicPriesthood)
    .sort((a, b) => {
      const dateA = getMemberBaptismDate(a) || '';
      const dateB = getMemberBaptismDate(b) || '';
      return dateB.localeCompare(dateA);
    });

  const totalMen = maleNewMembers.length;
  const withPriesthoodCount = withPriesthood.length;
  const withoutPriesthoodCount = withoutPriesthood.length;
  const percentage =
    totalMen > 0 ? Math.round((withPriesthoodCount / totalMen) * 100) : 0;

  return {
    totalMen,
    withPriesthoodCount,
    withoutPriesthoodCount,
    percentage,
    withoutPriesthoodList: withoutPriesthood,
    withPriesthoodList: withPriesthood,
  };
}

/**
 * Resolve chamados da unidade, mantendo a ocupação total fiel (incluindo função vinculada ao bispo),
 * listando vagas em aberto e evitando falso-positivo de sobrecarga por espelhamento estatutário (sameAsBispo).
 */
export function calculateUnitCallingsAnalytics(
  rawCallings: readonly UnitCalling[],
  allMembers: readonly Member[],
  memberStats: Record<string, { presentCount: number; totalEligible: number }>,
  uniquePresentMembers: number
): UnitCallingsAnalytics {
  const bispoCalling = rawCallings.find(
    (c) =>
      c.title.toLowerCase() === 'bispo' ||
      c.title.toLowerCase() === 'presidente do ramo' ||
      (c.organization.toLowerCase().includes('bispado') &&
        c.title.toLowerCase().includes('bispo'))
  );

  const callings: NormalizedUnitCalling[] = rawCallings.map((c) => {
    const isAutoLinkedToBishop = Boolean(
      c.sameAsBispo || c.title.toLowerCase().includes('presidente do quórum de sacerdotes')
    );
    if (isAutoLinkedToBishop) {
      return {
        ...c,
        memberId: bispoCalling?.memberId || c.memberId,
        memberName: bispoCalling?.memberName || c.memberName,
        isAutoLinkedToBishop: true,
      };
    }
    return {
      ...c,
      isAutoLinkedToBishop: false,
    };
  });

  const totalCallings = callings.length;
  const isOccupied = (c: NormalizedUnitCalling) =>
    Boolean(c.memberId || (c.memberName && c.memberName.trim().length > 0));

  const occupiedCallingsList = callings.filter(isOccupied);
  const vacantCallingsList = callings
    .filter((c) => !isOccupied(c))
    .sort((a, b) => {
      const orgCmp = a.organization.localeCompare(b.organization, 'pt-BR');
      if (orgCmp !== 0) return orgCmp;
      return a.title.localeCompare(b.title, 'pt-BR');
    });

  const occupiedCallings = occupiedCallingsList.length;
  const vacantCallings = Math.max(0, totalCallings - occupiedCallings);
  const occupancyRate =
    totalCallings > 0 ? Math.round((occupiedCallings / totalCallings) * 100) : 0;

  const memberById = new Map<string, Member>();
  const memberByNormalizedName = new Map<string, Member>();
  for (const m of allMembers) {
    memberById.set(m.id, m);
    const clean = normalizeMemberName(m.fullName);
    if (clean && !memberByNormalizedName.has(clean)) {
      memberByNormalizedName.set(clean, m);
    }
  }

  const memberMap = new Map<string, MemberCallingsItem>();
  const unmatchedOccupiedCallingsList: NormalizedUnitCalling[] = [];

  for (const c of occupiedCallingsList) {
    let matchedMember = c.memberId ? memberById.get(c.memberId) : undefined;
    if (!matchedMember && c.memberName) {
      matchedMember = memberByNormalizedName.get(normalizeMemberName(c.memberName));
    }

    if (matchedMember) {
      const existing = memberMap.get(matchedMember.id);
      if (existing) {
        existing.callings.push(c);
      } else {
        memberMap.set(matchedMember.id, {
          member: matchedMember,
          callings: [c],
        });
      }
    } else {
      unmatchedOccupiedCallingsList.push(c);
    }
  }

  const unmatchedOccupiedCallingsCount = unmatchedOccupiedCallingsList.length;

  const membersWithCalling = Array.from(memberMap.values());
  const membersWithCallingCount = membersWithCalling.length;

  // Exclui o espelhamento automático do bispo como Presidente do Quórum de Sacerdotes do critério de sobrecarga
  const membersWithMultipleCallings = membersWithCalling.filter((item) => {
    const nonLinkedCount = item.callings.filter((c) => !c.isAutoLinkedToBishop).length;
    return nonLinkedCount > 1;
  });

  const sortByPresenceThenName = (a: MemberCallingsItem, b: MemberCallingsItem) => {
    const freqA = memberStats[a.member.id]?.presentCount ?? 0;
    const freqB = memberStats[b.member.id]?.presentCount ?? 0;
    if (freqB !== freqA) return freqB - freqA;
    return a.member.fullName.localeCompare(b.member.fullName, 'pt-BR');
  };

  const sortedMembersWithCalling = [...membersWithCalling].sort(sortByPresenceThenName);
  const sortedMultipleCallings = [...membersWithMultipleCallings].sort(sortByPresenceThenName);

  const presentWithoutCallingList = allMembers
    .filter((m) => !m.isFriendOfChurch && !memberMap.has(m.id))
    .filter((m) => (memberStats[m.id]?.presentCount ?? 0) > 0)
    .sort((a, b) => {
      const freqA = memberStats[a.id]?.presentCount ?? 0;
      const freqB = memberStats[b.id]?.presentCount ?? 0;
      if (freqB !== freqA) return freqB - freqA;
      return a.fullName.localeCompare(b.fullName, 'pt-BR');
    });

  const memberCallingsCountById: Record<string, number> = {};
  memberMap.forEach((item, id) => {
    memberCallingsCountById[id] = item.callings.length;
  });

  return {
    totalCallings,
    occupiedCallings,
    vacantCallings,
    occupancyRate,
    uniquePresentMembers,
    membersWithCallingCount,
    membersWithMultipleCallingsCount: sortedMultipleCallings.length,
    presentWithoutCallingCount: presentWithoutCallingList.length,
    unmatchedOccupiedCallingsCount,
    membersWithCallingList: sortedMembersWithCalling,
    membersWithMultipleCallingsList: sortedMultipleCallings,
    presentWithoutCallingList,
    vacantCallingsList,
    unmatchedOccupiedCallingsList,
    normalizedCallings: callings,
    memberCallingsCountById,
  };
}
