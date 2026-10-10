import { db } from '../storage';
import { Unit, Member } from '../types';
import { requireActiveStake, listStakeOrganizations, StakeOrganizationStore } from './stake-organizations';
import { listStakeCallings, StakeCallingStore } from './stake-callings';
import { listStakeAssignments, StakeAssignmentStore } from './stake-assignments';

export type StakeLeadershipStore = StakeCallingStore &
  StakeAssignmentStore &
  StakeOrganizationStore & {
    getUnitsByStake?: (stakeId: string) => Unit[];
    getMembers?: (unitId: string) => Member[];
  };

export interface StakeLeadershipMemberInfo {
  memberId: string;
  name: string;
  unitId: string;
  unitName: string;
}

export interface PresidencyCallingItem {
  id: string;
  callingId: string;
  title: string;
  memberId: string;
  memberName: string;
  unitId: string;
  unitName: string;
  member: StakeLeadershipMemberInfo;
  sustainedAt?: string;
  organizationId: string;
  organizationName: string;
}

export interface HighCouncilCallingItem {
  id: string;
  callingId: string;
  title: string;
  memberId: string;
  memberName: string;
  unitId: string;
  unitName: string;
  member: StakeLeadershipMemberInfo;
  sustainedAt?: string;
  organizationId: string;
  organizationName: string;
}

export interface LeadershipAssignmentItem {
  id: string;
  assignmentId: string;
  title: string;
  responsibilityType: string;
  memberId: string;
  memberName: string;
  memberUnitId: string;
  memberUnitName: string;
  member: StakeLeadershipMemberInfo;
  accompaniedUnitNames: string[];
  unitAccompaniedDisplay: string;
  organizationId?: string;
  organizationName?: string;
  notes?: string;
  startDate: string;
  createdAt: string;
}

export interface StakeLeadershipSummary {
  presidency: PresidencyCallingItem[];
  highCouncil: HighCouncilCallingItem[];
  assignments: LeadershipAssignmentItem[];
}

/**
 * Normaliza textos para comparações seguras sem sensibilidade a acentos ou maiúsculas.
 */
function normalizeText(text?: string | null): string {
  if (!text || typeof text !== 'string') return '';
  return text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Determina o ranking hierárquico canônico na Presidência da Estaca:
 * 1. Presidente da Estaca
 * 2. 1º Conselheiro
 * 3. 2º Conselheiro
 * 4. Secretário Executivo da Estaca
 * 5. Secretário da Estaca
 * 10. Outros chamados da Presidência
 */
function getPresidencyRank(title: string): number {
  const norm = normalizeText(title);
  if (norm.includes('presidente') && !norm.includes('conselheiro')) return 1;
  if (norm.includes('1') || norm.includes('primeiro')) return 2;
  if (norm.includes('2') || norm.includes('segundo')) return 3;
  if (norm.includes('executivo')) return 4;
  if (norm.includes('secretario')) return 5;
  return 10;
}

/**
 * Obtém o resumo consolidado da liderança da Estaca (Presidência, Sumo Conselho e Responsabilidades).
 * Consulta exclusivamente os serviços do módulo SUMO (stake-organizations, stake-callings e stake-assignments),
 * utilizando as referências e membros existentes sem realizar mutações de unidade ou dados pessoais.
 *
 * Não cria membros nem altera suas unidades de origem.
 */
export function getStakeLeadershipSummary(
  stakeId: string,
  store: StakeLeadershipStore = db
): StakeLeadershipSummary {
  requireActiveStake(stakeId, store);

  // 1. Identifica organizações de liderança
  const organizations = listStakeOrganizations(stakeId, { status: 'active' }, store);

  const presidencyOrgIds = new Set(
    organizations
      .filter(
        org =>
          org.type === 'presidencia_estaca' ||
          normalizeText(org.name).includes('presidencia')
      )
      .map(org => org.id)
  );

  const highCouncilOrgIds = new Set(
    organizations
      .filter(
        org =>
          org.type === 'sumo_conselho' ||
          normalizeText(org.name).includes('sumo conselho')
      )
      .map(org => org.id)
  );

  // 2. Consulta chamados ativos através do serviço oficial stake-callings
  const activeCallingDetails = listStakeCallings(stakeId, { status: 'active' }, store);

  const presidency: PresidencyCallingItem[] = [];
  const highCouncil: HighCouncilCallingItem[] = [];

  for (const item of activeCallingDetails) {
    const { calling, member, organization, unit } = item;

    const memberInfo: StakeLeadershipMemberInfo = {
      memberId: member.id,
      name: member.fullName,
      unitId: member.unitId || '',
      unitName: unit?.name || 'Unidade não identificada',
    };

    const isPresidency =
      presidencyOrgIds.has(calling.organizationId) ||
      normalizeText(calling.title).includes('presidente da estaca') ||
      normalizeText(calling.title).includes('conselheiro da presidencia');

    const isHighCouncil =
      highCouncilOrgIds.has(calling.organizationId) ||
      normalizeText(calling.title).includes('sumo conselho') ||
      normalizeText(calling.title).includes('sumo conselheiro');

    if (isPresidency) {
      presidency.push({
        id: calling.id,
        callingId: calling.id,
        title: calling.title,
        memberId: member.id,
        memberName: memberInfo.name,
        unitId: memberInfo.unitId,
        unitName: memberInfo.unitName,
        member: memberInfo,
        sustainedAt: calling.sustainedAt,
        organizationId: calling.organizationId,
        organizationName: organization.name,
      });
    } else if (isHighCouncil) {
      highCouncil.push({
        id: calling.id,
        callingId: calling.id,
        title: calling.title,
        memberId: member.id,
        memberName: memberInfo.name,
        unitId: memberInfo.unitId,
        unitName: memberInfo.unitName,
        member: memberInfo,
        sustainedAt: calling.sustainedAt,
        organizationId: calling.organizationId,
        organizationName: organization.name,
      });
    }
  }

  // Ordenação hierárquica canônica da Presidência
  presidency.sort((a, b) => {
    const rankA = getPresidencyRank(a.title);
    const rankB = getPresidencyRank(b.title);
    if (rankA !== rankB) return rankA - rankB;
    return a.title.localeCompare(b.title, 'pt-BR');
  });

  // Ordenação alfabética do Sumo Conselho pelo nome do membro
  highCouncil.sort((a, b) => a.memberName.localeCompare(b.memberName, 'pt-BR'));

  // 3. Consulta designações administrativas ativas através do serviço stake-assignments
  const activeAssignmentDetails = listStakeAssignments(stakeId, { status: 'active' }, store);
  const assignments: LeadershipAssignmentItem[] = [];

  for (const item of activeAssignmentDetails) {
    const { assignment, member, memberHomeUnit, relatedUnits, relatedOrganization } = item;

    const memberInfo: StakeLeadershipMemberInfo = {
      memberId: member.id,
      name: member.fullName,
      unitId: member.unitId || '',
      unitName: memberHomeUnit?.name || 'Unidade não identificada',
    };

    const accompaniedUnitNames = relatedUnits.map(u => u.name);
    const unitAccompaniedDisplay =
      accompaniedUnitNames.length > 0
        ? accompaniedUnitNames.join(', ')
        : 'Acompanhamento geral';

    assignments.push({
      id: assignment.id,
      assignmentId: assignment.id,
      title: assignment.title,
      responsibilityType: assignment.responsibilityType,
      memberId: member.id,
      memberName: memberInfo.name,
      memberUnitId: memberInfo.unitId,
      memberUnitName: memberInfo.unitName,
      member: memberInfo,
      accompaniedUnitNames,
      unitAccompaniedDisplay,
      organizationId: assignment.relatedOrganizationId,
      organizationName: relatedOrganization?.name,
      notes: assignment.notes,
      startDate: assignment.startDate,
      createdAt: assignment.createdAt,
    });
  }

  // Ordenar designações por data de início mais recente
  assignments.sort((a, b) => b.startDate.localeCompare(a.startDate));

  return {
    presidency,
    highCouncil,
    assignments,
  };
}

/**
 * Formata data ISO (AAAA-MM-DD) para exibição institucional (DD/MM/AAAA).
 */
export function formatLeadershipDateDisplay(dateStr?: string): string {
  if (!dateStr) return '';
  const clean = dateStr.slice(0, 10).trim();
  const parts = clean.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  return dateStr;
}

export interface StakeEligibleMemberOption {
  id: string;
  name: string;
  unitId: string;
  unitName: string;
}

/**
 * Lista membros elegíveis pertencentes a unidades ativas da Estaca
 * para seleção em chamados ou designações administrativas do SUMO.
 * Não altera nem cria membros.
 */
export function getStakeEligibleMembers(
  stakeId: string,
  store: StakeLeadershipStore = db
): StakeEligibleMemberOption[] {
  requireActiveStake(stakeId, store);
  const units: Unit[] = typeof store.getUnitsByStake === 'function' ? store.getUnitsByStake(stakeId) : [];
  const result: StakeEligibleMemberOption[] = [];

  for (const unit of units) {
    if (!unit.active) continue;
    const members: Member[] = typeof store.getMembers === 'function' ? store.getMembers(unit.id) : [];
    for (const m of members) {
      result.push({
        id: m.id,
        name: m.fullName,
        unitId: unit.id,
        unitName: unit.name,
      });
    }
  }

  return result.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export interface StakeUnitOption {
  id: string;
  name: string;
}

/**
 * Lista unidades ativas da Estaca para seleção de acompanhamentos.
 */
export function getStakeUnitsList(
  stakeId: string,
  store: StakeLeadershipStore = db
): StakeUnitOption[] {
  requireActiveStake(stakeId, store);
  const units: Unit[] = typeof store.getUnitsByStake === 'function' ? store.getUnitsByStake(stakeId) : [];
  return units
    .filter((u: Unit) => u.active !== false)
    .map((u: Unit) => ({ id: u.id, name: u.name }))
    .sort((a: StakeUnitOption, b: StakeUnitOption) => a.name.localeCompare(b.name, 'pt-BR'));
}


/**
 * Opções de líderes que podem ser utilizados como discursantes em programações da Estaca.
 * Utiliza somente dados administrativos existentes do SUMO.
 */
export function getStakeSpeakerOptions(stakeId: string, store: StakeLeadershipStore = db) {
  const summary = getStakeLeadershipSummary(stakeId, store);
  return [
    ...summary.presidency.map(item => ({
      id: item.memberId,
      name: item.memberName,
      role: item.title,
      unitName: item.unitName,
    })),
    ...summary.highCouncil.map(item => ({
      id: item.memberId,
      name: item.memberName,
      role: item.title,
      unitName: item.unitName,
    })),
    ...summary.assignments.map(item => ({
      id: item.memberId,
      name: item.memberName,
      role: item.responsibilityType,
      unitName: item.memberUnitName,
    })),
  ].filter((item, index, arr) => arr.findIndex(x => x.id === item.id) === index)
    .sort((a,b) => a.name.localeCompare(b.name, 'pt-BR'));
}
