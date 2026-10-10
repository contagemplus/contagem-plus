import { Stake, Unit } from '../types';

export const CONTAGEM_STAKE_ID = 'stake_contagem';

export function createContagemStake(now: string): Stake {
  return {
    id: CONTAGEM_STAKE_ID,
    name: 'Estaca Contagem',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Converte uma base anterior à coleção de estacas uma única vez. Uma unidade
 * criada posteriormente sem stakeId permanece válida e não é vinculada pelo
 * simples fato de a base ser lida novamente.
 */
export function migrateLegacyUnitsToContagem(
  data: { stakes?: Stake[]; units: Unit[] },
  now = new Date().toISOString()
): boolean {
  if (Array.isArray(data.stakes) && data.stakes.length > 0) return false;

  data.stakes = [createContagemStake(now)];
  data.units.forEach(unit => {
    if (!unit.stakeId) unit.stakeId = CONTAGEM_STAKE_ID;
  });
  return true;
}
