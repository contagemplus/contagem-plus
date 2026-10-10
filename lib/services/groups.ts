import { AttendanceSession, Member, UnitGroup } from '../types';
import { normalizeSearchString } from '../utils/member-search';

export interface GetUnitGroupsOptions {
  includeInactive?: boolean;
}

export interface CreateUnitGroupInput {
  responsibleUnitId: string;
  name: string;
  dayOfWeek: string;
  time: string;
  location?: string;
  locationDetails?: {
    street?: string;
    number?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    complement?: string;
    zipCode?: string;
  };
  onlineUrl?: string;
}

export interface CreateOrReactivateUnitGroupResult {
  group: UnitGroup;
  reactivated: boolean;
}

/**
 * Aplica a regra única de criação: nomes ativos não duplicam e um cadastro
 * inativo com o mesmo nome/unidade é reativado com o mesmo ID e histórico.
 */
export function createOrReactivateUnitGroup(
  groups: readonly UnitGroup[],
  input: CreateUnitGroupInput,
  options: { id: string; now?: string }
): CreateOrReactivateUnitGroupResult {
  const responsibleUnitId = input.responsibleUnitId.trim();
  const name = input.name.trim();
  const dayOfWeek = input.dayOfWeek.trim();
  const time = input.time.trim();
  const location = input.location?.trim() || '';
  if (!responsibleUnitId || !name || !dayOfWeek || !time) {
    throw new Error('Informe unidade, nome, dia e horário do grupo.');
  }

  const sameName = groups.find(group => (
    group.responsibleUnitId === responsibleUnitId
    && normalizeSearchString(group.name) === normalizeSearchString(name)
  ));
  if (sameName?.status === 'active') {
    throw new Error('Já existe um grupo ativo com esse nome nesta unidade.');
  }

  const now = options.now || new Date().toISOString();
  if (sameName) {
    return {
      reactivated: true,
      group: {
        ...activateGroup(sameName, now),
        name,
        dayOfWeek,
        time,
        location,
        locationDetails: input.locationDetails || sameName.locationDetails,
        onlineUrl: input.onlineUrl?.trim() || sameName.onlineUrl,
      },
    };
  }

  return {
    reactivated: false,
    group: {
      id: options.id,
      responsibleUnitId,
      name,
      dayOfWeek,
      time,
      location,
      locationDetails: input.locationDetails,
      onlineUrl: input.onlineUrl?.trim() || undefined,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
  };
}

export function normalizeGroupId(groupId?: string | null): string | undefined {
  const value = groupId?.trim();
  return value || undefined;
}

/** Retorna o grupo pelo identificador, inclusive quando já estiver encerrado. */
export function getLinkedGroup(
  groups: readonly UnitGroup[],
  groupId: string
): UnitGroup | undefined {
  return groups.find(group => group.id === groupId);
}

/**
 * Retorna os grupos pertencentes à unidade.
 *
 * O padrão exclui grupos encerrados das operações atuais. O histórico pode
 * solicitar includeInactive para continuar resolvendo nomes e vínculos.
 */
export function getGroupsForUnit(
  groups: readonly UnitGroup[],
  unitId: string,
  options: GetUnitGroupsOptions = {}
): UnitGroup[] {
  const { includeInactive = false } = options;

  return groups.filter(group => (
    group.responsibleUnitId === unitId
    && (includeInactive || group.status === 'active')
  ));
}

export function getActiveGroupsForUnit(
  groups: readonly UnitGroup[],
  unitId: string
): UnitGroup[] {
  return getGroupsForUnit(groups, unitId);
}

export function hasActiveGroups(
  groups: readonly UnitGroup[],
  unitId: string
): boolean {
  return groups.some(group => (
    group.responsibleUnitId === unitId && group.status === 'active'
  ));
}

/**
 * Encerra o vínculo operacional sem apagar nem desvincular o grupo da unidade.
 * O responsibleUnitId é preservado de propósito para manter a leitura histórica.
 */
export function inactivateGroup(
  group: UnitGroup,
  inactivatedAt = new Date().toISOString()
): UnitGroup {
  return {
    ...group,
    status: 'inactive',
    inactivatedAt,
    updatedAt: inactivatedAt,
  };
}

/** Reativa o mesmo cadastro, mantendo o identificador e o histórico. */
export function activateGroup(
  group: UnitGroup,
  activatedAt = new Date().toISOString()
): UnitGroup {
  const { inactivatedAt: _inactivatedAt, ...preserved } = group;

  return {
    ...preserved,
    status: 'active',
    updatedAt: activatedAt,
  };
}

/**
 * Compara o escopo de uma frequência. groupId ausente representa a reunião
 * principal da unidade, preservando todos os registros legados.
 */
export function isSessionInMeetingScope(
  session: AttendanceSession,
  unitId: string,
  groupId?: string | null
): boolean {
  return session.unitId === unitId
    && normalizeGroupId(session.groupId) === normalizeGroupId(groupId);
}

export function findSessionByDateInMeetingScope(
  sessions: readonly AttendanceSession[],
  unitId: string,
  sessionDate: string,
  groupId?: string | null
): AttendanceSession | undefined {
  return sessions.find(session => (
    session.sessionDate === sessionDate
    && isSessionInMeetingScope(session, unitId, groupId)
  ));
}

/**
 * Garante que uma frequência de grupo use a unidade responsável correta.
 * Um grupo encerrado continua válido para consulta e correção histórica, mas
 * não para criar uma nova frequência operacional.
 */
export function validateGroupSessionScope(
  groups: readonly UnitGroup[],
  session: AttendanceSession,
  options: { allowInactive?: boolean } = {}
): UnitGroup | undefined {
  const groupId = normalizeGroupId(session.groupId);
  if (!groupId) return undefined;

  const group = getLinkedGroup(groups, groupId);
  if (!group) {
    throw new Error('Grupo vinculado não encontrado.');
  }
  if (group.responsibleUnitId !== session.unitId) {
    throw new Error('O grupo não pertence à unidade informada na frequência.');
  }
  if (group.status !== 'active' && !options.allowInactive) {
    throw new Error('Não é possível criar frequência para um grupo inativo.');
  }

  return group;
}

/**
 * Retorna o grupo designado para o membro SOMENTE se o grupo estiver ativo.
 * Caso o grupo tenha sido inativado ou o membro não possua designação, retorna undefined.
 */
export function getActiveAssignedGroup(
  groups: readonly UnitGroup[],
  member?: { assignedGroupId?: string | null; unitId?: string } | null
): UnitGroup | undefined {
  if (!member?.assignedGroupId) return undefined;
  const group = getLinkedGroup(groups, member.assignedGroupId);
  if (!group || group.status !== 'active') return undefined;
  if (member.unitId && group.responsibleUnitId !== member.unitId) return undefined;
  return group;
}

/** Novas designações exigem grupo ativo da própria unidade; vínculos históricos inativos permanecem. */
export function validateMemberGroupAssignment(
  groups: readonly UnitGroup[],
  member: Pick<Member, 'unitId' | 'assignedGroupId'>,
  previous?: Pick<Member, 'assignedGroupId'>
): void {
  if (!member.assignedGroupId) return;
  const group = getLinkedGroup(groups, member.assignedGroupId);
  if (!group || group.responsibleUnitId !== member.unitId) {
    throw new Error('O grupo designado não pertence à unidade do membro.');
  }
  if (group.status !== 'active' && previous?.assignedGroupId !== member.assignedGroupId) {
    throw new Error('Não é possível designar um membro para um grupo inativo.');
  }
}

/**
 * Ordena a lista de membros para a chamada de frequência.
 *
 * Se for uma reunião de grupo (groupId definido):
 * 1. Membros designados para aquele grupo (em ordem alfabética).
 * 2. Demais membros da unidade (em ordem alfabética).
 *
 * Se for a reunião principal da unidade (!groupId):
 * - Todos os membros em ordem alfabética.
 */
export function sortMembersForCallList(
  members: readonly Member[],
  groupId?: string | null
): Member[] {
  const normGroupId = normalizeGroupId(groupId);

  if (!normGroupId) {
    return [...members].sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
  }

  const assigned: Member[] = [];
  const others: Member[] = [];

  for (const m of members) {
    if (m.assignedGroupId === normGroupId) {
      assigned.push(m);
    } else {
      others.push(m);
    }
  }

  assigned.sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
  others.sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));

  return [...assigned, ...others];
}

/**
 * Remove a designação de grupo dos membros de forma segura.
 * Útil ao encerrar definitivamente um grupo para que os membros retornem
 * integralmente ao escopo geral da unidade principal sem vínculos órfãos.
 */
export function unassignMembersFromGroup(
  members: readonly Member[],
  groupId: string
): Member[] {
  const normGroupId = normalizeGroupId(groupId);
  if (!normGroupId) return [...members];

  return members.map((m) => {
    if (m.assignedGroupId === normGroupId) {
      const { assignedGroupId: _, ...rest } = m;
      return {
        ...rest,
        updatedAt: new Date().toISOString(),
      };
    }
    return m;
  });
}

