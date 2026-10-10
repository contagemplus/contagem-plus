/**
 * Gerador centralizado de UUID compatível com todos os ambientes:
 * - Chrome Android (acesso por IP local HTTP onde crypto.randomUUID não existe)
 * - PWA, WebView e navegadores legados
 * - Ambientes HTTPS e Node.js
 */
export function generateId(): string {
  // 1. Se crypto.randomUUID existir no ambiente (HTTPS ou Node.js moderno):
  try {
    if (
      typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      typeof globalThis.crypto.randomUUID === 'function'
    ) {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Prossegue para o fallback
  }

  // 2. Se crypto.getRandomValues existir (comum em navegadores mesmo em HTTP):
  try {
    if (
      typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      typeof globalThis.crypto.getRandomValues === 'function'
    ) {
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40; // Versão 4
      bytes[8] = (bytes[8] & 0x3f) | 0x80; // Variante RFC4122
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  } catch {
    // Prossegue para o fallback
  }

  // 3. Fallback universal RFC 4122 compatível baseado em timestamp e Math.random
  let d = Date.now();
  let d2 = (typeof performance !== 'undefined' && performance.now && performance.now() * 1000) || 0;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    let r = Math.random() * 16;
    if (d > 0) {
      r = (d + r) % 16 | 0;
      d = Math.floor(d / 16);
    } else if (d2 > 0) {
      r = (d2 + r) % 16 | 0;
      d2 = Math.floor(d2 / 16);
    } else {
      r = r | 0;
    }
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
