/**
 * Seam de persistência síncrona chave-valor para desacoplar os módulos do acesso
 * direto a `localStorage` e `sessionStorage` globais, facilitando a troca na Fase 02.
 */
export interface StorageDriver {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getGlobalLocalStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  if (typeof globalThis !== 'undefined' && (globalThis as Record<string, unknown>).localStorage) {
    return (globalThis as Record<string, unknown>).localStorage as Storage;
  }
  return null;
}

function getGlobalSessionStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    return window.sessionStorage;
  }
  if (typeof globalThis !== 'undefined' && (globalThis as Record<string, unknown>).sessionStorage) {
    return (globalThis as Record<string, unknown>).sessionStorage as Storage;
  }
  return null;
}

export const browserStorageDriver: StorageDriver = {
  getItem(key: string): string | null {
    return getGlobalLocalStorage()?.getItem(key) ?? null;
  },
  setItem(key: string, value: string): void {
    getGlobalLocalStorage()?.setItem(key, value);
  },
  removeItem(key: string): void {
    getGlobalLocalStorage()?.removeItem(key);
  },
};

export const browserSessionStorageDriver: StorageDriver = {
  getItem(key: string): string | null {
    return getGlobalSessionStorage()?.getItem(key) ?? null;
  },
  setItem(key: string, value: string): void {
    getGlobalSessionStorage()?.setItem(key, value);
  },
  removeItem(key: string): void {
    getGlobalSessionStorage()?.removeItem(key);
  },
};
