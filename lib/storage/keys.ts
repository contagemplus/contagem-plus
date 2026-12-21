import { browserSessionStorageDriver, browserStorageDriver } from './persistence-driver';

export const DB_KEY = 'contagem_plus_data_v3';
export const AUTH_USER_KEY = 'auth_user';
export const STAKE_USER_KEY = 'contagem_stake_user';
export const LAST_LOGIN_UNIT_KEY = 'contagem_last_login_unit';

export const SACRAMENTAL_MINUTES_KEY = 'contagem_atas_sacramentais';
export const SACRAMENTAL_DEMO_SEED_PREFIX = 'contagem_atas_demo_seeded_v1_';
export const SACRAMENTAL_WELCOME_TEMPLATES_KEY = 'contagem_welcome_templates';

export const UNIT_NOTIFICATION_PREFS_PREFIX = 'contagem_unit_notification_prefs_v1:';
export const CONFIRMED_UNITS_SESSION_KEY = 'contagem_unidades_confirmed';
export const REORG_LOCK_KEY = 'contagem_plus_reorg_lock';

export function readStorageItem(key: string): string | null {
  return browserStorageDriver.getItem(key);
}

export function writeStorageItem(key: string, value: string): void {
  browserStorageDriver.setItem(key, value);
}

export function removeStorageItem(key: string): void {
  browserStorageDriver.removeItem(key);
}

export function readSessionFlag(key: string): boolean {
  try {
    return browserSessionStorageDriver.getItem(key) === 'true';
  } catch {
    return false;
  }
}

export function writeSessionFlag(key: string, value = true): void {
  try {
    if (value) {
      browserSessionStorageDriver.setItem(key, 'true');
    } else {
      browserSessionStorageDriver.removeItem(key);
    }
  } catch {
    // Ignora falha de acesso ao sessionStorage
  }
}
