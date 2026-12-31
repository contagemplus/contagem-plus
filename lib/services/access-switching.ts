import { db } from '../storage';
import {
  AUTH_USER_KEY,
  LAST_LOGIN_UNIT_KEY,
  STAKE_USER_KEY,
  readStorageItem,
  removeStorageItem,
  writeStorageItem,
} from '../storage/keys';
import { browserSessionStorageDriver } from '../storage/persistence-driver';
import { isSupabaseBackendEnabled } from '../supabase/config';
import { User, Unit } from '../types';
import { canAccessAllStakeUnits } from './account-permissions';
import { CONTAGEM_STAKE_ID } from './stakes';

function readAuthOrSessionItem(key: string): string | null {
  try {
    const localVal = readStorageItem(key);
    if (localVal) return localVal;
  } catch {
    // Fallback para sessionStorage
  }
  try {
    return browserSessionStorageDriver.getItem(key);
  } catch {
    return null;
  }
}

function removeAuthOrSessionItem(key: string): void {
  try {
    removeStorageItem(key);
  } catch {
    // Ignora falha ao limpar localStorage
  }
  try {
    browserSessionStorageDriver.removeItem(key);
  } catch {
    // Ignora falha ao limpar sessionStorage
  }
}

export interface SupabaseSessionUserInput {
  userId: string;
  username: string;
  role: 'estaca' | 'unidade';
  stakeId: string;
  unitId?: string | null;
  accessMode?: 'geral' | 'restrito';
  delegatedUnitIds?: string[];
  highCouncilUnitScope?: 'assigned_unit' | 'all_units';
  permissionsOverride?: {
    highCouncilUnitScope?: 'assigned_unit' | 'all_units';
  } | null;
}

export function resolveEffectiveSupabaseUser(
  serverSession: SupabaseSessionUserInput,
  options?: {
    storedStakeRaw?: string | null;
    storedAuthRaw?: string | null;
    availableUnits?: Unit[];
  }
): { effectiveUser: User; visitingStakeUser: User | null } {
  const verifiedUser: User = {
    id: serverSession.userId,
    username: serverSession.username,
    role: serverSession.role,
    stakeId: serverSession.stakeId,
    unitId: serverSession.unitId || undefined,
  };

  if (serverSession.role !== 'estaca') {
    return { effectiveUser: verifiedUser, visitingStakeUser: null };
  }

  const storedStakeRaw = options?.storedStakeRaw;
  const storedAuthRaw = options?.storedAuthRaw;
  if (!storedStakeRaw || !storedAuthRaw) {
    return { effectiveUser: verifiedUser, visitingStakeUser: null };
  }

  let storedStake: Partial<User> | null = null;
  let storedAuth: Partial<User> | null = null;
  try {
    storedStake = JSON.parse(storedStakeRaw) as Partial<User>;
    storedAuth = JSON.parse(storedAuthRaw) as Partial<User>;
  } catch {
    return { effectiveUser: verifiedUser, visitingStakeUser: null };
  }

  if (
    !storedStake ||
    storedStake.id !== serverSession.userId ||
    storedStake.role !== 'estaca' ||
    storedStake.stakeId !== serverSession.stakeId
  ) {
    return { effectiveUser: verifiedUser, visitingStakeUser: null };
  }

  if (!storedAuth || storedAuth.role !== 'unidade' || typeof storedAuth.unitId !== 'string') {
    return { effectiveUser: verifiedUser, visitingStakeUser: null };
  }

  const targetUnitId = storedAuth.unitId;
  const availableUnits = options?.availableUnits ?? [];
  const visitedUnit = availableUnits.find(
    (u) =>
      u.id === targetUnitId &&
      u.stakeId === serverSession.stakeId &&
      u.active !== false
  );
  if (!visitedUnit) {
    return { effectiveUser: verifiedUser, visitingStakeUser: null };
  }

  const hasAllUnitsScope =
    serverSession.accessMode === 'geral' ||
    serverSession.highCouncilUnitScope === 'all_units' ||
    serverSession.permissionsOverride?.highCouncilUnitScope === 'all_units';
  if (
    !hasAllUnitsScope &&
    !(serverSession.delegatedUnitIds || []).includes(targetUnitId)
  ) {
    return { effectiveUser: verifiedUser, visitingStakeUser: null };
  }

  return {
    effectiveUser: {
      id: serverSession.userId,
      username: serverSession.username,
      role: 'unidade',
      stakeId: serverSession.stakeId,
      unitId: targetUnitId,
    },
    visitingStakeUser: verifiedUser,
  };
}

export interface UserAccessSwitchInfo {
  canSwitch: boolean;
  isPresidency: boolean;
  isHighCouncil: boolean;
  isVisitingUnit: boolean;
  responsibleUnits: Unit[];
  singleUnitName?: string;
  singleUnitId?: string;
  buttonLabel: string;
  targetHref: string;
  isDirectSwitch: boolean;
  directActionType?: 'to_unit' | 'to_stake';
}

/**
 * Verifica se um chamado pertence à Presidência da Estaca
 * (Presidente da Estaca, Conselheiros e Secretários).
 */
export function isPresidencyCalling(title?: string): boolean {
  if (!title) return false;
  const norm = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return (
    norm.includes('presidente da estaca') ||
    (norm.includes('conselheiro') && !norm.includes('sumo')) ||
    norm.includes('secretario')
  );
}

/**
 * Verifica se um chamado pertence ao Sumo Conselho.
 */
export function isHighCouncilCalling(title?: string): boolean {
  if (!title) return false;
  const norm = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return norm.includes('sumo');
}

let memoryStakeUser: User | null = null;

export function setMemoryStakeUser(user: User | null): void {
  memoryStakeUser = user;
}

export function getStoredStakeUser(): User | null {
  if (memoryStakeUser) return memoryStakeUser;
  try {
    const item = readAuthOrSessionItem(STAKE_USER_KEY);
    if (item) return JSON.parse(item);
  } catch {
    // Ignora erro de parse
  }
  return null;
}

/**
 * Identifica o perfil de acesso e permissões de troca de unidade do usuário logado.
 */
export function getUserAccessSwitchInfo(user: User | null): UserAccessSwitchInfo {
  if (!user) {
    return {
      canSwitch: false,
      isPresidency: false,
      isHighCouncil: false,
      isVisitingUnit: false,
      responsibleUnits: [],
      buttonLabel: 'Trocar para outra unidade',
      targetHref: '/login?selecao=1',
      isDirectSwitch: false,
    };
  }

  // Verifica se o usuário atual em 'unidade' veio da Estaca (está visitando uma unidade)
  let isVisitingUnit = false;
  const originalStakeUser = getStoredStakeUser();
  if (originalStakeUser && user.role === 'unidade') {
    isVisitingUnit = true;
  }

  // Avalia o usuário efetivo para permissões (se estiver visitando unidade, usa a conta de estaca original)
  const evalUser = (isVisitingUnit && originalStakeUser) ? originalStakeUser : user;

  // Usuários diretos da unidade (inclusive contas restritas à Coordenação Missionária) não trocam de área
  if (evalUser.role !== 'estaca') {
    return {
      canSwitch: false,
      isPresidency: false,
      isHighCouncil: false,
      isVisitingUnit: false,
      responsibleUnits: [],
      buttonLabel: 'Trocar para outra unidade',
      targetHref: '/login?selecao=1',
      isDirectSwitch: false,
    };
  }

  // Busca conta vinculada no gerenciamento de contas
  const account = db.getUserAccountByUsername(evalUser.username);

  // Determina se é Presidência da Estaca (Presidente, Conselheiros e Secretários) ou possui Acesso Geral explícito
  const isDefaultStakeAdmin = evalUser.username.toLowerCase() === 'estaca' || evalUser.id === 'usr_estaca';
  const hasPresidencyCalling =
    account?.accessArea === 'estaca' ? isPresidencyCalling(account.callingTitle) : false;
  const hasExplicitGeneralAccess = account?.permissions?.accessMode === 'geral';
  const isPresidency =
    isDefaultStakeAdmin ||
    hasPresidencyCalling ||
    hasExplicitGeneralAccess ||
    (evalUser.role === 'estaca' && !isHighCouncilCalling(account?.callingTitle));

  // Determina se é Sumo Conselho
  const isHighCouncil = !isPresidency && (
    isHighCouncilCalling(account?.callingTitle) ||
    Boolean(account?.highCouncilDetails)
  );

  // Todas as unidades ativas da Estaca
  const allUnits = db
    .getUnits()
    .filter(u => u.active !== false && (!evalUser.stakeId || u.stakeId === evalUser.stakeId));
  const stakeLabel =
    (evalUser.stakeId ? db.getStake(evalUser.stakeId)?.name : undefined) || 'Estaca Contagem';

  if (isPresidency) {
    // Presidência da Estaca: cuida de todas as unidades
    // Se estiver na unidade, pode retornar para Estaca ou escolher outra unidade
    if (user.role === 'unidade') {
      return {
        canSwitch: true,
        isPresidency: true,
        isHighCouncil: false,
        isVisitingUnit: true,
        responsibleUnits: allUnits,
        buttonLabel: stakeLabel,
        targetHref: '/estaca/inicio',
        isDirectSwitch: true,
        directActionType: 'to_stake',
      };
    }

    return {
      canSwitch: true,
      isPresidency: true,
      isHighCouncil: false,
      isVisitingUnit: false,
      responsibleUnits: allUnits,
      buttonLabel: 'Trocar para outra unidade',
      targetHref: '/login?selecao=1',
      isDirectSwitch: false,
    };
  }

  if (isHighCouncil) {
    const hasAllUnitsScope = canAccessAllStakeUnits(evalUser, evalUser.stakeId);
    const unitMap = new Map<string, Unit>();

    if (hasAllUnitsScope) {
      for (const u of allUnits) {
        unitMap.set(u.id, u);
      }
    } else {
      // 1. Unidade designada diretamente nos detalhes do Sumo Conselho
      if (account?.highCouncilDetails?.responsibleUnitId) {
        const unit = db.getUnit(account.highCouncilDetails.responsibleUnitId);
        if (unit && unit.active !== false) {
          unitMap.set(unit.id, unit);
        }
      }

      // 2. Unidades das designações ativas do membro (mordomias)
      if (account?.memberId) {
        const assignments = db.getStakeAssignments().filter(
          a => a.status === 'active' && a.memberId === account.memberId
        );
        for (const a of assignments) {
          for (const uId of a.relatedUnitIds || []) {
            const u = db.getUnit(uId);
            if (u && u.active !== false) {
              unitMap.set(u.id, u);
            }
          }
        }

        // 3. Perfis do Sumo Conselho
        const sumoProfiles = db.getStakeSumoProfiles();
        const profile = sumoProfiles.find(p => p.memberId === account.memberId);
        if (profile?.unitId) {
          const u = db.getUnit(profile.unitId);
          if (u && u.active !== false) unitMap.set(u.id, u);
        }
      }
    }

    const responsibleUnits = Array.from(unitMap.values());

    // Se for apenas uma unidade sob sua responsabilidade:
    if (responsibleUnits.length === 1) {
      const singleUnit = responsibleUnits[0];

      // Se estiver atualmente na Estaca -> botão mostra o nome da unidade ("Ala X" ou "Ramo X") e troca diretamente
      if (user.role === 'estaca') {
        return {
          canSwitch: true,
          isPresidency: false,
          isHighCouncil: true,
          isVisitingUnit,
          responsibleUnits,
          singleUnitName: singleUnit.name,
          singleUnitId: singleUnit.id,
          buttonLabel: singleUnit.name, // "Ala X" ou "Ramo X"
          targetHref: `/unidade/dashboard`,
          isDirectSwitch: true,
          directActionType: 'to_unit',
        };
      }

      // Se estiver na Unidade -> botão mostra nome da Estaca e troca diretamente para a Estaca
      return {
        canSwitch: true,
        isPresidency: false,
        isHighCouncil: true,
        isVisitingUnit: true,
        responsibleUnits,
        singleUnitName: singleUnit.name,
        singleUnitId: singleUnit.id,
        buttonLabel: stakeLabel,
        targetHref: `/estaca/inicio`,
        isDirectSwitch: true,
        directActionType: 'to_stake',
      };
    }

    // Mais de uma unidade (ou nenhuma unidade designada): não faz fallback para allUnits
    return {
      canSwitch: true,
      isPresidency: false,
      isHighCouncil: true,
      isVisitingUnit,
      responsibleUnits,
      buttonLabel: user.role === 'unidade' ? stakeLabel : 'Trocar para outra unidade',
      targetHref: '/login?selecao=1',
      isDirectSwitch: user.role === 'unidade',
      directActionType: user.role === 'unidade' ? 'to_stake' : undefined,
    };
  }

  // Se for um usuário visitando unidade com credencial de estaca salva
  if (isVisitingUnit) {
    return {
      canSwitch: true,
      isPresidency: false,
      isHighCouncil: false,
      isVisitingUnit: true,
      responsibleUnits: allUnits,
      buttonLabel: stakeLabel,
      targetHref: '/estaca/inicio',
      isDirectSwitch: true,
      directActionType: 'to_stake',
    };
  }

  return {
    canSwitch: false,
    isPresidency: false,
    isHighCouncil: false,
    isVisitingUnit: false,
    responsibleUnits: [],
    buttonLabel: 'Trocar para outra unidade',
    targetHref: '/login?selecao=1',
    isDirectSwitch: false,
  };
}

export interface AccessSwitchOptions {
  onSessionUser?: (user: User) => void;
  navigate?: (path: string) => void;
}

/**
 * Alterna a sessão ativa para uma unidade específica.
 * DEC-06 (A): suporta troca reativa sem reload completo quando callbacks são fornecidos.
 */
export function switchActiveUnit(unitId: string, options?: AccessSwitchOptions): void {
  if (typeof window === 'undefined') return;

  try {
    const unit = db.getUnit(unitId);
    if (!unit) return;

    const currentRaw = readAuthOrSessionItem(AUTH_USER_KEY);
    let currentUser: User | null = null;
    if (currentRaw) {
      currentUser = JSON.parse(currentRaw) as User;
      // Se era estaca, salva para permitir retorno posterior
      if (currentUser.role === 'estaca') {
        writeStorageItem(STAKE_USER_KEY, JSON.stringify(currentUser));
      }
    }

    const supabaseMode = isSupabaseBackendEnabled();
    const resolvedStakeId = unit.stakeId || currentUser?.stakeId || CONTAGEM_STAKE_ID;
    const newUnitUser: User =
      supabaseMode && currentUser
        ? {
            id: currentUser.id,
            username: currentUser.username,
            role: 'unidade',
            unitId: unit.id,
            stakeId: resolvedStakeId,
          }
        : {
            id: `usr_${unit.id}`,
            username: unit.id,
            role: 'unidade',
            unitId: unit.id,
            stakeId: resolvedStakeId,
          };

    writeStorageItem(AUTH_USER_KEY, JSON.stringify(newUnitUser));
    if (!supabaseMode) {
      writeStorageItem(LAST_LOGIN_UNIT_KEY, unit.id);
    }
    if (options?.onSessionUser && options?.navigate) {
      options.onSessionUser(newUnitUser);
      options.navigate('/unidade/dashboard');
      return;
    }
    // Reload intencional fora do React para reiniciar todo o estado de contexto entre Estaca e Unidade
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/unidade/dashboard';
  } catch (e) {
    console.error('Erro ao alternar para unidade:', e);
  }
}

/**
 * Retorna a sessão ativa para a Estaca.
 * DEC-06 (A): suporta troca reativa sem reload completo quando callbacks são fornecidos.
 */
export function switchActiveToStake(options?: AccessSwitchOptions): void {
  if (typeof window === 'undefined') return;

  try {
    const storedStake = readAuthOrSessionItem(STAKE_USER_KEY);
    let targetStakeUser: User;
    if (storedStake) {
      targetStakeUser = JSON.parse(storedStake);
    } else {
      targetStakeUser = db.getUser('estaca') || {
        id: 'usr_estaca',
        username: 'estaca',
        role: 'estaca',
        stakeId: CONTAGEM_STAKE_ID,
      };
    }

    removeAuthOrSessionItem(STAKE_USER_KEY);
    setMemoryStakeUser(null);
    writeStorageItem(AUTH_USER_KEY, JSON.stringify(targetStakeUser));
    if (options?.onSessionUser && options?.navigate) {
      options.onSessionUser(targetStakeUser);
      options.navigate('/estaca/inicio');
      return;
    }
    // Reload intencional fora do React para reiniciar todo o estado de contexto ao retornar para a Estaca
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/estaca/inicio';
  } catch (e) {
    console.error('Erro ao retornar para a estaca:', e);
  }
}
