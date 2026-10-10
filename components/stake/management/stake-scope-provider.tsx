'use client';

import React, { createContext, useContext } from 'react';
import type { StakeScope } from '@/lib/services/stake-scope';

const StakeScopeContext = createContext<StakeScope | null>(null);

export function StakeScopeProvider({ scope, children }: { scope: StakeScope; children?: React.ReactNode }) {
  return <StakeScopeContext.Provider value={scope}>{children}</StakeScopeContext.Provider>;
}

export function useStakeScope(): StakeScope {
  const scope = useContext(StakeScopeContext);
  if (!scope) throw new Error('Esta página exige o layout da Estaca.');
  return scope;
}
