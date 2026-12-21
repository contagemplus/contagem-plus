import { db } from '../storage';
import type {
  ConferenceConfirmationResponse,
  Member,
  UnitCalling,
} from '../types';
import {
  adjustCallingTitleGender,
  formatCallingTextForUnit,
} from './callings';
import { getGestaoPresidencyAndCouncil } from './stake-leadership-callings';

export const CONFERENCE_CALLING_CATEGORIES = [
  'Presidência da Estaca',
  'Sumo Conselho',
  'Bispado',
  'Presidência do Ramo',
  'Quórum de Élderes',
  'Sociedade de Socorro',
  'Rapazes',
  'Moças',
  'Primária',
  'Escola Dominical',
  'Líder de Missão',
  'Líder de Templo e História da Família',
] as const;

export type ConferenceCallingCategory =
  | (typeof CONFERENCE_CALLING_CATEGORIES)[number]
  | 'Outros chamados';

export interface ResolvedConferenceCalling {
  id: string;
  title: string;
  organization: string;
  subtopic?: string;
  displayLabel: string;
  category: ConferenceCallingCategory;
  isStakeCalling: boolean;
}

const GENERIC_CALLING_TITLES = new Set([
  'presidente',
  'primeiro conselheiro',
  'segundo conselheiro',
  'primeira conselheira',
  'segunda conselheira',
  'primeiro (a) conselheiro (a)',
  'segundo (a) conselheiro (a)',
  'secretario',
  'secretaria',
  'secretario (a)',
  'secretario(a)',
  'secretario assistente',
  'secretaria assistente',
  'secretaria adjunta',
  'secretario adjunto',
  'consultor',
  'consultora',
  'especialista',
  'professor',
  'professora',
  'professor(a)',
  'primeiro assistente',
  'segundo assistente',
  'lider de musica',
  'pianista',
  'lider de atividades',
  'lider do comite',
]);

function normalizeText(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function formatUnitSpecificCallingText(
  rawText: string,
  isRamo: boolean
): string {
  let text = formatCallingTextForUnit(rawText, isRamo);
  if (isRamo) {
    text = text
      .replace(/\bBispo\b/gi, 'Presidente do Ramo')
      .replace(/\bno Bispado\b/gi, 'na Presidência do Ramo')
      .replace(/\bdo Bispado\b/gi, 'da Presidência do Ramo')
      .replace(/\bBispado e Secretários\b/gi, 'Presidência do Ramo e Secretários')
      .replace(/\bBispado\b/gi, 'Presidência do Ramo');
  }
  return text;
}

function buildCallingDisplayLabel(
  title: string,
  organization: string,
  isStakeCalling: boolean
): string {
  const cleanTitle = title.trim();
  const cleanOrg = organization.trim();
  const normTitle = normalizeText(cleanTitle);
  const normOrg = normalizeText(cleanOrg);

  let baseLabel = cleanTitle;
  if (
    cleanOrg &&
    GENERIC_CALLING_TITLES.has(normTitle) &&
    !normTitle.includes(normOrg)
  ) {
    baseLabel = `${cleanTitle} — ${cleanOrg}`;
  }

  if (isStakeCalling && !normalizeText(baseLabel).includes('estaca')) {
    return `${baseLabel} (Estaca)`;
  }
  return baseLabel;
}

/**
 * Classifica um chamado (da base da Estaca ou da base da Unidade) em uma das
 * 12 categorias oficiais solicitadas pelos líderes + 'Outros chamados'.
 */
export function classifyCallingCategory(params: {
  organization: string;
  subtopic?: string;
  title: string;
  isStakeCalling: boolean;
  isRamoUnit?: boolean;
}): ConferenceCallingCategory {
  const org = normalizeText(params.organization);
  const sub = normalizeText(params.subtopic);
  const title = normalizeText(params.title);

  if (params.isStakeCalling) {
    if (org.includes('presidencia da estaca')) {
      return 'Presidência da Estaca';
    }
    if (org.includes('sumo conselho') || title.includes('sumo conselheiro')) {
      return 'Sumo Conselho';
    }
    if (org.includes('sociedade de socorro')) {
      return 'Sociedade de Socorro';
    }
    if (org.includes('rapazes') || org.includes('sacerdocio aaronico')) {
      return 'Rapazes';
    }
    if (org.includes('mocas')) {
      return 'Moças';
    }
    if (org.includes('primaria')) {
      return 'Primária';
    }
    if (org.includes('escola dominical')) {
      return 'Escola Dominical';
    }
    if (
      org.includes('templo') ||
      org.includes('historia da familia') ||
      title.includes('templo e historia da familia')
    ) {
      return 'Líder de Templo e História da Família';
    }
    if (
      org.includes('missao') ||
      org.includes('missionar') ||
      title.includes('lider de missao') ||
      title.includes('lider da missao')
    ) {
      return 'Líder de Missão';
    }
    if (
      org.includes('estaca') &&
      (title.includes('presidente da estaca') ||
        title.includes('secretario da estaca') ||
        title.includes('secretario executivo da estaca'))
    ) {
      return 'Presidência da Estaca';
    }
    return 'Outros chamados';
  }

  // Base da Unidade
  if (org.includes('membros do sumo') || org.includes('sumo conselho') || title.includes('sumo conselheiro')) {
    return 'Sumo Conselho';
  }
  if (org.includes('presidencia do ramo') || title.includes('presidente do ramo')) {
    return 'Presidência do Ramo';
  }
  if (org.includes('bispado')) {
    return params.isRamoUnit || title.includes('ramo')
      ? 'Presidência do Ramo'
      : 'Bispado';
  }
  if (org.includes('quorum de elderes')) {
    return 'Quórum de Élderes';
  }
  if (org.includes('sociedade de socorro') || title.includes('sociedade de socorro')) {
    return 'Sociedade de Socorro';
  }
  if (org.includes('rapazes') || org.includes('sacerdocio aaronico') || sub.includes('sacerdotes') || sub.includes('mestres') || sub.includes('diaconos')) {
    return 'Rapazes';
  }
  if (org.includes('mocas')) {
    return 'Moças';
  }
  if (org.includes('primaria')) {
    return 'Primária';
  }
  if (org.includes('escola dominical')) {
    return 'Escola Dominical';
  }
  if (
    org.includes('missionarios') ||
    org.includes('missao') ||
    title.includes('lider da missao') ||
    title.includes('lider de missao') ||
    title.includes('missionario da ala') ||
    title.includes('missionario do ramo') ||
    title.includes('missionaria da ala') ||
    title.includes('missionaria do ramo')
  ) {
    return 'Líder de Missão';
  }
  if (
    org.includes('templo') ||
    org.includes('historia da familia') ||
    title.includes('templo e historia da familia')
  ) {
    return 'Líder de Templo e História da Família';
  }

  return 'Outros chamados';
}

function matchesMemberCalling(
  member: Member | undefined,
  normalizedResponseName: string,
  callingMemberId?: string,
  callingMemberName?: string
): boolean {
  if (member && callingMemberId && callingMemberId === member.id) {
    return true;
  }
  const normCallingName = normalizeText(callingMemberName);
  if (!normCallingName) return false;
  if (member && normalizeText(member.fullName) === normCallingName) {
    return true;
  }
  return Boolean(normalizedResponseName && normCallingName === normalizedResponseName);
}

/**
 * Resolve em lote o(s) chamado(s) atual(is) de cada confirmação na lista
 * consultando tanto os chamados da Estaca (Presidência, Sumo e Auxiliares)
 * quanto os chamados das Unidades da Estaca.
 */
export function buildConferenceResponseCallingsMap(
  responses: ConferenceConfirmationResponse[],
  stakeId: string
): Map<string, ResolvedConferenceCalling[]> {
  const result = new Map<string, ResolvedConferenceCalling[]>();
  if (responses.length === 0) return result;

  const units = db.getUnitsByStake(stakeId).filter((u) => u.active !== false);
  const unitById = new Map(units.map((u) => [u.id, u]));
  const unitByNormName = new Map(units.map((u) => [normalizeText(u.name), u]));

  const allMembers = db.getMembers();
  const memberById = new Map(allMembers.map((m) => [m.id, m]));
  const unitMembersByUnitId = new Map<string, Member[]>();
  for (const u of units) {
    unitMembersByUnitId.set(
      u.id,
      allMembers.filter((m) => m.unitId === u.id)
    );
  }

  // Chamados da Estaca (Gestão + Lista Auxiliar)
  const { presidencyGroup, highCouncilGroup } = getGestaoPresidencyAndCouncil(stakeId);
  const gestaoCallings: UnitCalling[] = [
    ...presidencyGroup.directCallings,
    ...presidencyGroup.subgroups.flatMap((sg) => sg.callings),
    ...highCouncilGroup.directCallings,
  ].filter((c) => Boolean(c.memberName?.trim() || c.memberId));

  const auxiliaryStakeCallings = (db.getStakeLeadershipCallings?.(stakeId) || []).filter(
    (c) =>
      Boolean(c.memberName?.trim() || c.memberId) &&
      c.organization !== 'Presidência da Estaca' &&
      c.organization !== 'Sumo Conselho'
  );

  // Cache de chamados por unidade
  const unitCallingsByUnitId = new Map<string, UnitCalling[]>();
  for (const u of units) {
    const uCallings = (db.getUnitCallings?.(u.id) || []).filter((c) =>
      Boolean(c.memberName?.trim() || c.memberId)
    );
    unitCallingsByUnitId.set(u.id, uCallings);
  }

  for (const resp of responses) {
    const normRespName = normalizeText(resp.memberName);
    const normRespUnit = normalizeText(resp.unitName);

    let matchedMember = resp.matchedMemberId
      ? memberById.get(resp.matchedMemberId)
      : undefined;

    const unitFromName =
      normRespUnit && normRespUnit !== normalizeText('Visitante / Outra unidade')
        ? unitByNormName.get(normRespUnit)
        : undefined;

    if (!matchedMember && unitFromName && normRespName) {
      const candidates = (unitMembersByUnitId.get(unitFromName.id) || []).filter(
        (m) => normalizeText(m.fullName) === normRespName
      );
      if (candidates.length === 1) {
        matchedMember = candidates[0];
      }
    }

    const effectiveUnit = matchedMember
      ? unitById.get(matchedMember.unitId) || unitFromName
      : unitFromName;

    const resolvedList: ResolvedConferenceCalling[] = [];
    const seenKeys = new Set<string>();
    let hasStakeHighCouncil = false;

    const pushCalling = (item: ResolvedConferenceCalling) => {
      const dedupeKey = `${item.category}:::${normalizeText(item.displayLabel)}`;
      if (seenKeys.has(dedupeKey)) return;
      seenKeys.add(dedupeKey);
      resolvedList.push(item);
    };

    // 1. Chamados da Gestão da Estaca (Presidência da Estaca + Sumo Conselho)
    for (const sc of gestaoCallings) {
      if (!matchesMemberCalling(matchedMember, normRespName, sc.memberId, sc.memberName)) {
        continue;
      }
      // Se matching por nome sem ID de membro e ambos têm unidade distinta informada, evita homônimo de outra ala
      if (
        !matchedMember &&
        effectiveUnit &&
        sc.memberUnitId &&
        sc.memberUnitId !== effectiveUnit.id
      ) {
        continue;
      }
      const adjustedTitle = adjustCallingTitleGender(sc.title, matchedMember?.gender);
      const category = classifyCallingCategory({
        organization: sc.organization,
        subtopic: sc.subtopic,
        title: adjustedTitle,
        isStakeCalling: true,
      });
      if (category === 'Sumo Conselho') {
        hasStakeHighCouncil = true;
      }
      pushCalling({
        id: sc.id,
        title: adjustedTitle,
        organization: sc.organization,
        subtopic: sc.subtopic,
        displayLabel: buildCallingDisplayLabel(adjustedTitle, sc.organization, true),
        category,
        isStakeCalling: true,
      });
    }

    // 2. Outros chamados da Estaca (Auxiliares / Gerais)
    for (const sc of auxiliaryStakeCallings) {
      if (!matchesMemberCalling(matchedMember, normRespName, sc.memberId, sc.memberName)) {
        continue;
      }
      if (
        !matchedMember &&
        effectiveUnit &&
        sc.memberUnitId &&
        sc.memberUnitId !== effectiveUnit.id
      ) {
        continue;
      }
      const adjustedTitle = adjustCallingTitleGender(sc.title, matchedMember?.gender);
      const category = classifyCallingCategory({
        organization: sc.organization,
        subtopic: sc.subtopic,
        title: adjustedTitle,
        isStakeCalling: true,
      });
      pushCalling({
        id: sc.id,
        title: adjustedTitle,
        organization: sc.organization,
        subtopic: sc.subtopic,
        displayLabel: buildCallingDisplayLabel(adjustedTitle, sc.organization, true),
        category,
        isStakeCalling: true,
      });
    }

    // 3. Chamados na Unidade
    if (effectiveUnit) {
      const isRamo = effectiveUnit.name.toLowerCase().includes('ramo');
      const unitCallings = unitCallingsByUnitId.get(effectiveUnit.id) || [];

      for (const uc of unitCallings) {
        if (!matchesMemberCalling(matchedMember, normRespName, uc.memberId, uc.memberName)) {
          continue;
        }

        const isMembrosDoSumo = normalizeText(uc.organization).includes('membros do sumo');
        const isPlaceholderSumoTitle =
          normalizeText(uc.title) === 'unidade' ||
          normalizeText(uc.title) === 'quorum de elderes';

        if (isMembrosDoSumo && isPlaceholderSumoTitle) {
          if (hasStakeHighCouncil) {
            continue;
          }
        }

        const rawTitle =
          isMembrosDoSumo && isPlaceholderSumoTitle
            ? 'Sumo Conselheiro'
            : formatUnitSpecificCallingText(uc.title, isRamo);
        const adjustedTitle = adjustCallingTitleGender(rawTitle, matchedMember?.gender);
        const formattedOrg = formatUnitSpecificCallingText(uc.organization, isRamo);
        const category = classifyCallingCategory({
          organization: uc.organization,
          subtopic: uc.subtopic,
          title: adjustedTitle,
          isStakeCalling: false,
          isRamoUnit: isRamo,
        });

        pushCalling({
          id: uc.id,
          title: adjustedTitle,
          organization: formattedOrg,
          subtopic: uc.subtopic,
          displayLabel: buildCallingDisplayLabel(adjustedTitle, formattedOrg, false),
          category,
          isStakeCalling: false,
        });
      }
    }

    result.set(resp.id, resolvedList);
  }

  return result;
}

export function resolveConferenceResponseCallings(
  response: ConferenceConfirmationResponse,
  stakeId: string
): ResolvedConferenceCalling[] {
  return buildConferenceResponseCallingsMap([response], stakeId).get(response.id) || [];
}
