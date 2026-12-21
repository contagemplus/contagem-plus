import { db } from '../storage';
import type { Stake, Unit, UnitGroup, UnitProfile, Member, UnitCalling, UserAccount, UnitFamily } from '../types';
import type { CreateUnitGroupInput } from './groups';
import { matchesNormalizedSearch, normalizeSearchString } from '../utils/member-search';
import { generateId } from '../utils/id';
import { recordMemberUnitTransfer, handleMemberCallingsOnTransfer } from './unit-history';
import { handleMemberAccountTransfer } from './account-management';
import { formatLocalDate } from '../utils/local-date';

type ManagementStore = Pick<typeof db,
  'getStake' | 'getUnit' | 'getUnitsByStake' | 'getUnitProfile' | 'saveUnit' |
  'saveUnitWithProfile' | 'getGroup' | 'getGroupsForUnit' | 'createOrReactivateGroup' |
  'updateGroupForUnit' | 'inactivateGroupForUnit' | 'activateGroupForUnit' |
  'getUnitCallings' | 'saveUnitCalling' | 'getUserAccounts' | 'saveUserAccount' | 'getMembers' |
  'getFamilyForMember' | 'saveFamily' | 'getFamily' | 'deleteFamily' | 'saveMember'
>;

export type ManagedUnitType = 'ala' | 'ramo';
export type NewUnitProfile = Omit<UnitProfile, 'unitId' | 'unitType' | 'parentUnitName' | 'updatedAt'>;

export interface ManagedUnitSummary {
  unit: Unit;
  unitType: ManagedUnitType | null;
  activeGroupCount: number;
}

export interface ManagedUnitDetails extends ManagedUnitSummary {
  stake: Stake;
  profile: UnitProfile | undefined;
  groups: UnitGroup[];
}

export interface UnitLocationForm {
  street?: string;
  number?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  complement?: string;
  zipCode?: string;
}

export const MISSIONARY_COORDINATION_WEEKDAYS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

/** Normaliza o nome do dia da semana da coordenação missionária para o rótulo canônico. */
export function normalizeMissionaryWeekday(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const normalized = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized.startsWith('dom')) return 'Domingo';
  if (normalized.startsWith('seg')) return 'Segunda-feira';
  if (normalized.startsWith('ter')) return 'Terça-feira';
  if (normalized.startsWith('qua')) return 'Quarta-feira';
  if (normalized.startsWith('qui')) return 'Quinta-feira';
  if (normalized.startsWith('sex')) return 'Sexta-feira';
  if (normalized.startsWith('sab')) return 'Sábado';
  return clean;
}

export interface UnitAdministrativeForm {
  name: string;
  unitType: ManagedUnitType;
  meetingTime: string;
  meetingLocation?: string;
  missionaryCoordinationDay?: string;
  location?: UnitLocationForm;
}

/** Perfis antigos podem estar ausentes; o nome só auxilia a exibição, sem gravar um tipo inferido. */
function displayUnitType(unit: Unit, profile?: UnitProfile): ManagedUnitType | null {
  if (profile?.unitType === 'ala' || profile?.unitType === 'ramo') return profile.unitType;
  const name = normalizeSearchString(unit.name);
  if (name.startsWith('ala ')) return 'ala';
  if (name.startsWith('ramo ')) return 'ramo';
  return null;
}

/** Leitura administrativa e filtros usam sempre a Estaca antes de acessar perfis e grupos. */
export function listManagedUnits(
  stakeId: string,
  options: { search?: string; status?: 'active' | 'inactive' | 'all' } = {},
  store: ManagementStore = db
): ManagedUnitSummary[] {
  const status = options.status ?? 'active';
  return listStakeUnits(stakeId, { includeInactive: true }, store)
    .filter(unit => status === 'all' || (unit.active === false ? 'inactive' : 'active') === status)
    .filter(unit => matchesNormalizedSearch(unit.name, options.search))
    .map(unit => ({
      unit,
      unitType: displayUnitType(unit, store.getUnitProfile(unit.id)),
      activeGroupCount: store.getGroupsForUnit(unit.id).length,
    }))
    .sort((a, b) => a.unit.name.localeCompare(b.unit.name, 'pt-BR'));
}

export function getManagedUnitDetails(stakeId: string, unitId: string, store: ManagementStore = db): ManagedUnitDetails {
  const unit = requireUnitForStake(stakeId, unitId, { allowInactive: true }, store);
  const stake = requireStake(stakeId, store);
  const profile = store.getUnitProfile(unitId);
  const groups = listUnitGroups(stakeId, unitId, { includeInactive: true }, store);
  return {
    unit, stake, profile, groups,
    unitType: displayUnitType(unit, profile),
    activeGroupCount: groups.filter(group => group.status === 'active').length,
  };
}

/** Mantém todos os padrões para o perfil inicial em um único lugar. */
export function createUnitFromAdministrativeForm(
  stakeId: string,
  input: UnitAdministrativeForm,
  store: ManagementStore = db
): Unit {
  const mergedLocation = input.location || {};
  return createUnit(stakeId, {
    name: input.name,
    unitType: input.unitType,
    profile: {
      location: mergedLocation,
      sacramentMeeting: {
        dayOfWeek: 'Domingo',
        time: input.meetingTime?.trim() || '09:00',
        location: input.meetingLocation?.trim() || [mergedLocation.street, mergedLocation.number].filter(Boolean).join(', ') || undefined,
      },
      otherMeetings: [],
      leadership: [],
    },
  }, store);
}

/** Preserva campos existentes do perfil durante uma edição administrativa básica. */
export function updateUnitFromAdministrativeForm(
  stakeId: string,
  unitId: string,
  input: UnitAdministrativeForm,
  store: ManagementStore = db
): Unit {
  requireUnitForStake(stakeId, unitId, {}, store);
  const previous = store.getUnitProfile(unitId);
  const meetingTime = input.meetingTime?.trim() ?? '';
  const mergedLocation = {
    ...previous?.location,
    ...(input.location || {}),
  };
  const missionaryCoordination =
    input.missionaryCoordinationDay !== undefined
      ? {
          ...(previous?.missionaryCoordination || {}),
          dayOfWeek: normalizeMissionaryWeekday(input.missionaryCoordinationDay) || undefined,
        }
      : previous?.missionaryCoordination;

  const profile: UnitProfile = {
    ...(previous ?? {
      unitId,
      location: {},
      otherMeetings: [],
      leadership: [],
      updatedAt: '',
    }),
    unitId,
    unitType: input.unitType,
    location: mergedLocation,
    sacramentMeeting: {
      ...previous?.sacramentMeeting,
      dayOfWeek: previous?.sacramentMeeting?.dayOfWeek || 'Domingo',
      time: meetingTime,
      location:
        input.meetingLocation !== undefined
          ? (input.meetingLocation.trim() || undefined)
          : (previous?.sacramentMeeting?.location || [mergedLocation.street, mergedLocation.number].filter(Boolean).join(', ') || undefined),
    },
    ...(missionaryCoordination ? { missionaryCoordination } : {}),
  };
  return updateUnit(stakeId, unitId, { name: input.name, profile }, store);
}

function requireStake(stakeId: string, store: ManagementStore): Stake {
  const stake = store.getStake(stakeId);
  if (!stake || stake.status !== 'active') {
    throw new Error('Estaca ativa não encontrada para a operação administrativa.');
  }
  return stake;
}

/** Checa a Estaca antes de carregar ou modificar uma unidade. */
export function requireUnitForStake(
  stakeId: string,
  unitId: string,
  options: { allowInactive?: boolean } = {},
  store: ManagementStore = db
): Unit {
  requireStake(stakeId, store);
  const unit = store.getUnit(unitId);
  if (!unit || unit.stakeId !== stakeId) {
    throw new Error('Unidade não encontrada no escopo da Estaca.');
  }
  if (unit.active === false && !options.allowInactive) {
    throw new Error('A unidade está inativa.');
  }
  return unit;
}

function requireGroupForStake(stakeId: string, unitId: string, groupId: string, store: ManagementStore): UnitGroup {
  requireUnitForStake(stakeId, unitId, {}, store);
  const group = store.getGroup(groupId);
  if (!group || group.responsibleUnitId !== unitId) {
    throw new Error('Grupo não encontrado no escopo da unidade e da Estaca.');
  }
  return group;
}

function requireManagedProfile(profile: UnitProfile): void {
  if ((profile.unitType !== 'ala' && profile.unitType !== 'ramo') ||
      !profile.location || !profile.sacramentMeeting?.dayOfWeek?.trim() ||
      !profile.sacramentMeeting.time?.trim() ||
      !Array.isArray(profile.otherMeetings) || !Array.isArray(profile.leadership)) {
    throw new Error('Informe um perfil completo para uma Ala ou um Ramo. Grupos usam UnitGroup.');
  }
}

/** Lista apenas as unidades da Estaca; inativas são consultáveis sob demanda para administração. */
export function listStakeUnits(stakeId: string, options: { includeInactive?: boolean } = {}, store: ManagementStore = db): Unit[] {
  requireStake(stakeId, store);
  const units = store.getUnitsByStake(stakeId);
  return options.includeInactive ? units : units.filter(unit => unit.active !== false);
}

/** Unit e UnitProfile são gravados como uma operação única no armazenamento atual. */
export function createUnit(
  stakeId: string,
  input: { name: string; unitType: ManagedUnitType; profile: NewUnitProfile },
  store: ManagementStore = db
): Unit {
  const stake = requireStake(stakeId, store);
  const name = input.name?.trim();
  if (!name) throw new Error('Informe o nome da unidade.');
  const id = `u_${generateId()}`;
  if (store.getUnit(id)) throw new Error('Identificador de unidade já existente.');
  const profile: UnitProfile = {
    ...input.profile,
    unitId: id,
    unitType: input.unitType,
    parentUnitName: stake.name,
    updatedAt: new Date().toISOString(),
  };
  requireManagedProfile(profile);
  const unit: Unit = { id, name, active: true, stakeId: stake.id };
  store.saveUnitWithProfile(unit, profile);
  return unit;
}

export function updateUnit(
  stakeId: string,
  unitId: string,
  changes: { name?: string; profile?: UnitProfile },
  store: ManagementStore = db
): Unit {
  const unit = requireUnitForStake(stakeId, unitId, {}, store);
  const name = changes.name === undefined ? unit.name : changes.name.trim();
  if (!name) throw new Error('Informe o nome da unidade.');
  const previousProfile = store.getUnitProfile(unitId);
  const profile = changes.profile ?? previousProfile;
  if (!profile || profile.unitId !== unitId) {
    throw new Error('O perfil deve pertencer à unidade administrada.');
  }
  requireManagedProfile(profile);
  const stake = requireStake(stakeId, store);
  const updated: Unit = { ...unit, name };
  store.saveUnitWithProfile(updated, {
    ...profile,
    parentUnitName: stake.name,
    updatedAt: new Date().toISOString(),
  });
  return updated;
}

export function inactivateUnit(stakeId: string, unitId: string, store: ManagementStore = db): Unit {
  const unit = requireUnitForStake(stakeId, unitId, { allowInactive: true }, store);
  if (unit.active === false) return unit;
  const updated = { ...unit, active: false };
  store.saveUnit(updated);
  return updated;
}

export function reactivateUnit(stakeId: string, unitId: string, store: ManagementStore = db): Unit {
  const unit = requireUnitForStake(stakeId, unitId, { allowInactive: true }, store);
  if (unit.active === true) return unit;
  const updated = { ...unit, active: true };
  store.saveUnit(updated);
  return updated;
}

export function listUnitGroups(
  stakeId: string,
  unitId: string,
  options: { includeInactive?: boolean } = {},
  store: ManagementStore = db
): UnitGroup[] {
  requireUnitForStake(stakeId, unitId, { allowInactive: true }, store);
  return store.getGroupsForUnit(unitId, options.includeInactive);
}

/** A criação também reativa um grupo homônimo encerrado, preservando o ID. */
export function createUnitGroup(
  stakeId: string,
  unitId: string,
  input: Omit<CreateUnitGroupInput, 'responsibleUnitId'>,
  store: ManagementStore = db
): { group: UnitGroup; reactivated: boolean } {
  requireUnitForStake(stakeId, unitId, {}, store);
  return store.createOrReactivateGroup({ ...input, responsibleUnitId: unitId });
}

export function updateUnitGroup(
  stakeId: string,
  unitId: string,
  groupId: string,
  changes: Pick<UnitGroup, 'name' | 'dayOfWeek' | 'time' | 'location'> & { onlineUrl?: string },
  store: ManagementStore = db
): UnitGroup {
  requireGroupForStake(stakeId, unitId, groupId, store);
  return store.updateGroupForUnit(groupId, unitId, changes);
}

export function inactivateUnitGroup(
  stakeId: string,
  unitId: string,
  groupId: string,
  options?: { unassignMembers?: boolean },
  store: ManagementStore = db
): UnitGroup {
  requireGroupForStake(stakeId, unitId, groupId, store);
  return store.inactivateGroupForUnit(groupId, unitId, undefined, options);
}

export function reactivateUnitGroup(stakeId: string, unitId: string, groupId: string, store: ManagementStore = db): UnitGroup {
  requireGroupForStake(stakeId, unitId, groupId, store);
  return store.activateGroupForUnit(groupId, unitId);
}

export interface GraduateGroupToBranchInput {
  newBranchName: string;
  meetingTime: string;
  meetingLocation?: string;
  transferMembers?: boolean;
}

/**
 * Transforma um Grupo Vinculado em um Ramo independente quando este atinge maturidade
 * de crescimento, transferindo os membros e desvinculando-o da unidade principal
 * sem corromper ou perder o histórico anterior.
 */
export function graduateGroupToBranch(
  stakeId: string,
  unitId: string,
  groupId: string,
  input: GraduateGroupToBranchInput,
  store: ManagementStore = db
): { newUnit: Unit; transferredCount: number; group: UnitGroup } {
  requireGroupForStake(stakeId, unitId, groupId, store);
  const group = store.getGroup(groupId)!;

  // 1. Criar o novo Ramo independente na Estaca
  const newUnit = createUnit(
    stakeId,
    {
      name: input.newBranchName.trim(),
      unitType: 'ramo',
      profile: {
        location: {},
        sacramentMeeting: {
          dayOfWeek: 'Domingo',
          time: input.meetingTime.trim(),
          location: input.meetingLocation?.trim() || undefined,
        },
        otherMeetings: [],
        leadership: [],
      },
    },
    store
  );

  // 2. Transferir membros designados do grupo para o novo ramo
  let transferredCount = 0;
  if (input.transferMembers !== false) {
    const allMembers = store.getMembers(unitId);
    const effectiveDate = formatLocalDate(new Date());
    const saveMember = store.saveMember ? store.saveMember.bind(store) : db.saveMember.bind(db);
    for (const m of allMembers) {
      if (m.assignedGroupId === groupId) {
        const { assignedGroupId: _, ...rest } = m;
        const transferred = recordMemberUnitTransfer(rest as Member, newUnit.id, {
          effectiveDate,
          notes: `Criação do ramo a partir do grupo ${group.name}`,
        });
        handleMemberCallingsOnTransfer(store, m.id, unitId);
        handleMemberAccountTransfer(m.id, unitId, newUnit.id, newUnit.name);
        saveMember(transferred, { skipFamilyCleanup: true });
        transferredCount++;
      }
    }
  }

  // 3. Encerrar operacionalmente o grupo na unidade de origem, preservando seu histórico intacto
  const inactivated = store.inactivateGroupForUnit(groupId, unitId, undefined, { unassignMembers: true });

  return {
    newUnit,
    transferredCount,
    group: inactivated,
  };
}

export interface TransferMemberResult {
  member: Member;
  fromUnitName: string;
  toUnitName: string;
}

/**
 * Transfere um membro entre unidades da Estaca, preservando seu histórico,
 * desvinculando de grupos e chamados da unidade antiga e atualizando para a nova unidade.
 */
export function transferMemberBetweenUnits(
  stakeId: string,
  memberId: string,
  targetUnitId: string,
  options?: { effectiveDate?: string; notes?: string; newLeaderId?: string },
  store: ManagementStore = db
): TransferMemberResult {
  requireStake(stakeId, store);
  const targetUnit = requireUnitForStake(stakeId, targetUnitId, {}, store);
  const member = db.getMember(memberId);
  if (!member) {
    throw new Error('Membro não encontrado.');
  }
  if (member.unitId === targetUnitId) {
    throw new Error('O membro já pertence à unidade de destino selecionada.');
  }
  const sourceUnitId = member.unitId;
  const sourceUnit = db.getUnit(sourceUnitId);
  const fromUnitName = sourceUnit?.name || 'Unidade anterior';

  const { assignedGroupId: _, ...rest } = member;
  const effectiveDate = options?.effectiveDate || formatLocalDate(new Date());
  const updatedMember = recordMemberUnitTransfer(rest as Member, targetUnit.id, {
    effectiveDate,
    notes: options?.notes || `Transferência de ${fromUnitName} para ${targetUnit.name}`,
  });

  // Trata chamados: desvincula da unidade de origem, preserva chamados da Estaca
  handleMemberCallingsOnTransfer(store, member.id, sourceUnitId);

  // Trata contas: preserva acesso da Estaca, inativa permissões da unidade antiga
  handleMemberAccountTransfer(member.id, sourceUnitId, targetUnit.id, targetUnit.name);

  // Trata família: remove o membro da família original na unidade de origem (isolamento rígido de unidade)
  // Regra: Não cria família na nova unidade; a pessoa chega sem vínculo familiar.
  const getFamily = store.getFamilyForMember ? store.getFamilyForMember.bind(store) : db.getFamilyForMember.bind(db);
  const saveFamily = store.saveFamily ? store.saveFamily.bind(store) : db.saveFamily.bind(db);
  const deleteFamily = store.deleteFamily ? store.deleteFamily.bind(store) : db.deleteFamily.bind(db);
  const family = getFamily(sourceUnitId, member.id);
  
  if (family) {
    const remainingMembers = family.members.filter(m => m.memberId !== member.id);
    let newLeaderId = family.leaderMemberId;
    
    if (family.leaderMemberId === member.id) {
       if (options?.newLeaderId && remainingMembers.some(m => m.memberId === options.newLeaderId)) {
          newLeaderId = options.newLeaderId;
       } else if (remainingMembers.length === 1) {
          // Responsável único quando resta somente uma pessoa
          newLeaderId = remainingMembers[0].memberId;
       } else {
          // Não atribua arbitrariamente a liderança familiar a outro integrante quando houver múltiplas pessoas
          newLeaderId = '';
       }
    }
    
    if (remainingMembers.length > 0) {
       saveFamily({
         ...family,
         members: remainingMembers,
         leaderMemberId: newLeaderId,
       });
    } else {
       deleteFamily(family.id);
    }
  }

  const saveMember = store.saveMember ? store.saveMember.bind(store) : db.saveMember.bind(db);
  saveMember(updatedMember, { skipFamilyCleanup: true });

  return {
    member: updatedMember,
    fromUnitName,
    toUnitName: targetUnit.name,
  };
}

export interface TransferFamilyResult {
  family: UnitFamily;
  transferredMembers: Member[];
  fromUnitName: string;
  toUnitName: string;
}

/**
 * Operação explícita de transferência de família completa entre unidades da Estaca:
 * - Transfere todos os seus integrantes para a unidade de destino.
 * - Preserve a composição familiar e as relações de parentesco (link.role).
 * - Preserve o responsável familiar (leaderMemberId), já que ele é transferido junto.
 * - Faça com que a família passe a pertencer exclusivamente à unidade de destino.
 * - Não mantenha cópia ativa da família na unidade de origem.
 * - Evita duplicações de membros ou famílias.
 * - Desvincula os chamados eclesiásticos de liderança na unidade de origem (ficando vagos).
 */
export function transferFamilyBetweenUnits(
  stakeId: string,
  familyId: string,
  targetUnitId: string,
  options?: { effectiveDate?: string; notes?: string },
  store: ManagementStore = db
): TransferFamilyResult {
  requireStake(stakeId, store);
  const targetUnit = requireUnitForStake(stakeId, targetUnitId, {}, store);
  const getFamily = store.getFamily ? store.getFamily.bind(store) : db.getFamily.bind(db);
  const family = getFamily(familyId);
  if (!family) {
    throw new Error('Família não encontrada.');
  }
  if (family.unitId === targetUnitId) {
    throw new Error('A família já pertence à unidade de destino selecionada.');
  }

  const sourceUnitId = family.unitId;
  const sourceUnit = db.getUnit(sourceUnitId);
  const fromUnitName = sourceUnit?.name || 'Unidade anterior';
  const effectiveDate = options?.effectiveDate || formatLocalDate(new Date());
  const notes = options?.notes || `Transferência da família completa ${family.name} de ${fromUnitName} para ${targetUnit.name}`;

  // 1. Transfere todos os integrantes da família para a unidade de destino
  const transferredMembers: Member[] = [];
  const saveMember = store.saveMember ? store.saveMember.bind(store) : db.saveMember.bind(db);

  for (const link of family.members) {
    const member = db.getMember(link.memberId);
    if (!member) continue;

    const { assignedGroupId: _, ...rest } = member;
    const updatedMember = recordMemberUnitTransfer(rest as Member, targetUnit.id, {
      effectiveDate,
      notes,
    });

    // Chamados eclesiásticos: desvincula da unidade de origem deixando vaga aberta
    handleMemberCallingsOnTransfer(store, member.id, sourceUnitId);

    // Contas de usuário: atualiza unidade de residência
    handleMemberAccountTransfer(member.id, sourceUnitId, targetUnit.id, targetUnit.name);

    saveMember(updatedMember, { skipFamilyCleanup: true });
    transferredMembers.push(updatedMember);
  }

  // 2. Transfere a família inteira para a unidade de destino
  // Preserva: id da família, nome, leaderMemberId, e membros/parentescos
  // A família passa a pertencer exclusivamente à unidade de destino sem cópia na origem
  const now = new Date().toISOString();
  const movedFamily: UnitFamily = {
    ...family,
    unitId: targetUnit.id,
    updatedAt: now,
  };

  const saveFamily = store.saveFamily ? store.saveFamily.bind(store) : db.saveFamily.bind(db);
  saveFamily(movedFamily);

  return {
    family: movedFamily,
    transferredMembers,
    fromUnitName,
    toUnitName: targetUnit.name,
  };
}

export interface BishopricCallingInfo {
  id: string;
  title: string;
  organization: string;
  subtopic?: string;
  order: number;
  memberId?: string;
  memberName?: string;
  account?: UserAccount;
}

export function toAccountCallingTitle(unitCallingTitle: string, isRamo: boolean): string {
  const t = unitCallingTitle.toLowerCase();
  if (t === 'bispo') return 'Bispo';
  if (t.includes('presidente do ramo')) return 'Presidente do Ramo';
  if (t.includes('primeiro conselheiro')) return 'Primeiro Conselheiro';
  if (t.includes('segundo conselheiro')) return 'Segundo Conselheiro';
  if (t.includes('secretár') || t.includes('secretar')) return 'Secretário';
  return unitCallingTitle;
}

export function isBishopricOrClerkCalling(calling: UnitCalling): boolean {
  const org = (calling.organization || '').toLowerCase();
  const title = (calling.title || '').toLowerCase();
  return (
    org.includes('bispado') ||
    org.includes('ramo') ||
    org.includes('secretár') ||
    org.includes('secretar') ||
    title === 'bispo' ||
    title === 'presidente do ramo' ||
    title.includes('conselheiro no bispado') ||
    title.includes('conselheiro no ramo') ||
    title.includes('secretário executivo') ||
    title.includes('secretario executivo') ||
    title.includes('secretário da ala') ||
    title.includes('secretário do ramo') ||
    title.includes('secretário adjunto') ||
    title.includes('secretario adjunto')
  );
}

function getCallingCanonicalOrder(title: string): number {
  const t = title.toLowerCase();
  if (t === 'bispo' || t === 'presidente do ramo') return 1;
  if (t.includes('primeiro conselheiro')) return 2;
  if (t.includes('segundo conselheiro')) return 3;
  if (t.includes('secretário executivo') || t.includes('secretario executivo')) return 4;
  if (t.includes('secretário da ala') || t.includes('secretário do ramo') || t === 'secretário') return 5;
  if (t.includes('assistente') || t.includes('adjunto')) return 6;
  return 10;
}

export function getBishopricCallingsForUnit(
  unitId: string,
  unitType?: ManagedUnitType,
  store: ManagementStore = db
): BishopricCallingInfo[] {
  const callings = store.getUnitCallings(unitId);
  const accounts = (store.getUserAccounts ? store.getUserAccounts() : db.getUserAccounts())
    .filter(a => (a.unitId === unitId || a.memberUnitId === unitId) && a.status !== 'inactive');

  const filtered = callings.filter(isBishopricOrClerkCalling);

  const sorted = [...filtered].sort((a, b) => {
    const orderA = getCallingCanonicalOrder(a.title);
    const orderB = getCallingCanonicalOrder(b.title);
    if (orderA !== orderB) return orderA - orderB;
    return (a.order ?? 0) - (b.order ?? 0);
  });

  return sorted.map(c => {
    const account = accounts.find(a =>
      (c.memberId && a.memberId === c.memberId) ||
      (c.memberName && a.memberName.toLowerCase().trim() === c.memberName.toLowerCase().trim())
    );

    return {
      id: c.id,
      title: c.title,
      organization: c.organization,
      subtopic: c.subtopic,
      order: getCallingCanonicalOrder(c.title),
      memberId: c.memberId,
      memberName: c.memberName,
      account,
    };
  });
}

export function saveBishopricCallingAssignments(
  unitId: string,
  assignments: { callingId: string; memberId?: string; memberName?: string }[],
  options: { isRamo?: boolean } = {},
  store: ManagementStore = db
): void {
  const callings = store.getUnitCallings(unitId);
  const accounts = store.getUserAccounts ? store.getUserAccounts() : db.getUserAccounts();
  const isRamo = options.isRamo ?? false;

  for (const asgn of assignments) {
    const calling = callings.find(c => c.id === asgn.callingId);
    if (!calling) continue;

    const previousMemberId = calling.memberId;
    const isMemberChanged = previousMemberId !== asgn.memberId;

    if (isMemberChanged) {
      calling.memberId = asgn.memberId ? asgn.memberId : undefined;
      calling.memberName = asgn.memberName ? asgn.memberName : undefined;
      calling.dateAssigned = asgn.memberId ? new Date().toISOString() : undefined;
      store.saveUnitCalling(calling);

      // Sincroniza Presidente do Quórum de Sacerdotes se o chamado for Bispo
      const isBispo = calling.title.toLowerCase() === 'bispo' || calling.title.toLowerCase() === 'presidente do ramo';
      if (isBispo) {
        const priestQuorum = callings.find(c => 
          c.sameAsBispo || c.title.toLowerCase().includes('presidente do quórum de sacerdotes')
        );
        if (priestQuorum) {
          priestQuorum.memberId = calling.memberId;
          priestQuorum.memberName = calling.memberName;
          priestQuorum.dateAssigned = calling.dateAssigned;
          store.saveUnitCalling(priestQuorum);
        }
      }

      // Sincroniza com as contas do Gerenciamento de Contas
      const accountTitle = toAccountCallingTitle(calling.title, isRamo);

      // Se o novo membro designado tiver uma conta ativa no sistema, atualiza seu chamado e unidade
      if (calling.memberId && accounts.length > 0) {
        const memberAccount = accounts.find(a => a.memberId === calling.memberId && a.accessArea === 'unidade');
        if (memberAccount) {
          memberAccount.callingTitle = accountTitle;
          memberAccount.unitId = unitId;
          memberAccount.updatedAt = new Date().toISOString();
          store.saveUserAccount(memberAccount);
        }
      }
    }
  }
}


