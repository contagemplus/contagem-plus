import { Member, StakeCalling, StakeCallingStatus, StakeOrganization, Unit } from '../types';
import { db } from '../storage';
import { requireActiveStake, requireStakeOrganization } from './stake-organizations';

export type StakeCallingStore = Pick<
  typeof db,
  | 'getStake'
  | 'getUnit'
  | 'getMember'
  | 'getStakeOrganizations'
  | 'getStakeOrganization'
  | 'getStakeCallings'
  | 'getStakeCalling'
  | 'saveStakeCalling'
>;

export interface CreateStakeCallingInput {
  organizationId: string;
  memberId: string;
  title: string;
  sustainedAt?: string;
  notes?: string;
}

export interface UpdateStakeCallingInput {
  title?: string;
  sustainedAt?: string;
  notes?: string;
}

export interface ReleaseStakeCallingOptions {
  releasedAt?: string;
  notes?: string;
}

export interface ListStakeCallingsOptions {
  organizationId?: string;
  memberId?: string;
  status?: StakeCallingStatus | 'all';
  search?: string;
}

export interface StakeCallingDetails {
  calling: StakeCalling;
  member: Member;
  organization: StakeOrganization;
  unit?: Unit;
}

/**
 * Valida se o membro existe e se sua unidade pertence à Estaca especificada.
 * Garante:
 * - Não cria membros;
 * - Impede referências a membros inexistentes;
 * - Garante isolamento estrito por Estaca.
 */
export function requireMemberForStake(
  stakeId: string,
  memberId: string,
  store: StakeCallingStore = db
): { member: Member; unit: Unit } {
  if (!memberId || !memberId.trim()) {
    throw new Error('Identificador do membro (memberId) é obrigatório.');
  }

  const member = store.getMember(memberId);
  if (!member) {
    throw new Error('Membro não encontrado no cadastro para designação de chamado.');
  }

  const unit = store.getUnit(member.unitId);
  if (!unit || unit.stakeId !== stakeId) {
    throw new Error('O membro selecionado não pertence a uma unidade desta Estaca.');
  }

  return { member, unit };
}

/**
 * Obtém um chamado da Estaca garantindo o escopo por stakeId.
 */
export function getStakeCalling(
  stakeId: string,
  callingId: string,
  store: StakeCallingStore = db
): StakeCalling | undefined {
  if (!stakeId || !callingId) return undefined;
  const calling = store.getStakeCalling(callingId);
  if (!calling || calling.stakeId !== stakeId) return undefined;
  return calling;
}

/**
 * Garante que o chamado exista no escopo da Estaca especificada.
 */
export function requireStakeCalling(
  stakeId: string,
  callingId: string,
  store: StakeCallingStore = db
): StakeCalling {
  requireActiveStake(stakeId, store);
  const calling = store.getStakeCalling(callingId);
  if (!calling || calling.stakeId !== stakeId) {
    throw new Error('Chamado não encontrado no escopo da Estaca.');
  }
  return calling;
}

/**
 * Cria um novo chamado na Estaca.
 * Validações:
 * - Estaca ativa;
 * - Organização pertence à Estaca;
 * - Membro existe na base de dados e pertence à Estaca (não cria novo membro);
 * - Título do chamado é obrigatório.
 */
export function createStakeCalling(
  stakeId: string,
  input: CreateStakeCallingInput,
  store: StakeCallingStore = db
): StakeCalling {
  requireActiveStake(stakeId, store);

  // Valida organização no escopo da estaca
  requireStakeOrganization(stakeId, input.organizationId, { allowInactive: false }, store);

  // Valida membro no escopo da estaca (impede membro inexistente)
  requireMemberForStake(stakeId, input.memberId, store);

  const trimmedTitle = input.title?.trim();
  if (!trimmedTitle) {
    throw new Error('O título do chamado é obrigatório.');
  }

  // Prevenção de duplicidade: não permitir dois chamados ativos iguais para o mesmo membro
  const existingActive = store
    .getStakeCallings(stakeId)
    .filter(
      c => c.status === 'active' && c.memberId === input.memberId && c.organizationId === input.organizationId
    );
  const normalizedNewTitle = trimmedTitle.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (
    existingActive.some(
      c => c.title.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === normalizedNewTitle
    )
  ) {
    throw new Error(`Este membro já possui o chamado ativo de "${trimmedTitle}" nesta organização.`);
  }

  const now = new Date().toISOString();
  const callingId = `sc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const calling: StakeCalling = {
    id: callingId,
    stakeId,
    organizationId: input.organizationId,
    memberId: input.memberId,
    title: trimmedTitle,
    status: 'active',
    sustainedAt: input.sustainedAt?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
    notes: input.notes?.trim() || undefined,
  };

  store.saveStakeCalling(calling);
  return calling;
}

/**
 * Atualiza anotações ou título de um chamado ativo.
 */
export function updateStakeCalling(
  stakeId: string,
  callingId: string,
  changes: UpdateStakeCallingInput,
  store: StakeCallingStore = db
): StakeCalling {
  const current = requireStakeCalling(stakeId, callingId, store);

  let updatedTitle = current.title;
  if (changes.title !== undefined) {
    const trimmed = changes.title.trim();
    if (!trimmed) {
      throw new Error('O título do chamado não pode ser vazio.');
    }
    if (trimmed !== current.title) {
      const normalizedNewTitle = trimmed.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const existing = store
        .getStakeCallings(stakeId)
        .filter(
          c =>
            c.status === 'active' &&
            c.id !== callingId &&
            c.memberId === current.memberId &&
            c.organizationId === current.organizationId
        );
      if (
        existing.some(
          c => c.title.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === normalizedNewTitle
        )
      ) {
        throw new Error(`Este membro já possui o chamado ativo de "${trimmed}" nesta organização.`);
      }
      updatedTitle = trimmed;
    }
  }

  const updated: StakeCalling = {
    ...current,
    title: updatedTitle,
    sustainedAt: changes.sustainedAt !== undefined ? (changes.sustainedAt.trim() || undefined) : current.sustainedAt,
    notes: changes.notes !== undefined ? (changes.notes.trim() || undefined) : current.notes,
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeCalling(updated);
  return updated;
}

/**
 * Encerra (desobriga) um chamado, preservando integralmente o histórico administrativo.
 * O registro NUNCA é removido do sistema.
 */
export function releaseStakeCalling(
  stakeId: string,
  callingId: string,
  options: ReleaseStakeCallingOptions = {},
  store: StakeCallingStore = db
): StakeCalling {
  const current = requireStakeCalling(stakeId, callingId, store);

  if (current.status === 'released') {
    return current;
  }

  const releasedAt = options.releasedAt?.trim() || new Date().toISOString();
  const updatedNotes = options.notes?.trim()
    ? current.notes
      ? `${current.notes}\n${options.notes.trim()}`
      : options.notes.trim()
    : current.notes;

  const released: StakeCalling = {
    ...current,
    status: 'released',
    releasedAt,
    notes: updatedNotes,
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeCalling(released);
  return released;
}

/**
 * Lista chamados da Estaca enriquecidos com informações do membro e da organização.
 */
export function listStakeCallings(
  stakeId: string,
  options: ListStakeCallingsOptions = {},
  store: StakeCallingStore = db
): StakeCallingDetails[] {
  requireActiveStake(stakeId, store);

  const statusFilter = options.status || 'active';
  const searchTerm = options.search?.trim().toLowerCase();

  const rawList = store.getStakeCallings(stakeId);

  return rawList
    .filter(calling => {
      if (statusFilter !== 'all' && calling.status !== statusFilter) {
        return false;
      }
      if (options.organizationId && calling.organizationId !== options.organizationId) {
        return false;
      }
      if (options.memberId && calling.memberId !== options.memberId) {
        return false;
      }
      return true;
    })
    .map(calling => {
      const member = store.getMember(calling.memberId);
      const organization = store.getStakeOrganization(calling.organizationId);
      const unit = member ? store.getUnit(member.unitId) : undefined;

      return {
        calling,
        member: member || {
          id: calling.memberId,
          unitId: '',
          fullName: 'Membro não localizado',
          gender: 'M',
          participatesInAttendance: false,
          createdAt: '',
          updatedAt: '',
        },
        organization: organization || {
          id: calling.organizationId,
          stakeId,
          name: 'Organização não localizada',
          type: 'outro',
          status: 'inactive',
          createdAt: '',
          updatedAt: '',
        },
        unit,
      };
    })
    .filter(item => {
      if (!searchTerm) return true;
      const memberMatch = item.member.fullName.toLowerCase().includes(searchTerm);
      const titleMatch = item.calling.title.toLowerCase().includes(searchTerm);
      const orgMatch = item.organization.name.toLowerCase().includes(searchTerm);
      return memberMatch || titleMatch || orgMatch;
    })
    .sort((a, b) => b.calling.createdAt.localeCompare(a.calling.createdAt));
}

/**
 * Retorna todo o histórico de chamados da Estaca de um determinado membro.
 */
export function getMemberCallingHistory(
  stakeId: string,
  memberId: string,
  store: StakeCallingStore = db
): StakeCallingDetails[] {
  return listStakeCallings(stakeId, { memberId, status: 'all' }, store);
}
