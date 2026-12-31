import { db } from '../storage';
import {
  getMatchedMissionaryResponsibilities,
  hasMissionaryHighCouncilResponsibility,
} from '../constants/account-management';
import type {
  AccountAccessMode,
  AccountModuleCardPermissions,
  HighCouncilUnitsScope,
  ModuleCardAccessLevel,
  UnitAccessScope,
  User,
  UserAccount,
  UserAccountPermissions,
} from '../types';
import { ensureDefaultLeaderAccounts } from './account-management';
import { getStakeLeadershipSummary } from './stake-leadership';
import { CONTAGEM_STAKE_ID } from './stakes';

export interface ModuleCardDefinition {
  id: string;
  module: 'conselho' | 'gestao';
  title: string;
  description: string;
}

export const CONSELHO_MODULE_CARDS: ModuleCardDefinition[] = [
  {
    id: 'reuniao_sumo',
    module: 'conselho',
    title: 'Reunião do Sumo Conselho',
    description: 'Agendamento, pautas e atas das reuniões do Conselho.',
  },
  {
    id: 'coordenacao_missionaria',
    module: 'conselho',
    title: 'Coordenação Missionária',
    description: 'Acompanhamento semanal, reuniões e guia missionário.',
  },
  {
    id: 'lideranca',
    module: 'conselho',
    title: 'Liderança da Estaca',
    description: 'Presidência, Sumo Conselho e organizações auxiliares.',
  },
  {
    id: 'guia',
    module: 'conselho',
    title: 'Guia de Atuação',
    description: 'Unidades e responsabilidades dos conselheiros (VA/RT).',
  },
  {
    id: 'escalas',
    module: 'conselho',
    title: 'Oradores de 4º domingo',
    description: 'Escala mensal e temas de discursos nas unidades.',
  },
  {
    id: 'conferencias',
    module: 'conselho',
    title: 'Conferências da Estaca',
    description: 'Planejamento, programação e histórico das conferências.',
  },
  {
    id: 'conferencias_unidades',
    module: 'conselho',
    title: 'Conferências das Unidades',
    description: 'Datas, horários e detalhes das conferências das alas e ramos.',
  },
  {
    id: 'mordomias',
    module: 'conselho',
    title: 'Mordomia e Designações',
    description: 'Orientações personalizadas conforme as mordomias.',
  },
];

export const GESTAO_MODULE_CARDS: ModuleCardDefinition[] = [
  {
    id: 'frequencia_retroativa',
    module: 'gestao',
    title: 'Frequência Retroativa',
    description: 'Liberação para lançamento de frequência fora de domingo.',
  },
  {
    id: 'gerenciamento_contas',
    module: 'gestao',
    title: 'Gerenciamento de Contas',
    description: 'Criação de contas, convites, edição e recuperação de acesso.',
  },
  {
    id: 'unidades_estaca',
    module: 'gestao',
    title: 'Unidades da Estaca',
    description: 'Cadastro e reorganizações de Alas e Ramos da estaca.',
  },
  {
    id: 'grupos_vinculados',
    module: 'gestao',
    title: 'Grupos Vinculados',
    description: 'Supervisão das congregações dependentes de unidades.',
  },
  {
    id: 'base_dados_backup',
    module: 'gestao',
    title: 'Base de Dados & Backup',
    description: 'Configurações de indicadores, parâmetros e segurança dos dados do sistema.',
  },
];

export interface SumoMemberAssignmentsDisplay {
  responsibleUnitName: string;
  assignmentTypeLabel: string;
  vaList: string[];
  rtList: string[];
  stewardships: string[];
}

export interface CallingPermissionMemberItem {
  account: UserAccount;
  isStakePresidencyOrSecretary: boolean;
  isHighCouncil: boolean;
  isUnitLeader: boolean;
  assignedUnitLabel?: string;
  sumoDetails?: SumoMemberAssignmentsDisplay;
  matchedMissionaryResponsibilities?: string[];
  permissions: UserAccountPermissions;
}

export interface CallingPermissionGroup {
  id: string;
  scope: 'estaca' | 'unidade';
  title: string;
  subtitle: string;
  icon: string;
  unitId?: string;
  unitName?: string;
  members: CallingPermissionMemberItem[];
}

export function isStakePresidencyOrSecretaryTitle(callingTitle: string): boolean {
  const norm = callingTitle
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (
    norm.includes('presidente da estaca') ||
    norm.includes('primeiro conselheiro') ||
    norm.includes('1o conselheiro') ||
    norm.includes('1º conselheiro') ||
    norm.includes('segundo conselheiro') ||
    norm.includes('2o conselheiro') ||
    norm.includes('2º conselheiro') ||
    norm === 'secretario' ||
    norm.includes('secretario da estaca') ||
    norm.includes('secretario executivo') ||
    norm.includes('secretario adjunto')
  ) {
    return !norm.includes('bispo') && !norm.includes('ramo') && !norm.includes('ala');
  }

  return false;
}

export function isHighCouncilTitle(callingTitle: string): boolean {
  const norm = callingTitle
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return norm === 'sumo conselheiro' || norm.includes('sumo conselho');
}

function buildModuleMap(
  cards: ModuleCardDefinition[],
  level: ModuleCardAccessLevel
): Record<string, ModuleCardAccessLevel> {
  const map: Record<string, ModuleCardAccessLevel> = {};
  for (const card of cards) {
    map[card.id] = level;
  }
  return map;
}

export function getUnitAccessScopeForAccount(
  account?: Pick<UserAccount, 'accessArea' | 'permissions'> | null
): UnitAccessScope {
  if (
    account?.accessArea === 'unidade' &&
    account.permissions?.unitAccessScope === 'missionary_coordination'
  ) {
    return 'missionary_coordination';
  }
  return 'full';
}

/**
 * Reúne as responsabilidades de um Sumo Conselheiro a partir da conta e do perfil do Sumo Conselho.
 */
export function collectHighCouncilResponsibilitiesForAccount(
  account: Pick<UserAccount, 'memberId' | 'stakeId' | 'highCouncilDetails'>,
  stakeId?: string
): string[] {
  const raw = new Set<string>();
  for (const r of account.highCouncilDetails?.responsibilities || []) {
    if (r?.trim()) raw.add(r.trim());
  }

  const effectiveStakeId = stakeId || account.stakeId || CONTAGEM_STAKE_ID;
  if (account.memberId) {
    try {
      const sumoProfiles = db.getStakeSumoProfiles(effectiveStakeId);
      const matched = sumoProfiles.find((p) => p.memberId === account.memberId);
      if (matched?.responsibilities) {
        for (const r of matched.responsibilities) {
          if (r.type === 'VA' || r.type === 'RT') {
            if (r.code?.trim()) raw.add(r.code.trim());
          } else if (r.label?.trim()) {
            raw.add(r.label.trim());
          }
        }
      }
    } catch {
      // Ignora caso storage não esteja populado em testes isolados
    }
  }

  return Array.from(raw);
}

/**
 * Retorna a configuração padrão de permissões de acordo com o chamado do usuário.
 */
export function buildDefaultPermissionsForAccount(
  account: UserAccount
): UserAccountPermissions {
  const isPresidency =
    account.accessArea === 'estaca' &&
    isStakePresidencyOrSecretaryTitle(account.callingTitle);
  const isSumo =
    account.accessArea === 'estaca' && isHighCouncilTitle(account.callingTitle);

  if (isPresidency) {
    return {
      accessMode: 'geral',
      modules: {
        conselho: buildModuleMap(CONSELHO_MODULE_CARDS, 'alterar'),
        gestao: buildModuleMap(GESTAO_MODULE_CARDS, 'alterar'),
      },
      unitFullAccess: true,
    };
  }

  if (isSumo) {
    const conselho = buildModuleMap(CONSELHO_MODULE_CARDS, 'visualizar');
    // Sumo Conselheiros precisam lançar e editar o controle mensal das alas sob sua responsabilidade
    conselho.coordenacao_missionaria = 'alterar';
    const hcResponsibilities = collectHighCouncilResponsibilitiesForAccount(
      account,
      account.stakeId
    );
    const missionaryScope: HighCouncilUnitsScope = hasMissionaryHighCouncilResponsibility(
      hcResponsibilities
    )
      ? 'all_units'
      : 'assigned_unit';
    return {
      accessMode: 'restrito',
      modules: {
        conselho,
        gestao: buildModuleMap(GESTAO_MODULE_CARDS, 'indisponivel'),
      },
      unitFullAccess: Boolean(account.highCouncilDetails?.responsibleUnitId),
      highCouncilUnitScope: 'assigned_unit',
      highCouncilMissionaryScope: missionaryScope,
    };
  }

  const unitScope = getUnitAccessScopeForAccount(account);
  const isMissionaryOnly = unitScope === 'missionary_coordination';

  // Contas da Unidade: acesso restrito exclusivamente à unidade designada (integral ou somente Coordenação Missionária)
  return {
    accessMode: 'restrito',
    modules: {
      conselho: buildModuleMap(CONSELHO_MODULE_CARDS, 'indisponivel'),
      gestao: buildModuleMap(GESTAO_MODULE_CARDS, 'indisponivel'),
    },
    unitFullAccess: !isMissionaryOnly,
    unitAccessScope: unitScope,
  };
}

/**
 * Mescla permissões salvas com o catálogo atual de cards para garantir que nenhum card fique ausente.
 * Contas de unidade permanecem sempre com acesso restrito exclusivamente à própria unidade.
 */
export function resolveAccountPermissions(
  account: UserAccount
): UserAccountPermissions {
  const defaults = buildDefaultPermissionsForAccount(account);
  if (account.accessArea === 'unidade') {
    return {
      ...defaults,
      updatedAt: account.permissions?.updatedAt,
    };
  }

  const saved = account.permissions;

  if (!saved) {
    return defaults;
  }

  const conselho: Record<string, ModuleCardAccessLevel> = {
    ...defaults.modules.conselho,
    ...(saved.modules?.conselho || {}),
  };

  const gestao: Record<string, ModuleCardAccessLevel> = {
    ...defaults.modules.gestao,
    ...(saved.modules?.gestao || {}),
  };

  const accessMode: AccountAccessMode = saved.accessMode === 'geral' ? 'geral' : 'restrito';
  const isSumo = isHighCouncilTitle(account.callingTitle);
  const highCouncilUnitScope: HighCouncilUnitsScope | undefined = isSumo
    ? accessMode === 'geral'
      ? 'all_units'
      : saved.highCouncilUnitScope === 'all_units'
        ? 'all_units'
        : 'assigned_unit'
    : undefined;
  const highCouncilMissionaryScope: HighCouncilUnitsScope | undefined = isSumo
    ? accessMode === 'geral' || highCouncilUnitScope === 'all_units'
      ? 'all_units'
      : saved.highCouncilMissionaryScope === 'assigned_unit' ||
          saved.highCouncilMissionaryScope === 'all_units'
        ? saved.highCouncilMissionaryScope
        : defaults.highCouncilMissionaryScope
    : undefined;

  return {
    accessMode,
    modules: {
      conselho,
      gestao,
    },
    unitFullAccess:
      typeof saved.unitFullAccess === 'boolean'
        ? saved.unitFullAccess
        : defaults.unitFullAccess,
    ...(highCouncilUnitScope ? { highCouncilUnitScope } : {}),
    ...(highCouncilMissionaryScope ? { highCouncilMissionaryScope } : {}),
    updatedAt: saved.updatedAt,
  };
}

/**
 * Extrai Ala/Quórum responsável, VA, RT e Mordomias de um membro do Sumo Conselho.
 */
export function extractSumoMemberAssignments(
  account: UserAccount,
  stakeId: string = CONTAGEM_STAKE_ID
): SumoMemberAssignmentsDisplay {
  const sumoProfiles = db.getStakeSumoProfiles(stakeId);
  const matchedProfile = sumoProfiles.find((p) => p.memberId === account.memberId);

  const rawResponsibilities = new Set<string>();
  for (const r of account.highCouncilDetails?.responsibilities || []) {
    if (r?.trim()) rawResponsibilities.add(r.trim());
  }
  if (matchedProfile?.responsibilities) {
    for (const r of matchedProfile.responsibilities) {
      if (r.type === 'VA' || r.type === 'RT') {
        if (r.code?.trim()) rawResponsibilities.add(r.code.trim());
      } else if (r.label?.trim()) {
        rawResponsibilities.add(r.label.trim());
      }
    }
  }

  const vaList: string[] = [];
  const rtList: string[] = [];
  const stewardships: string[] = [];

  for (const item of rawResponsibilities) {
    const upper = item.toUpperCase();
    if (/^VA\d+/.test(upper)) {
      vaList.push(upper);
    } else if (/^RT\d+/.test(upper)) {
      rtList.push(upper);
    } else {
      stewardships.push(item);
    }
  }

  vaList.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  rtList.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  stewardships.sort((a, b) => a.localeCompare(b, 'pt-BR'));

  let responsibleUnitName =
    account.highCouncilDetails?.responsibleUnitName?.trim() || '';
  if (!responsibleUnitName && matchedProfile?.unitId) {
    responsibleUnitName = db.getUnit(matchedProfile.unitId)?.name || '';
  }

  const assignmentTypeLabel =
    account.highCouncilDetails?.assignmentType === 'quorum_elderes'
      ? 'Quórum de Élderes'
      : 'Ala / Ramo';

  return {
    responsibleUnitName: responsibleUnitName || 'Não definida',
    assignmentTypeLabel,
    vaList,
    rtList,
    stewardships,
  };
}

function unitCallingSortWeight(title: string): number {
  const norm = title.toLowerCase();
  if (norm.includes('bispo') || norm.includes('presidente do ramo')) return 1;
  if (norm.includes('1') || norm.includes('primeiro')) return 2;
  if (norm.includes('2') || norm.includes('segundo')) return 3;
  if (norm.includes('secret')) return 4;
  return 10;
}

function stakePresidencySortWeight(title: string): number {
  const norm = title.toLowerCase();
  if (norm.includes('presidente da estaca')) return 1;
  if (norm.includes('1') || norm.includes('primeiro')) return 2;
  if (norm.includes('2') || norm.includes('segundo')) return 3;
  if (norm.includes('secret')) return 4;
  return 10;
}

/**
 * Agrupa as contas executivas por chamado em Estaca (Presidência da Estaca e Sumo Conselho)
 * e Unidades (Bispado / Presidência do Ramo e Secretários de cada unidade).
 */
export function listPermissionCallingGroups(
  stakeId: string = CONTAGEM_STAKE_ID
): {
  stakeGroups: CallingPermissionGroup[];
  unitGroups: CallingPermissionGroup[];
} {
  ensureDefaultLeaderAccounts();
  const accounts = db
    .getUserAccounts()
    .filter((a) => !a.isSystemAdmin && (!a.stakeId || a.stakeId === stakeId));
  const units = db
    .getUnitsByStake(stakeId)
    .filter((u) => u.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const unitMap = new Map(units.map((u) => [u.id, u]));

  const presidencyMembers: CallingPermissionMemberItem[] = [];
  const sumoMembers: CallingPermissionMemberItem[] = [];
  const unitMembersMap = new Map<string, CallingPermissionMemberItem[]>();

  for (const acc of accounts) {
    const resolvedPermissions = resolveAccountPermissions(acc);

    if (acc.accessArea === 'estaca') {
      if (isHighCouncilTitle(acc.callingTitle)) {
        const sumoDetails = extractSumoMemberAssignments(acc, stakeId);
        const responsibleUnitName =
          sumoDetails.responsibleUnitName !== 'Não definida'
            ? sumoDetails.responsibleUnitName
            : undefined;
        const matchedMissionaryResponsibilities = getMatchedMissionaryResponsibilities(
          collectHighCouncilResponsibilitiesForAccount(acc, stakeId)
        );

        sumoMembers.push({
          account: acc,
          isStakePresidencyOrSecretary: false,
          isHighCouncil: true,
          isUnitLeader: false,
          assignedUnitLabel: responsibleUnitName,
          sumoDetails,
          matchedMissionaryResponsibilities,
          permissions: resolvedPermissions,
        });
      } else if (isStakePresidencyOrSecretaryTitle(acc.callingTitle)) {
        presidencyMembers.push({
          account: acc,
          isStakePresidencyOrSecretary: true,
          isHighCouncil: false,
          isUnitLeader: false,
          permissions: resolvedPermissions,
        });
      }
    } else if (acc.accessArea === 'unidade') {
      const targetUnitId = acc.unitId || acc.memberUnitId;
      const targetUnit = targetUnitId ? unitMap.get(targetUnitId) : undefined;
      const unitLabel =
        targetUnit?.name || acc.memberUnitName || 'Unidade não identificada';

      if (!unitMembersMap.has(targetUnitId)) {
        unitMembersMap.set(targetUnitId, []);
      }

      unitMembersMap.get(targetUnitId)!.push({
        account: acc,
        isStakePresidencyOrSecretary: false,
        isHighCouncil: false,
        isUnitLeader: true,
        assignedUnitLabel: unitLabel,
        permissions: resolvedPermissions,
      });
    }
  }

  presidencyMembers.sort((a, b) => {
    const diff =
      stakePresidencySortWeight(a.account.callingTitle) -
      stakePresidencySortWeight(b.account.callingTitle);
    return diff !== 0
      ? diff
      : a.account.memberName.localeCompare(b.account.memberName, 'pt-BR');
  });

  sumoMembers.sort((a, b) =>
    a.account.memberName.localeCompare(b.account.memberName, 'pt-BR')
  );

  const stakeGroups: CallingPermissionGroup[] = [
    {
      id: 'calling_presidencia_estaca',
      scope: 'estaca',
      title: 'Presidência da Estaca',
      subtitle:
        'Presidente da Estaca, Conselheiros e Secretários — acesso completo no aplicativo',
      icon: 'shield',
      members: presidencyMembers,
    },
    {
      id: 'calling_sumo_conselho',
      scope: 'estaca',
      title: 'Sumo Conselho',
      subtitle:
        'Sumo Conselheiros com suas alas responsáveis, VA, RT e mordomias',
      icon: 'supervisor_account',
      members: sumoMembers,
    },
  ];

  // Agrupa por Unidade (mantendo Bispado / Presidência do Ramo + Secretários por Ala/Ramo)
  const unitGroups: CallingPermissionGroup[] = [];
  for (const unit of units) {
    const members = (unitMembersMap.get(unit.id) || []).sort((a, b) => {
      const diff =
        unitCallingSortWeight(a.account.callingTitle) -
        unitCallingSortWeight(b.account.callingTitle);
      return diff !== 0
        ? diff
        : a.account.memberName.localeCompare(b.account.memberName, 'pt-BR');
    });

    const isRamo = unit.name.toLowerCase().includes('ramo');
    unitGroups.push({
      id: `calling_unit_${unit.id}`,
      scope: 'unidade',
      unitId: unit.id,
      unitName: unit.name,
      title: unit.name,
      subtitle: isRamo
        ? 'Presidência do Ramo e Secretários · Acesso completo à base do ramo'
        : 'Bispado e Secretários · Acesso completo à base da ala',
      icon: 'apartment',
      members,
    });
  }

  return { stakeGroups, unitGroups };
}

/**
 * Persiste as permissões configuradas para uma conta de usuário.
 * Contas da área de unidade nunca podem receber Acesso Geral da Estaca.
 */
export function updateAccountPermissions(
  accountId: string,
  input: {
    accessMode: AccountAccessMode;
    modules?: Partial<AccountModuleCardPermissions>;
    unitFullAccess?: boolean;
    unitAccessScope?: UnitAccessScope;
    highCouncilUnitScope?: HighCouncilUnitsScope;
    highCouncilMissionaryScope?: HighCouncilUnitsScope;
  }
): UserAccount {
  const account = db.getUserAccount(accountId);
  if (!account) {
    throw new Error('Conta não encontrada para atualizar permissões.');
  }

  const current = resolveAccountPermissions(account);
  const nowIso = new Date().toISOString();
  const nextUnitScope: UnitAccessScope =
    input.unitAccessScope === 'missionary_coordination' || input.unitAccessScope === 'full'
      ? input.unitAccessScope
      : getUnitAccessScopeForAccount(account);
  const isSumo = account.accessArea === 'estaca' && isHighCouncilTitle(account.callingTitle);
  const nextHighCouncilUnitScope: HighCouncilUnitsScope | undefined =
    isSumo && input.accessMode === 'restrito'
      ? input.highCouncilUnitScope === 'all_units' ||
        input.highCouncilUnitScope === 'assigned_unit'
        ? input.highCouncilUnitScope
        : current.highCouncilUnitScope === 'all_units'
          ? 'all_units'
          : 'assigned_unit'
      : undefined;
  const nextHighCouncilMissionaryScope: HighCouncilUnitsScope | undefined =
    isSumo && input.accessMode === 'restrito'
      ? nextHighCouncilUnitScope === 'all_units'
        ? 'all_units'
        : input.highCouncilMissionaryScope === 'all_units' ||
            input.highCouncilMissionaryScope === 'assigned_unit'
          ? input.highCouncilMissionaryScope
          : current.highCouncilMissionaryScope
      : undefined;

  const nextPermissions: UserAccountPermissions =
    account.accessArea === 'unidade'
      ? {
          accessMode: 'restrito',
          modules: {
            conselho: buildModuleMap(CONSELHO_MODULE_CARDS, 'indisponivel'),
            gestao: buildModuleMap(GESTAO_MODULE_CARDS, 'indisponivel'),
          },
          unitFullAccess: nextUnitScope !== 'missionary_coordination',
          unitAccessScope: nextUnitScope,
          updatedAt: nowIso,
        }
      : {
          accessMode: input.accessMode,
          modules:
            input.accessMode === 'geral'
              ? {
                  conselho: buildModuleMap(CONSELHO_MODULE_CARDS, 'alterar'),
                  gestao: buildModuleMap(GESTAO_MODULE_CARDS, 'alterar'),
                }
              : {
                  conselho: {
                    ...current.modules.conselho,
                    ...(input.modules?.conselho || {}),
                  },
                  gestao: {
                    ...current.modules.gestao,
                    ...(input.modules?.gestao || {}),
                  },
                },
          unitFullAccess:
            nextHighCouncilUnitScope === 'all_units'
              ? true
              : typeof input.unitFullAccess === 'boolean'
                ? input.unitFullAccess
                : current.unitFullAccess,
          ...(nextHighCouncilUnitScope ? { highCouncilUnitScope: nextHighCouncilUnitScope } : {}),
          ...(nextHighCouncilMissionaryScope
            ? { highCouncilMissionaryScope: nextHighCouncilMissionaryScope }
            : {}),
          updatedAt: nowIso,
        };

  const updated: UserAccount = {
    ...account,
    permissions: nextPermissions,
    updatedAt: nowIso,
  };

  db.saveUserAccount(updated);
  return updated;
}

/**
 * Localiza a UserAccount correspondente ao usuário autenticado na sessão atual.
 */
export function resolveUserAccountForSession(
  user: User | null,
  stakeId: string = CONTAGEM_STAKE_ID
): UserAccount | null {
  if (!user) return null;

  const normUsername = (user.username || '').trim().toLowerCase();
  if (normUsername === 'estaca' || user.id === 'usr_estaca') {
    return null;
  }

  const findAccount = (): UserAccount | undefined => {
    if (normUsername) {
      const byUsername = db.getUserAccountByUsername(normUsername);
      if (byUsername && (!byUsername.stakeId || byUsername.stakeId === stakeId)) {
        return byUsername;
      }
    }
    const all = db.getUserAccounts();
    return all.find(
      (a) =>
        (!a.stakeId || a.stakeId === stakeId) &&
        (a.id === user.id || (Boolean(user.id) && a.memberId === user.id))
    );
  };

  let matched = findAccount();
  if (!matched && user.role === 'estaca' && db.getUserAccounts().length === 0) {
    try {
      ensureDefaultLeaderAccounts();
      matched = findAccount();
    } catch {
      // Ignora caso storage esteja em modo parcial em testes unitários
    }
  }

  return matched || null;
}

function buildPresidencyDefaultPermissions(): UserAccountPermissions {
  return {
    accessMode: 'geral',
    modules: {
      conselho: buildModuleMap(CONSELHO_MODULE_CARDS, 'alterar'),
      gestao: buildModuleMap(GESTAO_MODULE_CARDS, 'alterar'),
    },
    unitFullAccess: true,
  };
}

function buildHighCouncilDefaultPermissions(): UserAccountPermissions {
  const conselho = buildModuleMap(CONSELHO_MODULE_CARDS, 'visualizar');
  conselho.coordenacao_missionaria = 'alterar';
  return {
    accessMode: 'restrito',
    modules: {
      conselho,
      gestao: buildModuleMap(GESTAO_MODULE_CARDS, 'indisponivel'),
    },
    unitFullAccess: true,
  };
}

function buildUnitDefaultPermissions(): UserAccountPermissions {
  return {
    accessMode: 'restrito',
    modules: {
      conselho: buildModuleMap(CONSELHO_MODULE_CARDS, 'indisponivel'),
      gestao: buildModuleMap(GESTAO_MODULE_CARDS, 'indisponivel'),
    },
    unitFullAccess: true,
    unitAccessScope: 'full',
  };
}

/**
 * Resolve as permissões efetivas em tempo de execução para o usuário autenticado.
 * Prioriza a conta configurada em `/estaca/gestao/contas/permissoes` e aplica fallbacks
 * seguros para a conta demo da Presidência (`estaca`) e chamados em liderança.
 */
export function getEffectivePermissionsForUser(
  user: User | null,
  stakeId: string = CONTAGEM_STAKE_ID
): UserAccountPermissions {
  if (!user) {
    return buildUnitDefaultPermissions();
  }

  const effectiveStakeId = user.stakeId || stakeId;

  if (user.role === 'unidade') {
    const account = resolveUserAccountForSession(user, effectiveStakeId);
    if (account && account.accessArea === 'unidade') {
      return resolveAccountPermissions(account);
    }
    return buildUnitDefaultPermissions();
  }

  if (user.role !== 'estaca') {
    return buildUnitDefaultPermissions();
  }

  const account = resolveUserAccountForSession(user, effectiveStakeId);
  if (account) {
    return resolveAccountPermissions(account);
  }

  const username = (user.username || '').trim().toLowerCase();
  const userId = (user.id || '').trim().toLowerCase();

  if (username === 'estaca' || userId === 'usr_estaca') {
    return buildPresidencyDefaultPermissions();
  }

  // Fallback por chamados de liderança da estaca (útil quando testes não criam UserAccount)
  try {
    const summary = getStakeLeadershipSummary(effectiveStakeId);
    const isPresidencyLeader = summary.presidency.some((p) => {
      const pMemberId = (p.memberId || '').toLowerCase();
      const pMemberName = (p.memberName || '').toLowerCase();
      const matchesUser =
        (Boolean(userId) && pMemberId === userId) ||
        (Boolean(username) && pMemberName.includes(username));
      return matchesUser && isStakePresidencyOrSecretaryTitle(p.title || '');
    });

    if (isPresidencyLeader) {
      return buildPresidencyDefaultPermissions();
    }

    const isHighCouncilMember =
      username.includes('sumo') ||
      summary.highCouncil.some((hc) => {
        const hcMemberId = (hc.memberId || '').toLowerCase();
        const hcMemberName = (hc.memberName || '').toLowerCase();
        return (
          (Boolean(userId) && hcMemberId === userId) ||
          (Boolean(username) && hcMemberName.includes(username))
        );
      });

    if (isHighCouncilMember) {
      return buildHighCouncilDefaultPermissions();
    }
  } catch {
    // Se a estaca não existir em testes isolados, cai para o comportamento padrão da conta de estaca
  }

  return buildPresidencyDefaultPermissions();
}

/**
 * Indica se o usuário possui acesso completo a todas as unidades da Estaca
 * (Acesso Geral ou Sumo Conselheiro liberado para todas as alas/unidades).
 */
export function canAccessAllStakeUnits(
  user: User | null,
  stakeId: string = CONTAGEM_STAKE_ID
): boolean {
  if (!user || user.role !== 'estaca') return false;
  const effectiveStakeId = user.stakeId || stakeId;
  const perms = getEffectivePermissionsForUser(user, effectiveStakeId);
  return (
    perms.accessMode === 'geral' ||
    (perms.unitFullAccess !== false && perms.highCouncilUnitScope === 'all_units')
  );
}

/**
 * Indica se o usuário da Estaca pode acessar e lançar Coordenação Missionária em todas as alas/unidades.
 * - Presidência / Secretariado (acesso geral): true.
 * - Sumo Conselheiro com acesso a todas as unidades: true.
 * - Sumo Conselheiro com designação missionária (sem restrição explícita para unidade designada): true.
 */
export function canAccessAllUnitsMissionaryCoordination(
  user: User | null,
  stakeId: string = CONTAGEM_STAKE_ID
): boolean {
  if (!user || user.role !== 'estaca') return false;
  const effectiveStakeId = user.stakeId || stakeId;
  const perms = getEffectivePermissionsForUser(user, effectiveStakeId);
  if (perms.accessMode === 'geral') return true;
  if (perms.highCouncilUnitScope === 'all_units') return true;
  if (perms.highCouncilMissionaryScope === 'all_units') return true;
  if (perms.highCouncilMissionaryScope === 'assigned_unit') return false;

  const account = resolveUserAccountForSession(user, effectiveStakeId);
  if (account) {
    return hasMissionaryHighCouncilResponsibility(
      collectHighCouncilResponsibilitiesForAccount(account, effectiveStakeId)
    );
  }

  try {
    const sumoProfiles = db.getStakeSumoProfiles(effectiveStakeId);
    const matchedProfile = sumoProfiles.find((p) => p.memberId === user.id);
    if (matchedProfile?.responsibilities) {
      const labels = matchedProfile.responsibilities
        .map((r) => (r.type === 'VA' || r.type === 'RT' ? r.code : r.label))
        .filter((v): v is string => Boolean(v));
      return hasMissionaryHighCouncilResponsibility(labels);
    }
  } catch {
    // Ignora caso storage não esteja populado em testes isolados
  }

  return false;
}

/**
 * Retorna os IDs das unidades ativas sob responsabilidade do usuário na Estaca.
 * Para acesso Geral (Presidência / Secretariado), retorna todas as unidades ativas da Estaca.
 */
export function getUserResponsibleUnitIds(
  user: User | null,
  stakeId: string = CONTAGEM_STAKE_ID
): string[] {
  if (!user) return [];
  const effectiveStakeId = user.stakeId || stakeId;

  const activeUnits = db
    .getUnitsByStake(effectiveStakeId)
    .filter((u) => u.active !== false);
  const activeUnitIds = new Set(activeUnits.map((u) => u.id));

  if (user.role === 'unidade') {
    return user.unitId && activeUnitIds.has(user.unitId) ? [user.unitId] : [];
  }

  if (canAccessAllStakeUnits(user, effectiveStakeId)) {
    return activeUnits.map((u) => u.id);
  }

  const responsibleIds = new Set<string>();
  const account = resolveUserAccountForSession(user, effectiveStakeId);

  if (
    account?.highCouncilDetails?.responsibleUnitId &&
    activeUnitIds.has(account.highCouncilDetails.responsibleUnitId)
  ) {
    responsibleIds.add(account.highCouncilDetails.responsibleUnitId);
  }

  const candidateMemberIds = new Set<string>();
  if (account?.memberId) candidateMemberIds.add(account.memberId);
  if (user.id) candidateMemberIds.add(user.id);

  // Perfis do Sumo Conselho
  try {
    const sumoProfiles = db.getStakeSumoProfiles(effectiveStakeId);
    for (const profile of sumoProfiles) {
      if (candidateMemberIds.has(profile.memberId) && profile.unitId && activeUnitIds.has(profile.unitId)) {
        responsibleIds.add(profile.unitId);
      }
    }
  } catch {}

  // Designações ativas (mordomias / vinculações por unidade)
  try {
    const assignments = db
      .getStakeAssignments(effectiveStakeId)
      .filter((a) => a.status === 'active');
    const normUsername = (user.username || '').trim().toLowerCase();

    for (const a of assignments) {
      let matches = candidateMemberIds.has(a.memberId);
      if (!matches && !account && normUsername) {
        const member = db.getMember(a.memberId);
        if (member && member.fullName.toLowerCase().includes(normUsername)) {
          matches = true;
        }
      }
      if (matches) {
        for (const uId of a.relatedUnitIds || []) {
          if (activeUnitIds.has(uId)) {
            responsibleIds.add(uId);
          }
        }
      }
    }
  } catch {}

  return Array.from(responsibleIds);
}

/**
 * Indica se o usuário pode visualizar (ou editar) um card específico de Conselho ou Gestão.
 */
export function canAccessStakeModuleCard(
  user: User | null,
  module: 'conselho' | 'gestao',
  cardId: string,
  stakeId: string = CONTAGEM_STAKE_ID
): boolean {
  if (!user || user.role !== 'estaca') return false;
  const effectiveStakeId = user.stakeId || stakeId;
  const perms = getEffectivePermissionsForUser(user, effectiveStakeId);
  if (perms.accessMode === 'geral') return true;
  return perms.modules[module]?.[cardId] !== 'indisponivel';
}

/**
 * Indica se o usuário possui permissão de edição (`alterar`) em um card específico de Conselho ou Gestão.
 */
export function canEditStakeModuleCard(
  user: User | null,
  module: 'conselho' | 'gestao',
  cardId: string,
  stakeId: string = CONTAGEM_STAKE_ID
): boolean {
  if (!user || user.role !== 'estaca') return false;
  const effectiveStakeId = user.stakeId || stakeId;
  const perms = getEffectivePermissionsForUser(user, effectiveStakeId);
  if (perms.accessMode === 'geral') return true;
  return perms.modules[module]?.[cardId] === 'alterar';
}

/**
 * Indica se o usuário pode acessar o módulo Gestão (pelo menos 1 card disponível).
 */
export function canAccessGestaoModule(
  user: User | null,
  stakeId: string = CONTAGEM_STAKE_ID
): boolean {
  if (!user || user.role !== 'estaca') return false;
  const effectiveStakeId = user.stakeId || stakeId;
  const perms = getEffectivePermissionsForUser(user, effectiveStakeId);
  if (perms.accessMode === 'geral') return true;
  return GESTAO_MODULE_CARDS.some(
    (card) => perms.modules.gestao?.[card.id] !== 'indisponivel'
  );
}

/**
 * Indica se a sessão atual pertence a uma conta de unidade restrita
 * exclusivamente à Coordenação Missionária Guiada.
 */
export function isMissionaryCoordinationOnlyUser(
  user: User | null,
  stakeId: string = CONTAGEM_STAKE_ID
): boolean {
  if (!user || user.role !== 'unidade') return false;
  const perms = getEffectivePermissionsForUser(user, user.stakeId || stakeId);
  return perms.unitAccessScope === 'missionary_coordination';
}

/**
 * Retorna a rota inicial adequada para o usuário autenticado.
 */
export function getHomePathForUser(user: User | null): string {
  if (!user) return '/login';
  if (user.role === 'estaca') return '/estaca/inicio';
  if (isMissionaryCoordinationOnlyUser(user, user.stakeId)) {
    return '/unidade/membros/missao';
  }
  return '/unidade/dashboard';
}

/**
 * Verifica se o caminho é permitido para usuários restritos à Coordenação Missionária Guiada.
 */
export function isAllowedPathForMissionaryOnlyUser(pathname?: string | null): boolean {
  if (!pathname) return false;
  const normalized =
    pathname !== '/' && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (
    normalized === '/unidade/membros/missao' ||
    normalized.startsWith('/unidade/membros/missao/')
  ) {
    return true;
  }
  if (normalized === '/unidade/perfil') {
    return true;
  }
  if (/^\/unidade\/membros\/[^/]+\/historico$/.test(normalized)) {
    return true;
  }
  return false;
}
