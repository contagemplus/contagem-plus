/**
 * Utilitário de cópia para a área de transferência resiliente.
 * 
 * Funciona de forma transparente em:
 * - Chrome Android (mesmo em HTTP por IP local 192.168.x.x onde navigator.clipboard é restrito);
 * - PWA e WebViews;
 * - Ambientes HTTPS e navegadores modernos.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  // 1. Tenta a API padrão moderna navigator.clipboard apenas em contexto seguro (HTTPS / localhost / PWA)
  // Em HTTP por IP local (isSecureContext === false), pula direto para manter o gesto síncrono no celular
  const canUseClipboardApi =
    typeof window === 'undefined' || window.isSecureContext !== false;

  try {
    if (
      canUseClipboardApi &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Falha permitida: em contextos restritos cai no fallback abaixo
  }

  // 2. Fallback compatível universal usando elemento textarea temporário
  try {
    if (typeof document !== 'undefined') {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.setAttribute('readonly', '');
      // Garante que o elemento não seja visível e não altere o scroll
      textArea.style.position = 'fixed';
      textArea.style.top = '0';
      textArea.style.left = '-999999px';
      textArea.style.width = '2em';
      textArea.style.height = '2em';
      textArea.style.padding = '0';
      textArea.style.border = 'none';
      textArea.style.outline = 'none';
      textArea.style.boxShadow = 'none';
      textArea.style.background = 'transparent';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      textArea.setSelectionRange(0, text.length);
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      return successful;
    }
  } catch {
    // Falha em fallback
  }

  return false;
}
