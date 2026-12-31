import type { User } from '@/lib/types';
import {
  isAllowedPathForMissionaryOnlyUser,
  isMissionaryCoordinationOnlyUser,
} from '@/lib/services/account-permissions';

/**
 * Valida e resolve um caminho interno seguro de redirecionamento pós-login (`?next=...`),
 * preservando deep links (como Frequência Retroativa) e bloqueando open redirects.
 */
export function resolveSafePostLoginPath(
  rawNext: string | null | undefined,
  loggedUser: User | null
): string | null {
  if (!rawNext || !loggedUser) return null;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/')) return null;
  if (trimmed.startsWith('//')) return null;
  if (trimmed.includes('\\')) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'http://contagem.local');
  } catch {
    return null;
  }
  if (parsed.origin !== 'http://contagem.local') return null;

  const pathname = parsed.pathname;
  const isUnitPath = pathname === '/unidade' || pathname.startsWith('/unidade/');
  const isStakePath = pathname === '/estaca' || pathname.startsWith('/estaca/');

  if (loggedUser.role === 'unidade') {
    if (!isUnitPath) return null;
    if (isMissionaryCoordinationOnlyUser(loggedUser, loggedUser.stakeId)) {
      if (!isAllowedPathForMissionaryOnlyUser(pathname)) return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  }

  if (loggedUser.role === 'estaca') {
    if (!isStakePath && !isUnitPath) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  }

  return null;
}

/**
 * Extrai o `unitId` de um caminho `/unidade/...` quando presente na query string.
 */
export function extractUnitIdFromPath(path: string | null | undefined): string | null {
  if (!path) return null;
  try {
    const parsed = new URL(path, 'http://contagem.local');
    const unitId = parsed.searchParams.get('unitId')?.trim();
    return unitId || null;
  } catch {
    return null;
  }
}
