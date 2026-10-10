import type { Role } from '@/lib/types';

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

export function homeForRole(role: Role): string {
  return role === 'estaca' ? '/estaca/inicio' : '/unidade/dashboard';
}

export function canEnterArea(role: Role | undefined, area: 'estaca' | 'unidade'): boolean {
  return role === area;
}
