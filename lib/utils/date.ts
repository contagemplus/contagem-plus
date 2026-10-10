/**
 * Utilitários para formatação e validação de datas no Contagem+
 */

/**
 * Formata digitação de data para o padrão DD/MM/AAAA.
 * Aceita digitação puramente numérica (ex: 25121999 -> 25/12/1999),
 * digitação manual com barras, edição e apagamento sem travar na barra.
 */
export function formatarMascaraData(valor?: string | null): string {
  if (!valor) return '';
  const digits = valor.replace(/\D/g, '').slice(0, 8);
  if (!digits) return '';

  const raw = valor.trim();
  const endsWithSlash = raw.endsWith('/');

  if (digits.length <= 2) {
    return endsWithSlash ? `${digits}/` : digits;
  }
  if (digits.length <= 4) {
    const d = digits.slice(0, 2);
    const m = digits.slice(2);
    return endsWithSlash ? `${d}/${m}/` : `${d}/${m}`;
  }
  const d = digits.slice(0, 2);
  const m = digits.slice(2, 4);
  const y = digits.slice(4);
  return `${d}/${m}/${y}`;
}

export function validarDataBatismo(dataStr: string): { isValid: boolean; error?: string } {
  if (!dataStr || !dataStr.trim()) {
    return { isValid: true };
  }

  const parts = dataStr.trim().split('/');
  if (parts.length < 3 || parts[0].length < 1 || parts[1].length < 1 || parts[2].length < 4) {
    return { isValid: false, error: 'Data de batismo inválida. Use o formato completo DD/MM/AAAA.' };
  }

  const d = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const y = parseInt(parts[2], 10);

  if (!d || !m || !y || m < 1 || m > 12) {
    return { isValid: false, error: 'Data de batismo inválida.' };
  }

  if (y < 1900) {
    return { isValid: false, error: 'Ano de batismo inválido.' };
  }

  const daysInMonth = new Date(y, m, 0).getDate();
  if (d < 1 || d > daysInMonth) {
    return { 
      isValid: false, 
      error: `Data de batismo inválida. ${m === 2 ? 'Fevereiro' : 'O mês'} tem no máximo ${daysInMonth} dias.` 
    };
  }

  const dateObj = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (dateObj > today) {
    return { isValid: false, error: 'A data de batismo não pode estar no futuro.' };
  }

  return { isValid: true };
}
