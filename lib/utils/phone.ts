/**
 * Utilitários para normalização e formatação de telefones brasileiros
 * de acordo com as regras de CONTAGEM_RULES / Correção 13D.
 */

/**
 * Padroniza um telefone brasileiro no formato limpo:
 * - Remove espaços, parênteses, traços, '+' e quaisquer caracteres não numéricos
 * - Se começar com 55 (código internacional do Brasil), remove o código
 * - Separa DDD (2 primeiros dígitos) e Telefone (restante)
 * - Telefone com 9 dígitos: mantém
 * - Telefone com 8 dígitos:
 *     - Se primeiro dígito for 2, 3, 4 ou 5 => fixo, mantém 8 dígitos
 *     - Caso contrário (6, 7, 8, 9) => celular antigo sem o 9º dígito, adiciona '9'
 * 
 * Exemplos:
 *   '(31) 97777-7777' => '31977777777'
 *   '(31)3333-3333'   => '3133333333'
 *   '(31)7777-7777'   => '31977777777'
 *   '+55 (31) 97777-7777' => '31977777777'
 */
export function normalizarTelefoneBrasil(valor?: string | null): string {
  if (!valor) return '';

  // 1. Remover espaços, (), -, +, e qualquer caractere não-numérico
  let digits = valor.replace(/\D/g, '');
  if (!digits) return '';

  // 2. Se começar com 55:
  // Se tiver 12 ou 13 dígitos e começar com 55 (ex: 55 + 2 DDD + 8 ou 9 dígitos),
  // ou se a string original tiver começado com '+55', remove o código do país '55'.
  const rawTrimmed = valor.trim();
  if (digits.startsWith('55')) {
    if (digits.length >= 12 || rawTrimmed.startsWith('+55') || rawTrimmed.startsWith('55 ')) {
      digits = digits.slice(2);
    }
  }

  // 3. Se tiver zero inicial no DDD (ex: 031977777777 ou 03133333333)
  if (digits.startsWith('0') && (digits.length === 11 || digits.length === 12)) {
    digits = digits.slice(1);
  }

  // Se tiver menos de 10 dígitos (sem DDD), retorna os dígitos limpos disponíveis
  if (digits.length < 10) {
    return digits;
  }

  // 4. Separar DDD (2 primeiros dígitos) e Telefone (restante)
  const ddd = digits.slice(0, 2);
  let telefone = digits.slice(2);

  // Telefone com 9 dígitos: Manter
  if (telefone.length === 9) {
    return `${ddd}${telefone}`;
  }

  // Telefone com 8 dígitos:
  if (telefone.length === 8) {
    const primeiroDigito = telefone[0];
    // Primeiro dígito 2, 3, 4, 5 => fixo. Não adicionar 9.
    if (['2', '3', '4', '5'].includes(primeiroDigito)) {
      return `${ddd}${telefone}`;
    }
    // Caso contrário (ex: 6, 7, 8, 9) => celular sem 9. Adicionar 9.
    return `${ddd}9${telefone}`;
  }

  // Se já tiver 11 dígitos no total (2 DDD + 9 telefone)
  if (digits.length === 11) {
    return digits;
  }

  return digits;
}

export function isFakeOrPlaceholderPhone(phone?: string | null): boolean {
  if (!phone) return true;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return true;

  // All 9s or all 0s (e.g. "99999999999", "00000000000")
  if (/^9+$/.test(digits) || /^0+$/.test(digits)) return true;

  // DDD + all 9s or all 0s (e.g. "(31) 99999-9999", "31999999999", "31000000000")
  if (digits.length >= 10) {
    const localPart = digits.slice(2);
    if (/^9+$/.test(localPart) || /^0+$/.test(localPart)) return true;
  }

  return false;
}

export type BrazilPhoneKind = 'mobile' | 'landline' | 'invalid' | 'empty';

export function classifyBrazilPhone(phone?: string | null): BrazilPhoneKind {
  if (!phone) return 'empty';
  if (isFakeOrPlaceholderPhone(phone)) return 'empty';
  
  const normalized = normalizarTelefoneBrasil(phone);
  if (!normalized) return 'empty';

  // Mobile: 11 digits (2 DDD + 9 digits), starting with 9
  if (normalized.length === 11 && normalized[2] === '9') {
    return 'mobile';
  }

  // Landline: 10 digits (2 DDD + 8 digits), starting with 2, 3, 4, or 5
  if (normalized.length === 10 && ['2', '3', '4', '5'].includes(normalized[2])) {
    return 'landline';
  }

  return 'invalid';
}

export function getContactActionHref(phone?: string | null, text?: string): string | null {
  const kind = classifyBrazilPhone(phone);
  const normalized = normalizarTelefoneBrasil(phone);

  if (kind === 'mobile') {
    let url = `https://wa.me/55${normalized}`;
    if (text) {
      url += `?text=${encodeURIComponent(text)}`;
    }
    return url;
  }

  if (kind === 'landline') {
    return `tel:${normalized}`;
  }

  return null;
}

/**
 * Aplica a máscara brasileira de telefone dinamicamente durante digitação/edição:
 * - Celular: (XX) XXXXX-XXXX (11 dígitos)
 * - Fixo: (XX) XXXX-XXXX (10 dígitos)
 * - Permite edição e troca livre do DDD
 * - Campo vazio permanece vazio, nunca inserindo números automáticos
 */
export function formatarMascaraTelefone(valor?: string | null): string {
  if (!valor) return '';
  let digits = valor.replace(/\D/g, '');
  if (!digits) return '';

  // Se colou número internacional com +55 (12 ou 13 dígitos)
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }
  // Se começou com zero no DDD (ex: 031...)
  if (digits.startsWith('0') && digits.length > 10) {
    digits = digits.slice(1);
  }

  digits = digits.slice(0, 11);

  if (digits.length <= 2) {
    return `(${digits}`;
  }
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/**
 * Formata um telefone brasileiro para exibição amigável na interface:
 * - 11 dígitos: (XX) XXXXX-XXXX
 * - 10 dígitos: (XX) XXXX-XXXX
 * - Ignora números fictícios/placeholders retornando string vazia
 */
export function formatarTelefoneBrasil(valor?: string | null): string {
  if (!valor) return '';
  if (isFakeOrPlaceholderPhone(valor)) return '';

  let digits = valor.replace(/\D/g, '');
  if (!digits) return valor.trim();

  // Strip 55 se tiver 12 ou 13 dígitos
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }

  // 11 dígitos (DDD + 9 dígitos de celular)
  if (digits.length === 11) {
    const ddd = digits.slice(0, 2);
    const p1 = digits.slice(2, 7);
    const p2 = digits.slice(7, 11);
    return `(${ddd}) ${p1}-${p2}`;
  }

  // 10 dígitos (DDD + 8 dígitos de fixo)
  if (digits.length === 10) {
    const ddd = digits.slice(0, 2);
    const p1 = digits.slice(2, 6);
    const p2 = digits.slice(6, 10);
    return `(${ddd}) ${p1}-${p2}`;
  }

  return valor.trim();
}
