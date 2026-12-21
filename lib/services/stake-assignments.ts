import { Member, StakeAssignment, StakeAssignmentStatus, StakeOrganization, Unit } from '../types';
import { db } from '../storage';
import { listStakeOrganizations, requireActiveStake, requireStakeOrganization } from './stake-organizations';
import { requireMemberForStake } from './stake-callings';
import { formatLocalDate } from '../utils/local-date';

export type StakeAssignmentStore = Pick<
  typeof db,
  | 'getStake'
  | 'getUnit'
  | 'getMember'
  | 'getStakeOrganizations'
  | 'getStakeOrganization'
  | 'getStakeAssignments'
  | 'getStakeAssignment'
  | 'saveStakeAssignment'
>;

export type StakeStewardshipStore = StakeAssignmentStore & Pick<
  typeof db,
  'getUnitsByStake' | 'getMembers' | 'saveStakeOrganization'
>;

export interface CreateStakeAssignmentInput {
  memberId: string;
  title: string;
  responsibilityType?: string;
  relatedUnitIds?: string[];
  relatedOrganizationId?: string;
  startDate?: string;
  notes?: string;
}

export interface UpdateStakeAssignmentInput {
  title?: string;
  responsibilityType?: string;
  relatedUnitIds?: string[];
  relatedOrganizationId?: string;
  notes?: string;
}

export interface CompleteStakeAssignmentOptions {
  endDate?: string;
  notes?: string;
}

export interface ListStakeAssignmentsOptions {
  memberId?: string;
  unitId?: string;
  organizationId?: string;
  status?: StakeAssignmentStatus | 'all';
  search?: string;
}

export interface StakeAssignmentDetails {
  assignment: StakeAssignment;
  member: Member;
  memberHomeUnit?: Unit;
  relatedUnits: Unit[];
  relatedOrganization?: StakeOrganization;
}

export interface StakeStewardshipMemberOption {
  id: string;
  name: string;
  unitId: string;
  unitName: string;
}

export interface StakeStewardshipMetrics {
  activeLeadersCount: number;
  accompaniedUnitsCount: number;
  accompaniedOrganizationsCount: number;
  activeAssignmentsCount: number;
}

export interface StakeStewardshipOverview {
  activeAssignments: StakeAssignmentDetails[];
  completedAssignments: StakeAssignmentDetails[];
  members: StakeStewardshipMemberOption[];
  units: Unit[];
  organizations: StakeOrganization[];
  metrics: StakeStewardshipMetrics;
}

/**
 * Obtém uma designação da Estaca garantindo o escopo por stakeId.
 */
export function getStakeAssignment(
  stakeId: string,
  assignmentId: string,
  store: StakeAssignmentStore = db
): StakeAssignment | undefined {
  if (!stakeId || !assignmentId) return undefined;
  const assignment = store.getStakeAssignment(assignmentId);
  if (!assignment || assignment.stakeId !== stakeId) return undefined;
  return assignment;
}

/**
 * Garante que a designação exista no escopo da Estaca especificada.
 */
export function requireStakeAssignment(
  stakeId: string,
  assignmentId: string,
  store: StakeAssignmentStore = db
): StakeAssignment {
  requireActiveStake(stakeId, store);
  const assignment = store.getStakeAssignment(assignmentId);
  if (!assignment || assignment.stakeId !== stakeId) {
    throw new Error('Designação não encontrada no escopo da Estaca.');
  }
  return assignment;
}

/**
 * Cria uma nova designação administrativa na Estaca.
 * Validações:
 * - Estaca ativa;
 * - Membro existe na base e pertence à Estaca;
 * - Título é obrigatório;
 * - Se unidades relacionadas forem informadas, todas devem pertencer à mesma Estaca;
 * - Se organização relacionada for informada, deve pertencer à mesma Estaca.
 */
export function createStakeAssignment(
  stakeId: string,
  input: CreateStakeAssignmentInput,
  store: StakeAssignmentStore = db
): StakeAssignment {
  requireActiveStake(stakeId, store);

  // Valida membro no escopo da estaca
  requireMemberForStake(stakeId, input.memberId, store as any);

  const trimmedTitle = input.title?.trim();
  if (!trimmedTitle) {
    throw new Error('O título ou descrição da designação é obrigatório.');
  }

  // Valida unidades relacionadas
  const validRelatedUnitIds: string[] = [];
  if (input.relatedUnitIds && Array.isArray(input.relatedUnitIds)) {
    for (const unitId of input.relatedUnitIds) {
      const u = store.getUnit(unitId);
      if (!u || u.stakeId !== stakeId) {
        throw new Error(`A unidade informada (${unitId}) não pertence a esta Estaca.`);
      }
      validRelatedUnitIds.push(unitId);
    }
  }

  // Valida organização relacionada se houver
  let validRelatedOrgId: string | undefined = undefined;
  if (input.relatedOrganizationId) {
    requireStakeOrganization(stakeId, input.relatedOrganizationId, { allowInactive: true }, store as any);
    validRelatedOrgId = input.relatedOrganizationId;
  }

  const now = new Date().toISOString();
  const assignmentId = `sa_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const startDate = input.startDate?.trim() || formatLocalDate(new Date());

  const assignment: StakeAssignment = {
    id: assignmentId,
    stakeId,
    memberId: input.memberId,
    title: trimmedTitle,
    responsibilityType: input.responsibilityType?.trim() || 'geral',
    relatedUnitIds: validRelatedUnitIds.length > 0 ? validRelatedUnitIds : undefined,
    relatedOrganizationId: validRelatedOrgId,
    startDate,
    status: 'active',
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };

  store.saveStakeAssignment(assignment);
  return assignment;
}

/**
 * Atualiza campos de uma designação administrativa.
 */
export function updateStakeAssignment(
  stakeId: string,
  assignmentId: string,
  changes: UpdateStakeAssignmentInput,
  store: StakeAssignmentStore = db
): StakeAssignment {
  const current = requireStakeAssignment(stakeId, assignmentId, store);

  let updatedTitle = current.title;
  if (changes.title !== undefined) {
    const trimmed = changes.title.trim();
    if (!trimmed) {
      throw new Error('O título da designação não pode ser vazio.');
    }
    updatedTitle = trimmed;
  }

  let updatedUnits = current.relatedUnitIds;
  if (changes.relatedUnitIds !== undefined) {
    const validated: string[] = [];
    for (const unitId of changes.relatedUnitIds) {
      const u = store.getUnit(unitId);
      if (!u || u.stakeId !== stakeId) {
        throw new Error(`A unidade informada (${unitId}) não pertence a esta Estaca.`);
      }
      validated.push(unitId);
    }
    updatedUnits = validated.length > 0 ? validated : undefined;
  }

  let updatedOrg = current.relatedOrganizationId;
  if (changes.relatedOrganizationId !== undefined) {
    if (changes.relatedOrganizationId) {
      requireStakeOrganization(stakeId, changes.relatedOrganizationId, { allowInactive: true }, store as any);
      updatedOrg = changes.relatedOrganizationId;
    } else {
      updatedOrg = undefined;
    }
  }

  const updated: StakeAssignment = {
    ...current,
    title: updatedTitle,
    responsibilityType: changes.responsibilityType !== undefined ? (changes.responsibilityType.trim() || 'geral') : current.responsibilityType,
    relatedUnitIds: updatedUnits,
    relatedOrganizationId: updatedOrg,
    notes: changes.notes !== undefined ? (changes.notes.trim() || undefined) : current.notes,
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeAssignment(updated);
  return updated;
}

/**
 * Conclui/encerra uma designação administrativa, mantendo integralmente o histórico de registros.
 */
export function completeStakeAssignment(
  stakeId: string,
  assignmentId: string,
  options: CompleteStakeAssignmentOptions = {},
  store: StakeAssignmentStore = db
): StakeAssignment {
  const current = requireStakeAssignment(stakeId, assignmentId, store);

  if (current.status === 'completed') {
    return current;
  }

  const endDate = options.endDate?.trim() || formatLocalDate(new Date());
  const updatedNotes = options.notes?.trim()
    ? current.notes
      ? `${current.notes}\n${options.notes.trim()}`
      : options.notes.trim()
    : current.notes;

  const completed: StakeAssignment = {
    ...current,
    status: 'completed',
    endDate,
    notes: updatedNotes,
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeAssignment(completed);
  return completed;
}

/**
 * Lista as designações administrativas da Estaca com entidades relacionadas.
 */
export function listStakeAssignments(
  stakeId: string,
  options: ListStakeAssignmentsOptions = {},
  store: StakeAssignmentStore = db
): StakeAssignmentDetails[] {
  requireActiveStake(stakeId, store);

  const statusFilter = options.status || 'active';
  const searchTerm = options.search?.trim().toLowerCase();

  const rawList = store.getStakeAssignments(stakeId);

  return rawList
    .filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (options.memberId && item.memberId !== options.memberId) {
        return false;
      }
      if (options.organizationId && item.relatedOrganizationId !== options.organizationId) {
        return false;
      }
      if (options.unitId && (!item.relatedUnitIds || !item.relatedUnitIds.includes(options.unitId))) {
        return false;
      }
      return true;
    })
    .map(assignment => {
      const candidateMember = store.getMember(assignment.memberId);
      const candidateHomeUnit = candidateMember ? store.getUnit(candidateMember.unitId) : undefined;
      const memberInStake = candidateMember && candidateHomeUnit?.stakeId === stakeId
        ? candidateMember
        : undefined;
      const memberHomeUnit = memberInStake ? candidateHomeUnit : undefined;
      const relatedUnits: Unit[] = (assignment.relatedUnitIds || [])
        .map(uId => store.getUnit(uId))
        .filter((u): u is Unit => Boolean(u && u.stakeId === stakeId));
      const candidateOrganization = assignment.relatedOrganizationId
        ? store.getStakeOrganization(assignment.relatedOrganizationId)
        : undefined;
      const relatedOrganization = candidateOrganization?.stakeId === stakeId
        ? candidateOrganization
        : undefined;

      return {
        assignment,
        member: memberInStake || {
          id: assignment.memberId,
          unitId: '',
          fullName: 'Membro não localizado',
          gender: 'M',
          participatesInAttendance: false,
          createdAt: '',
          updatedAt: '',
        },
        memberHomeUnit,
        relatedUnits,
        relatedOrganization,
      };
    })
    .filter(item => {
      if (!searchTerm) return true;
      const titleMatch = item.assignment.title.toLowerCase().includes(searchTerm);
      const memberMatch = item.member.fullName.toLowerCase().includes(searchTerm);
      const typeMatch = item.assignment.responsibilityType.toLowerCase().includes(searchTerm);
      return titleMatch || memberMatch || typeMatch;
    })
    .sort((a, b) => b.assignment.startDate.localeCompare(a.assignment.startDate));
}

/**
 * Retorna a visão oficial de Mordomias e Acompanhamento já enriquecida.
 * A interface recebe nomes e relações resolvidas e nunca precisa cruzar IDs.
 */
export function getStakeStewardshipOverview(
  stakeId: string,
  store: StakeStewardshipStore = db
): StakeStewardshipOverview {
  requireActiveStake(stakeId, store);

  const units = store
    .getUnitsByStake(stakeId)
    .filter(unit => unit.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const organizations = listStakeOrganizations(stakeId, { status: 'active' }, store);
  const members: StakeStewardshipMemberOption[] = units
    .flatMap(unit => store.getMembers(unit.id).map(member => ({
      id: member.id,
      name: member.fullName,
      unitId: unit.id,
      unitName: unit.name,
    })))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const activeAssignments = listStakeAssignments(stakeId, { status: 'active' }, store);
  const completedAssignments = listStakeAssignments(stakeId, { status: 'completed' }, store);
  const activeLeaderIds = new Set(activeAssignments.map(item => item.assignment.memberId));
  const accompaniedUnitIds = new Set(activeAssignments.flatMap(item => item.assignment.relatedUnitIds || []));
  const accompaniedOrganizationIds = new Set(
    activeAssignments
      .map(item => item.assignment.relatedOrganizationId)
      .filter((id): id is string => Boolean(id))
  );

  return {
    activeAssignments,
    completedAssignments,
    members,
    units,
    organizations,
    metrics: {
      activeLeadersCount: activeLeaderIds.size,
      accompaniedUnitsCount: accompaniedUnitIds.size,
      accompaniedOrganizationsCount: accompaniedOrganizationIds.size,
      activeAssignmentsCount: activeAssignments.length,
    },
  };
}
