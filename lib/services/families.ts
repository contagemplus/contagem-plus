import { Member, UnitFamily, FamilyRole, FamilyMemberLink, Gender, AttendanceRecord } from '../types';
import { normalizeSearchString, matchesNormalizedSearch } from '../utils/member-search';
import { calculateAge } from '../utils';
import { generateId } from '../utils/id';
import { formatBrazilianFamilyName } from '../utils/name-formatting';

export interface FamilyMemberDetail {
  member: Member;
  role: FamilyRole;
  isLeader: boolean;
}

export interface FamilyWithDetails {
  family: UnitFamily;
  displayName: string;
  leader?: Member;
  members: FamilyMemberDetail[];
}

export interface FamilyCandidate {
  member: Member;
  existingFamily?: UnitFamily;
  matchesSurname: boolean;
}

/**
 * Validação obrigatória do sobrenome da família.
 * Deve ser informado apenas um sobrenome, sem nomes compostos ou múltiplos sobrenomes.
 * Ex: Válidos: "Lopes", "Silva", "Oliveira".
 *     Inválidos: "Silva Santos", "de Oliveira", "Lopes Vicente".
 */
export function validateFamilySurname(surname?: string | null): {
  isValid: boolean;
  error?: string;
  formattedName: string;
} {
  const trimmed = (surname || '').trim();
  if (!trimmed) {
    return {
      isValid: false,
      error: 'Informe o sobrenome da família.',
      formattedName: '',
    };
  }

  // Verifica múltiplos sobrenomes ou espaços
  if (/\s/.test(trimmed)) {
    return {
      isValid: false,
      error: 'Informe apenas um sobrenome, sem nomes compostos (ex: Lopes, Silva, Oliveira).',
      formattedName: '',
    };
  }

  // Apenas letras, apóstrofo ou hífen
  if (!/^[\p{L}'-]+$/u.test(trimmed)) {
    return {
      isValid: false,
      error: 'O sobrenome deve conter apenas letras.',
      formattedName: '',
    };
  }

  // Formatação: Primeira letra maiúscula, restante minúscula (respeitando apóstrofo/hífen)
  const formattedName = formatBrazilianFamilyName(trimmed);
  return {
    isValid: true,
    formattedName,
  };
}

/**
 * Resolve o nome de exibição da família para a unidade.
 * Regra:
 * - Se existir apenas UMA família com esse sobrenome na unidade: exibir apenas o sobrenome (ex: "Lopes").
 * - Se existirem DUAS ou mais famílias com o mesmo sobrenome: diferenciar pelo líder (ex: "Lopes · Vicente", "Lopes · Marcos").
 * - Se líderes compartilharem o mesmo primeiro nome: utilizar primeiro nome e último sobrenome do líder
 *   (ex: "Lopes · Vicente Silva" e "Lopes · Vicente Ferreira").
 */
export function getFamilyDisplayName(
  family: UnitFamily,
  allUnitFamilies: readonly UnitFamily[],
  membersMap: Map<string, Member>
): string {
  const normName = normalizeSearchString(family.name);
  const matchingFamilies = allUnitFamilies.filter(
    f => normalizeSearchString(f.name) === normName
  );

  // Sem duplicidade de sobrenome na unidade: apenas o sobrenome
  if (matchingFamilies.length <= 1) {
    return family.name;
  }

  const currentLeader = family.leaderMemberId ? membersMap.get(family.leaderMemberId) : undefined;
  if (!currentLeader) {
    return family.name;
  }

  // Coleta os primeiros nomes de todos os líderes das famílias com mesmo sobrenome
  const leadersWithFirstNames = matchingFamilies.map(f => {
    const leader = f.leaderMemberId ? membersMap.get(f.leaderMemberId) : undefined;
    const tokens = leader ? leader.fullName.trim().split(/\s+/).filter(Boolean) : [];
    const firstName = tokens[0] || '';
    const lastName = tokens.length > 1 ? tokens[tokens.length - 1] : '';
    return {
      familyId: f.id,
      firstName,
      lastName,
      fullName: leader?.fullName || '',
    };
  });

  const currentTokens = currentLeader.fullName.trim().split(/\s+/).filter(Boolean);
  const currentFirstName = currentTokens[0] || '';

  // Verifica se o primeiro nome do líder atual é único entre as famílias duplicadas
  const countSameFirstName = leadersWithFirstNames.filter(
    l => normalizeSearchString(l.firstName) === normalizeSearchString(currentFirstName)
  ).length;

  if (countSameFirstName <= 1 && currentFirstName) {
    return `${family.name} · ${currentFirstName}`;
  }

  // Se o primeiro nome for igual, desempata com primeiro nome + último sobrenome
  if (currentTokens.length > 1) {
    const currentLastName = currentTokens[currentTokens.length - 1];
    return `${family.name} · ${currentFirstName} ${currentLastName}`;
  }

  return `${family.name} · ${currentLeader.fullName}`;
}

/**
 * Ordenação familiar consistente dos integrantes:
 * Prioridade:
 * 1. Pai
 * 2. Mãe
 * 3. Filhos (idade mais velhos primeiro; empate: gênero 'M' depois 'F'; empate: ordem alfabética; fallback se sem idade: alfabética)
 * 4. Outros
 */
export function compareFamilyMembers(
  a: { member: Member; role: FamilyRole },
  b: { member: Member; role: FamilyRole }
): number {
  const rolePriority: Record<FamilyRole, number> = {
    pai: 1,
    mae: 2,
    filho: 3,
    outro: 4,
  };

  const pA = rolePriority[a.role] ?? 99;
  const pB = rolePriority[b.role] ?? 99;

  if (pA !== pB) {
    return pA - pB;
  }

  // Ambos são filhos:
  if (a.role === 'filho') {
    const ageA = calculateAge(a.member);
    const ageB = calculateAge(b.member);

    // Ambos possuem idade calculada
    if (ageA !== null && ageB !== null) {
      if (ageA !== ageB) {
        // Mais velhos antes dos mais novos
        return ageB - ageA;
      }
      // Empate na idade: gênero ('M' antes de 'F')
      if (a.member.gender !== b.member.gender) {
        return a.member.gender === 'M' ? -1 : 1;
      }
      // Empate no gênero: ordem alfabética
      return a.member.fullName.localeCompare(b.member.fullName, 'pt-BR');
    }

    // Apenas um possui idade conhecida: o que tem idade vem primeiro
    if (ageA !== null && ageB === null) return -1;
    if (ageA === null && ageB !== null) return 1;

    // Ambos sem informação de idade: fallback ordem alfabética
    return a.member.fullName.localeCompare(b.member.fullName, 'pt-BR');
  }

  // Pai, Mãe ou Outro: ordem alfabética
  return a.member.fullName.localeCompare(b.member.fullName, 'pt-BR');
}

/**
 * Ordena a lista de integrantes com base na hierarquia familiar.
 */
export function sortFamilyMembers<T extends { member: Member; role: FamilyRole }>(
  members: T[]
): T[] {
  return [...members].sort(compareFamilyMembers);
}

/**
 * Rótulo humanizado para o papel familiar, considerando gênero se disponível.
 */
export function formatFamilyRoleLabel(role: FamilyRole, gender?: Gender): string {
  switch (role) {
    case 'pai':
      return 'Pai';
    case 'mae':
      return 'Mãe';
    case 'filho':
      if (gender === 'F') return 'Filha';
      if (gender === 'M') return 'Filho';
      return 'Filho(a)';
    case 'outro':
      return 'Outro';
    default:
      return 'Integrante';
  }
}

/**
 * Retorna candidatos da unidade para adicionar a uma família com ordenação prioritária:
 * 1. Pessoas que possuem o sobrenome da família no nome
 * 2. Pessoas que participam da frequência da unidade
 * 3. Ordem alfabética
 * Não oculta nenhum membro da unidade.
 */
export function getFamilyMemberCandidates(
  allUnitMembers: readonly Member[],
  familySurname: string,
  currentFamilyMemberIds: ReadonlySet<string>,
  allUnitFamilies: readonly UnitFamily[],
  unitId: string
): FamilyCandidate[] {
  const normSurname = normalizeSearchString(familySurname);

  // Filtro de segurança: garantir que apenas membros da mesma unidade sejam considerados
  const validUnitMembers = allUnitMembers.filter(m => m.unitId === unitId);

  // Mapeia qual membro já está em qual família na unidade
  const memberFamilyMap = new Map<string, UnitFamily>();
  for (const fam of allUnitFamilies) {
    for (const link of fam.members) {
      memberFamilyMap.set(link.memberId, fam);
    }
  }

  const candidates: FamilyCandidate[] = [];

  for (const member of validUnitMembers) {
    // Ignora membros que já estão adicionados na família atual
    if (currentFamilyMemberIds.has(member.id)) continue;

    const normFullName = normalizeSearchString(member.fullName);
    const tokens = normFullName.split(' ').filter(Boolean);
    const matchesSurname = Boolean(
      normSurname && tokens.some(token => token === normSurname || token.includes(normSurname))
    );

    candidates.push({
      member,
      existingFamily: memberFamilyMap.get(member.id),
      matchesSurname,
    });
  }

  // Ordenação de prioridade
  candidates.sort((a, b) => {
    // 1. Prioridade por correspondência do sobrenome informado
    if (a.matchesSurname !== b.matchesSurname) {
      return a.matchesSurname ? -1 : 1;
    }

    // 2. Prioridade por participar da lista de frequência da unidade
    if (a.member.participatesInAttendance !== b.member.participatesInAttendance) {
      return a.member.participatesInAttendance ? -1 : 1;
    }

    // 3. Ordem alfabética
    return a.member.fullName.localeCompare(b.member.fullName, 'pt-BR');
  });

  return candidates;
}

/**
 * Retorna os detalhes completos de uma família, com integrantes ordenados e nomes resolvidos.
 */
export function getFamilyWithDetails(
  family: UnitFamily,
  allUnitFamilies: readonly UnitFamily[],
  membersMap: Map<string, Member>
): FamilyWithDetails {
  const displayName = getFamilyDisplayName(family, allUnitFamilies, membersMap);
  const leader = family.leaderMemberId ? membersMap.get(family.leaderMemberId) : undefined;

  const memberDetails: FamilyMemberDetail[] = [];
  for (const link of family.members) {
    const member = membersMap.get(link.memberId);
    if (member && member.unitId === family.unitId) {
      memberDetails.push({
        member,
        role: link.role,
        isLeader: Boolean(family.leaderMemberId && link.memberId === family.leaderMemberId),
      });
    }
  }

  const sortedMembers = sortFamilyMembers(memberDetails);

  return {
    family,
    displayName,
    leader,
    members: sortedMembers,
  };
}

/**
 * Busca inteligente em famílias por sobrenome ou por integrante.
 */
export function searchFamilies(
  families: readonly FamilyWithDetails[],
  query?: string | null
): FamilyWithDetails[] {
  if (!query || !query.trim()) return [...families];
  const normalizedQuery = normalizeSearchString(query);

  return families.filter(item => {
    // Busca pelo sobrenome ou nome exibido da família
    if (matchesNormalizedSearch(item.family.name, normalizedQuery)) return true;
    if (matchesNormalizedSearch(item.displayName, normalizedQuery)) return true;

    // Busca pelos integrantes da família
    return item.members.some(m => matchesNormalizedSearch(m.member.fullName, normalizedQuery));
  });
}

export interface PresentFamilyGroup {
  family: UnitFamily;
  displayName: string;
  members: Member[];
  totalMembersCount: number;
  absentCount: number;
}

export interface GroupedPresentMembers {
  familyGroups: PresentFamilyGroup[];
  individualMembers: Member[];
}

export interface AttendanceFamilyGroup {
  family: UnitFamily;
  displayName: string;
  records: AttendanceRecord[];
  presentCount: number;
  absentCount: number;
  totalMembersCount: number;
}

export interface GroupedAttendanceRecords {
  familyGroups: AttendanceFamilyGroup[];
  individualRecords: AttendanceRecord[];
}

const FAMILY_ROLE_PRIORITY: Record<FamilyRole, number> = {
  pai: 1,
  mae: 2,
  filho: 3,
  outro: 4,
};

function compareFamilyHierarchy(
  a: { isLeader: boolean; role: FamilyRole; name: string },
  b: { isLeader: boolean; role: FamilyRole; name: string }
): number {
  if (a.isLeader !== b.isLeader) {
    return a.isLeader ? -1 : 1;
  }
  const pA = FAMILY_ROLE_PRIORITY[a.role] ?? 99;
  const pB = FAMILY_ROLE_PRIORITY[b.role] ?? 99;
  if (pA !== pB) {
    return pA - pB;
  }
  return a.name.localeCompare(b.name, 'pt-BR');
}

/**
 * Agrupa membros presentes por famílias cadastradas da unidade.
 * - Primeiro: famílias com ao menos 1 integrante presente, ordenadas alfabeticamente (pt-BR)
 *   pelo sobrenome/displayName, com os presentes de cada família ordenados pela hierarquia:
 *   Líder da Família -> Pai -> Mãe -> Filhos e filhas (ordem alfabética pt-BR) -> Outros (ordem alfabética pt-BR).
 * - Depois: membros presentes sem vínculo familiar, ordenados alfabeticamente (pt-BR).
 * - Calcula totalMembersCount e absentCount por família e garante que nenhum membro seja duplicado.
 */
export function groupPresentMembersByFamily(
  presentMembers: readonly Member[],
  unitFamilies: readonly UnitFamily[],
  allUnitMembers?: readonly Member[]
): GroupedPresentMembers {
  const membersMap = new Map<string, Member>();
  for (const m of allUnitMembers ?? presentMembers) {
    membersMap.set(m.id, m);
  }
  for (const m of presentMembers) {
    if (!membersMap.has(m.id)) {
      membersMap.set(m.id, m);
    }
  }

  const presentById = new Map<string, Member>();
  for (const m of presentMembers) {
    presentById.set(m.id, m);
  }

  const assignedMemberIds = new Set<string>();
  const familyGroups: PresentFamilyGroup[] = [];

  const sortedFamilies = unitFamilies
    .map((family) => ({
      family,
      displayName: getFamilyDisplayName(family, unitFamilies, membersMap),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));

  for (const { family, displayName } of sortedFamilies) {
    const validFamilyMemberIds = new Set<string>();
    const presentFamilyEntries: Array<{ member: Member; role: FamilyRole; isLeader: boolean; name: string }> = [];

    for (const link of family.members) {
      const unitMember = membersMap.get(link.memberId);
      if (unitMember && unitMember.unitId === family.unitId) {
        validFamilyMemberIds.add(link.memberId);
      }

      if (assignedMemberIds.has(link.memberId)) continue;
      const member = presentById.get(link.memberId);
      if (member && member.unitId === family.unitId) {
        assignedMemberIds.add(member.id);
        presentFamilyEntries.push({
          member,
          role: link.role,
          isLeader: Boolean(family.leaderMemberId && member.id === family.leaderMemberId),
          name: member.fullName,
        });
      }
    }

    if (presentFamilyEntries.length > 0) {
      presentFamilyEntries.sort(compareFamilyHierarchy);

      const totalMembersCount = validFamilyMemberIds.size;
      const absentCount = Math.max(0, totalMembersCount - presentFamilyEntries.length);

      familyGroups.push({
        family,
        displayName,
        members: presentFamilyEntries.map((e) => e.member),
        totalMembersCount,
        absentCount,
      });
    }
  }

  const individualMembers = presentMembers
    .filter((m) => !assignedMemberIds.has(m.id))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));

  return {
    familyGroups,
    individualMembers,
  };
}

/**
 * Agrupa registros de frequência (aba Participantes ou Ausentes) por famílias cadastradas.
 * Preserva as contagens reais de presentes/ausentes da sessão por família e suporta busca
 * por sobrenome da família ou nome do integrante.
 */
export function groupAttendanceRecordsByFamily(
  tabRecords: readonly AttendanceRecord[],
  allSessionRecords: readonly AttendanceRecord[],
  unitFamilies: readonly UnitFamily[],
  allUnitMembers: readonly Member[],
  searchQuery?: string | null
): GroupedAttendanceRecords {
  const membersMap = new Map<string, Member>();
  for (const m of allUnitMembers) {
    membersMap.set(m.id, m);
  }

  const tabRecordByMemberId = new Map<string, AttendanceRecord>();
  for (const r of tabRecords) {
    tabRecordByMemberId.set(r.memberId, r);
  }

  const sessionRecordByMemberId = new Map<string, AttendanceRecord>();
  for (const r of allSessionRecords) {
    sessionRecordByMemberId.set(r.memberId, r);
  }

  const normalizedQuery = searchQuery?.trim() ? normalizeSearchString(searchQuery) : '';
  const assignedMemberIds = new Set<string>();
  const familyGroups: AttendanceFamilyGroup[] = [];

  const sortedFamilies = unitFamilies
    .map((family) => ({
      family,
      displayName: getFamilyDisplayName(family, unitFamilies, membersMap),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));

  for (const { family, displayName } of sortedFamilies) {
    const familyMatchesQuery = Boolean(
      normalizedQuery &&
        (matchesNormalizedSearch(family.name, normalizedQuery) ||
          matchesNormalizedSearch(displayName, normalizedQuery))
    );

    let presentCount = 0;
    let absentCount = 0;
    const visibleEntries: Array<{
      record: AttendanceRecord;
      role: FamilyRole;
      isLeader: boolean;
      name: string;
    }> = [];

    for (const link of family.members) {
      if (assignedMemberIds.has(link.memberId)) continue;
      const member = membersMap.get(link.memberId);
      if (member && member.unitId !== family.unitId) continue;

      assignedMemberIds.add(link.memberId);

      const sessionRec = sessionRecordByMemberId.get(link.memberId);
      if (sessionRec) {
        if (sessionRec.present) {
          presentCount++;
        } else {
          absentCount++;
        }
      } else if (member) {
        absentCount++;
      }

      const tabRec = tabRecordByMemberId.get(link.memberId);
      if (!tabRec) continue;

      const memberName = tabRec.memberNameSnapshot || member?.fullName || '';
      if (
        !normalizedQuery ||
        familyMatchesQuery ||
        matchesNormalizedSearch(memberName, normalizedQuery)
      ) {
        visibleEntries.push({
          record: tabRec,
          role: link.role,
          isLeader: Boolean(family.leaderMemberId && link.memberId === family.leaderMemberId),
          name: memberName,
        });
      }
    }

    if (visibleEntries.length > 0) {
      visibleEntries.sort(compareFamilyHierarchy);
      familyGroups.push({
        family,
        displayName,
        records: visibleEntries.map((e) => e.record),
        presentCount,
        absentCount,
        totalMembersCount: presentCount + absentCount,
      });
    }
  }

  const individualRecords = tabRecords
    .filter((r) => {
      if (assignedMemberIds.has(r.memberId)) return false;
      if (!normalizedQuery) return true;
      return matchesNormalizedSearch(r.memberNameSnapshot || '', normalizedQuery);
    })
    .sort((a, b) => (a.memberNameSnapshot || '').localeCompare(b.memberNameSnapshot || '', 'pt-BR'));

  return {
    familyGroups,
    individualRecords,
  };
}
