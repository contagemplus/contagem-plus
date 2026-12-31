'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { canEnterArea, homeForRole } from '@/components/layout/navigation-items';
import { UnitNotificationsRunner } from '@/components/unit/UnitNotificationsRunner';
import { RouteLoadingView } from '@/components/design-system/skeletons';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  canAccessAllStakeUnits,
  getUserResponsibleUnitIds,
  isAllowedPathForMissionaryOnlyUser,
  isMissionaryCoordinationOnlyUser,
} from '@/lib/services/account-permissions';
import { validateRetroactivePermission } from '@/lib/services/retroactive-attendance';
import { setMemoryStakeUser } from '@/lib/services/access-switching';
import { AUTH_USER_KEY, STAKE_USER_KEY, writeStorageItem } from '@/lib/storage/keys';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import type { User } from '@/lib/types';

export default function UnitLayout({ children }: { children: React.ReactNode }) {
  const { user, login, setSessionUser, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  useDbSubscribe();
  const role = user?.role;

  const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user?.stakeId);

  // Permitir atalho direto ao histórico individual de membro a partir da estaca sem precisar trocar de usuário
  const isMemberHistoryShortcut =
    pathname?.includes('/membros/') && pathname?.includes('/historico');

  const canAccess =
    canEnterArea(role, 'unidade') || (role === 'estaca' && isMemberHistoryShortcut);
  const isAllowedForMissionaryOnly =
    !isMissionaryOnly || isAllowedPathForMissionaryOnlyUser(pathname);

  useEffect(() => {
    // Se o link vier com autorização retroativa da estaca para uma unidade específica,
    // preserva a rota retroativa ao alternar para a unidade alvo.
    const isRetroactive = searchParams?.get('retroativo') === 'true';
    const queryUnitId = searchParams?.get('unitId');
    const token = searchParams?.get('token');

    if (!isLoading && isRetroactive && queryUnitId && !isMissionaryOnly && user?.unitId !== queryUnitId) {
      if (isSupabaseBackendEnabled() && user?.role === 'estaca') {
        const canAccessUnit =
          canAccessAllStakeUnits(user, user.stakeId) ||
          getUserResponsibleUnitIds(user, user.stakeId).includes(queryUnitId);
        if (canAccessUnit) {
          const visitingUser: User = {
            id: user.id,
            username: user.username,
            role: 'unidade',
            stakeId: user.stakeId,
            unitId: queryUnitId,
          };
          try {
            writeStorageItem(STAKE_USER_KEY, JSON.stringify(user));
            writeStorageItem(AUTH_USER_KEY, JSON.stringify(visitingUser));
            setMemoryStakeUser(user);
          } catch {
            // Ignora erro de localStorage
          }
          setSessionUser?.(visitingUser);
          return;
        }
      } else {
        const validation = validateRetroactivePermission(token, { unitId: queryUnitId });
        if (validation.valid) {
          if (user?.role === 'estaca' && typeof window !== 'undefined') {
            try {
              writeStorageItem(STAKE_USER_KEY, JSON.stringify(user));
              setMemoryStakeUser(user);
            } catch {
              // Ignora erro de localStorage
            }
          }
          const logged = login(queryUnitId);
          if (logged) return;
        }
      }
    }

    if (!isLoading && role && !canAccess) {
      router.replace(homeForRole(role));
      return;
    }

    if (!isLoading && isMissionaryOnly && !isAllowedForMissionaryOnly) {
      router.replace('/unidade/membros/missao');
    }
  }, [
    isLoading,
    role,
    router,
    searchParams,
    user,
    user?.unitId,
    login,
    setSessionUser,
    canAccess,
    isMissionaryOnly,
    isAllowedForMissionaryOnly,
  ]);

  if (isLoading) return <RouteLoadingView title="Carregando painel da unidade..." />;
  if (!user || !canAccess || !isAllowedForMissionaryOnly) return null;
  return (
    <>
      {!isMissionaryOnly && <UnitNotificationsRunner />}
      {children}
    </>
  );
}
