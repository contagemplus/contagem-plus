import { User } from '../types';

/**
 * Escopos de permissões administrativas conforme o modelo teórico:
 * Administrador da Estaca, Secretário da Estaca, Membro do SUMO Conselho e Líder Local.
 *
 * Como o sistema atual ainda opera com os papéis básicos 'estaca' e 'unidade',
 * as permissões abaixo abstraem a lógica para facilitar a futura migração para Supabase.
 */

export const Policies = {
  // --- Estaca (Administração e SUMO) ---
  
  /**
   * Quem pode administrar (criar, editar e excluir) usuários e unidades da estaca.
   * Model: Administrador da Estaca
   */
  canManageStake: (user?: User | null) => {
    return user?.role === 'estaca';
  },

  /**
   * Quem pode realizar Reorganizações atômicas de unidades.
   * Model: Administrador da Estaca
   */
  canExecuteUnitReorganization: (user?: User | null) => {
    return user?.role === 'estaca';
  },

  /**
   * Quem pode administrar (criar e editar) informações oficiais (Guia de Atuação).
   * Model: Administrador da Estaca
   */
  canManageGuide: (user?: User | null) => {
    return user?.role === 'estaca';
  },

  /**
   * Quem pode editar o SUMO (adicionar membros, delegar acesso).
   * Model: Administrador da Estaca, Presidência da Estaca
   */
  canManageSumo: (user?: User | null) => {
    return user?.role === 'estaca';
  },

  /**
   * Quem pode visualizar relatórios gerenciais da estaca e o painel de conselho.
   * Model: Administrador, Secretário, Membro do SUMO Conselho
   */
  canViewStakeReports: (user?: User | null) => {
    return user?.role === 'estaca';
  },

  /**
   * Quem pode gerenciar (criar/editar) reuniões de conselho e conferências.
   * Model: Administrador da Estaca, Secretários delegados
   */
  canManageConferences: (user?: User | null) => {
    return user?.role === 'estaca';
  },

  // --- Unidade (Líder Local) ---

  /**
   * Quem pode visualizar as informações operacionais da própria unidade.
   * Model: Líder Local
   */
  canViewUnit: (user?: User | null, targetUnitId?: string) => {
    if (!user) return false;
    if (user.role === 'estaca') return true; // Acesso global administrativo
    return user.role === 'unidade' && user.unitId === targetUnitId;
  },

  /**
   * Quem pode editar informações, lançar frequências e configurar o perfil da própria unidade.
   * Model: Líder Local, Administrador da Estaca (em modo delegação)
   */
  canManageUnit: (user?: User | null, targetUnitId?: string) => {
    if (!user) return false;
    if (user.role === 'estaca') return true; // Suporte da estaca pode atuar
    return user.role === 'unidade' && user.unitId === targetUnitId;
  },
};
