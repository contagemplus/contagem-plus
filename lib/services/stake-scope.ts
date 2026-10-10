import { db } from '../storage';
import type { Stake, Unit, User } from '../types';

export interface StakeScope {
  stake: Stake;
  units: Unit[];
}

type StakeScopeStore = Pick<typeof db, 'getUser' | 'getStake' | 'getStakes' | 'getUnitsByStake'>;

/** Escopo de demonstração: toda consulta de unidades parte do ID da Estaca. */
export function resolveStakeScope(user: User | null, store: StakeScopeStore = db): StakeScope | null {
  if (user?.role !== 'estaca') return null;
  const savedUser = store.getUser(user.username);
  if (!savedUser || savedUser.id !== user.id || savedUser.role !== 'estaca') return null;

  // Bases antigas não tinham stakeId no usuário. Sem ambiguidade, usar a única Estaca cadastrada.
  const availableStakes = !savedUser.stakeId ? store.getStakes() : [];
  const stakeId = savedUser.stakeId ?? (availableStakes.length === 1 ? availableStakes[0].id : undefined);
  if (!stakeId) return null;
  const stake = store.getStake(stakeId);
  if (!stake || stake.status !== 'active') return null;

  return { stake, units: store.getUnitsByStake(stake.id) };
}
