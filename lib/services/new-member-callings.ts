import type { Member, UnitCalling } from '@/lib/types';
import {
  calculateMemberStatusAtDate,
  formatNewMemberMembershipDuration,
  getMemberBaptismDate,
  getNewMemberTenureDays,
} from '@/lib/analytics/member-status';
import {
  adjustCallingTitleGender,
  formatCallingTextForUnit,
} from '@/lib/services/callings';
import type { UnitStakeMemberCalling } from '@/lib/services/stake-leadership-callings';

export interface NewMemberCallingBadge {
  id: string;
  title: string;
  organization: string;
  displayLabel: string;
  isStakeCalling?: boolean;
}

export interface NewMemberCallingOverview {
  memberId: string;
  memberName: string;
  baptismDate?: string;
  tenureDays: number;
  durationLabel: string;
  callings: NewMemberCallingBadge[];
  hasCalling: boolean;
}

const GENERIC_CALLING_TITLES = new Set([
  'presidente',
  'primeiro conselheiro',
  'segundo conselheiro',
  'primeira conselheira',
  'segunda conselheira',
  'primeiro (a) conselheiro (a)',
  'segundo (a) conselheiro (a)',
  'secretário',
  'secretária',
  'secretario',
  'secretaria',
  'secretário (a)',
  'secretário(a)',
  'secretário assistente',
  'secretária assistente',
  'consultor',
  'consultora',
  'especialista',
  'professor',
  'professora',
  'professor(a)',
  'primeiro assistente',
  'segundo assistente',
  'líder de música',
  'pianista',
]);

function normalizePersonName(name?: string | null): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function buildCallingDisplayLabel(title: string, organization: string): string {
  const cleanTitle = title.trim();
  const cleanOrg = organization.trim();
  if (!cleanOrg) return cleanTitle;

  const normTitle = cleanTitle.toLowerCase();
  const normOrg = cleanOrg.toLowerCase();

  if (GENERIC_CALLING_TITLES.has(normTitle) && !normTitle.includes(normOrg)) {
    return `${cleanTitle} — ${cleanOrg}`;
  }

  return cleanTitle;
}

function matchesMember(
  member: Member,
  normalizedMemberName: string,
  callingMemberId?: string,
  callingMemberName?: string
): boolean {
  if (callingMemberId) {
    return callingMemberId === member.id;
  }
  return Boolean(
    callingMemberName?.trim() &&
      normalizePersonName(callingMemberName) === normalizedMemberName
  );
}

/**
 * Monta o resumo dos Membros Novos (batizados há menos de 1 ano) da unidade,
 * informando tempo de membro e o(s) chamado(s) atribuído(s) ou ausência de chamado.
 */
export function getNewMembersCallingOverview(params: {
  members: Member[];
  unitCallings: UnitCalling[];
  stakeCallings?: UnitStakeMemberCalling[];
  isRamo?: boolean;
  referenceDate?: string | Date;
}): NewMemberCallingOverview[] {
  const {
    members,
    unitCallings,
    stakeCallings = [],
    isRamo = false,
    referenceDate = new Date(),
  } = params;

  const list: NewMemberCallingOverview[] = [];

  for (const member of members) {
    if (calculateMemberStatusAtDate(member, referenceDate) !== 'novo_membro') {
      continue;
    }

    const durationLabel = formatNewMemberMembershipDuration(member, referenceDate);
    if (!durationLabel) continue;

    const tenureDays = getNewMemberTenureDays(member, referenceDate) ?? 0;
    const normalizedMemberName = normalizePersonName(member.fullName);

    const badges: NewMemberCallingBadge[] = [];
    const seenKeys = new Set<string>();

    for (const calling of unitCallings) {
      if (!calling.memberName?.trim() && !calling.memberId) continue;
      if (
        !matchesMember(
          member,
          normalizedMemberName,
          calling.memberId,
          calling.memberName
        )
      ) {
        continue;
      }

      const rawTitle = formatCallingTextForUnit(calling.title, isRamo);
      const genderTitle = adjustCallingTitleGender(rawTitle, member.gender);
      const formattedOrg = formatCallingTextForUnit(calling.organization, isRamo);
      const displayLabel = buildCallingDisplayLabel(genderTitle, formattedOrg);
      const dedupeKey = `unit:::${displayLabel.toLowerCase()}`;

      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        badges.push({
          id: calling.id,
          title: genderTitle,
          organization: formattedOrg,
          displayLabel,
          isStakeCalling: false,
        });
      }
    }

    for (const sc of stakeCallings) {
      if (
        !matchesMember(member, normalizedMemberName, sc.memberId, sc.memberName)
      ) {
        continue;
      }

      const displayLabel = buildCallingDisplayLabel(sc.callingTitle, sc.topic);
      const dedupeKey = `stake:::${displayLabel.toLowerCase()}`;

      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        badges.push({
          id: sc.id,
          title: sc.callingTitle,
          organization: sc.topic,
          displayLabel: `${displayLabel} (Estaca)`,
          isStakeCalling: true,
        });
      }
    }

    list.push({
      memberId: member.id,
      memberName: member.fullName,
      baptismDate: getMemberBaptismDate(member),
      tenureDays,
      durationLabel,
      callings: badges,
      hasCalling: badges.length > 0,
    });
  }

  return list.sort((a, b) => {
    if (a.tenureDays !== b.tenureDays) return a.tenureDays - b.tenureDays;
    return a.memberName.localeCompare(b.memberName, 'pt-BR');
  });
}
