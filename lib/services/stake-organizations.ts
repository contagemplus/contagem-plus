import { Stake, StakeOrganization, StakeOrganizationType } from '../types';
import { db } from '../storage';

export type ActiveStakeStore = Pick<typeof db, 'getStake'>;

export type LookupStakeOrganizationStore = Pick<
  typeof db,
  'getStake' | 'getStakeOrganization'
>;

export type StakeOrganizationStore = Pick<
  typeof db,
  'getStake' | 'getStakeOrganizations' | 'getStakeOrganization' | 'saveStakeOrganization'
>;

export interface CreateStakeOrganizationInput {
  name: string;
  type?: StakeOrganizationType | string;
  displayOrder?: number;
}

export interface UpdateStakeOrganizationInput {
  name?: string;
  type?: StakeOrganizationType | string;
  displayOrder?: number;
}

export interface ListStakeOrganizationsOptions {
  status?: 'active' | 'inactive' | 'all';
  search?: string;
}

/**
 * Valida se a Estaca existe e está com status ativo.
 */
export function requireActiveStake(stakeId: string, store: ActiveStakeStore = db): Stake {
  if (!stakeId || !stakeId.trim()) {
    throw new Error('Identificador da Estaca (stakeId) é obrigatório.');
  }
  const stake = store.getStake(stakeId);
  if (!stake || stake.status !== 'active') {
    throw new Error('Estaca ativa não encontrada para a operação administrativa.');
  }
  return stake;
}

/**
 * Normaliza o nome para comparações e verificações de duplicidade.
 */
function normalizeName(name: string): string {
  return name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Lista as organizações da Estaca aplicando filtros de status e busca.
 * Ordena primeiro por displayOrder (quando definido), depois por nome.
 */
export function listStakeOrganizations(
  stakeId: string,
  options: ListStakeOrganizationsOptions = {},
  store: StakeOrganizationStore = db
): StakeOrganization[] {
  requireActiveStake(stakeId, store);
  const statusFilter = options.status || 'active';
  const searchTerm = options.search ? normalizeName(options.search) : '';

  return store
    .getStakeOrganizations(stakeId)
    .filter(org => {
      if (statusFilter !== 'all' && org.status !== statusFilter) {
        return false;
      }
      if (searchTerm && !normalizeName(org.name).includes(searchTerm)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const orderA = a.displayOrder ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.displayOrder ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) {
        return orderA - orderB;
      }
      return a.name.localeCompare(b.name, 'pt-BR');
    });
}

/**
 * Obtém uma organização da Estaca garantindo o escopo por stakeId.
 */
export function getStakeOrganization(
  stakeId: string,
  organizationId: string,
  store: LookupStakeOrganizationStore = db
): StakeOrganization | undefined {
  if (!stakeId || !organizationId) return undefined;
  const org = store.getStakeOrganization(organizationId);
  if (!org || org.stakeId !== stakeId) return undefined;
  return org;
}

/**
 * Garante que a organização exista no escopo da Estaca especificada.
 */
export function requireStakeOrganization(
  stakeId: string,
  organizationId: string,
  options: { allowInactive?: boolean } = {},
  store: LookupStakeOrganizationStore = db
): StakeOrganization {
  requireActiveStake(stakeId, store);
  const org = store.getStakeOrganization(organizationId);
  if (!org || org.stakeId !== stakeId) {
    throw new Error('Organização não encontrada no escopo da Estaca.');
  }
  if (!options.allowInactive && org.status === 'inactive') {
    throw new Error('A organização da Estaca está inativa.');
  }
  return org;
}

/**
 * Cria uma nova organização da Estaca.
 * Validações:
 * - stakeId obrigatório e estaca ativa;
 * - nome não vazio;
 * - impede duplicidade de organizações ativas com o mesmo nome na mesma Estaca.
 */
export function createStakeOrganization(
  stakeId: string,
  input: CreateStakeOrganizationInput,
  store: StakeOrganizationStore = db
): StakeOrganization {
  requireActiveStake(stakeId, store);

  const trimmedName = input.name?.trim();
  if (!trimmedName) {
    throw new Error('O nome da organização da Estaca é obrigatório.');
  }

  const existingActive = store
    .getStakeOrganizations(stakeId)
    .filter(org => org.status === 'active');
  const normalizedNew = normalizeName(trimmedName);
  if (existingActive.some(org => normalizeName(org.name) === normalizedNew)) {
    throw new Error(`Já existe uma organização ativa com o nome "${trimmedName}" nesta Estaca.`);
  }

  const now = new Date().toISOString();
  const newId = `so_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const organization: StakeOrganization = {
    id: newId,
    stakeId,
    name: trimmedName,
    type: input.type || 'outro',
    status: 'active',
    displayOrder: input.displayOrder,
    createdAt: now,
    updatedAt: now,
  };

  store.saveStakeOrganization(organization);
  return organization;
}

/**
 * Atualiza dados de uma organização da Estaca.
 */
export function updateStakeOrganization(
  stakeId: string,
  organizationId: string,
  changes: UpdateStakeOrganizationInput,
  store: StakeOrganizationStore = db
): StakeOrganization {
  const current = requireStakeOrganization(stakeId, organizationId, { allowInactive: true }, store);

  let updatedName = current.name;
  if (changes.name !== undefined) {
    const trimmed = changes.name.trim();
    if (!trimmed) {
      throw new Error('O nome da organização não pode ser vazio.');
    }
    if (trimmed !== current.name) {
      const existing = store
        .getStakeOrganizations(stakeId)
        .filter(org => org.status === 'active' && org.id !== organizationId);
      if (existing.some(org => normalizeName(org.name) === normalizeName(trimmed))) {
        throw new Error(`Já existe uma organização ativa com o nome "${trimmed}" nesta Estaca.`);
      }
      updatedName = trimmed;
    }
  }

  const updated: StakeOrganization = {
    ...current,
    name: updatedName,
    type: changes.type !== undefined ? changes.type : current.type,
    displayOrder: changes.displayOrder !== undefined ? changes.displayOrder : current.displayOrder,
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeOrganization(updated);
  return updated;
}

/**
 * Inativa uma organização da Estaca, preservando integralmente o histórico de registros e chamados associados.
 */
export function inactivateStakeOrganization(
  stakeId: string,
  organizationId: string,
  store: StakeOrganizationStore = db
): StakeOrganization {
  const current = requireStakeOrganization(stakeId, organizationId, { allowInactive: false }, store);

  const updated: StakeOrganization = {
    ...current,
    status: 'inactive',
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeOrganization(updated);
  return updated;
}

/**
 * Reativa uma organização previamente inativada.
 */
export function reactivateStakeOrganization(
  stakeId: string,
  organizationId: string,
  store: StakeOrganizationStore = db
): StakeOrganization {
  const current = requireStakeOrganization(stakeId, organizationId, { allowInactive: true }, store);
  if (current.status === 'active') {
    return current;
  }

  const existing = store
    .getStakeOrganizations(stakeId)
    .filter(org => org.status === 'active' && org.id !== organizationId);
  if (existing.some(org => normalizeName(org.name) === normalizeName(current.name))) {
    throw new Error(`Já existe uma organização ativa com o nome "${current.name}" nesta Estaca.`);
  }

  const updated: StakeOrganization = {
    ...current,
    status: 'active',
    updatedAt: new Date().toISOString(),
  };

  store.saveStakeOrganization(updated);
  return updated;
}
