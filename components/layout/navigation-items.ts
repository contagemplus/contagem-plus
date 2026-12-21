import type { Role, User } from '@/lib/types';
import {
  canAccessGestaoModule,
  getHomePathForUser,
  isMissionaryCoordinationOnlyUser,
} from '@/lib/services/account-permissions';

export const unitNavigation = [
  { href: '/unidade/dashboard', icon: 'home', label: 'Início' },
  { href: '/unidade/frequencia', icon: 'calendar_month', label: 'Frequência' },
  { href: '/unidade/membros', icon: 'group', label: 'Membros' },
  { href: '/unidade/dados', icon: 'bar_chart', label: 'Indicadores' },
] as const;

export const stakeNavigation = [
  { href: '/estaca/inicio', icon: 'home', label: 'Início' },
  { href: '/estaca/sumo', icon: 'groups', label: 'Conselho' },
  { href: '/estaca/gestao', icon: 'admin_panel_settings', label: 'Gestão' },
  { href: '/estaca/dados', icon: 'bar_chart', label: 'Indicadores' },
] as const;

export function navigationForRole(role: Role) {
  return role === 'estaca' ? stakeNavigation : unitNavigation;
}

/**
 * Retorna os itens de navegação aplicáveis ao usuário autenticado.
 * Oculta o item "Gestão" quando o usuário da Estaca não possui permissão neste módulo
 * (mantendo exatamente 3 itens: Início, Conselho e Indicadores).
 */
export function navigationForUser(
  user: User | null
): ReadonlyArray<{ href: string; icon: string; label: string }> {
  if (!user) return unitNavigation;
  if (user.role !== 'estaca') {
    if (isMissionaryCoordinationOnlyUser(user, user.stakeId)) {
      return [];
    }
    return unitNavigation;
  }
  if (!canAccessGestaoModule(user, user.stakeId)) {
    return stakeNavigation.filter((item) => item.href !== '/estaca/gestao');
  }
  return stakeNavigation;
}

export function homeForRole(role: Role): string {
  return role === 'estaca' ? '/estaca/inicio' : '/unidade/dashboard';
}

export function homeForUser(user: User | null): string {
  return getHomePathForUser(user);
}

export function canEnterArea(role: Role | undefined, area: 'estaca' | 'unidade'): boolean {
  return role === area;
}
