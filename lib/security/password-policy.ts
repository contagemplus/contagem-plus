/**
 * Politica gratuita e local de forca de senha (zero APIs pagas, zero chamadas externas).
 * Compensacao direta para a indisponibilidade de "Leaked Password Protection" (HIBP)
 * no plano Supabase Free.
 */

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

export const COMMON_LEAKED_PASSWORDS: ReadonlySet<string> = new Set([
  '0000000000',
  '1111111111',
  '12345678',
  '123456789',
  '1234567890',
  '0123456789',
  '9876543210',
  '12345678901',
  '1234567890a',
  '1234567890ab',
  'aaaaaaaaaa',
  'abcdefghij',
  'qwerty1234',
  'qwerty12345',
  'qwertyuiop',
  'asdfghjkl1',
  'zxcvbnm123',
  'password12',
  'password123',
  'password1234',
  'passw0rd123',
  'admin12345',
  'admin123456',
  'administrator',
  'mudar12345',
  'mudar123456',
  'trocar1234',
  'senha12345',
  'senha123456',
  'senhaforte',
  'minhasenha',
  'bemvindo12',
  'brasil1234',
  'brasil2025',
  'brasil2026',
  'contagem12',
  'contagem123',
  'contagem1234',
  'contagemplus',
  'estaca1234',
  'estaca12345',
  'igreja1234',
  'igreja12345',
  'presidente1',
  'secretario1',
  'bispo12345',
  'familia123',
  'ab12345678',
  'abc1234567',
  'letmein123',
  'welcome123',
  'iloveyou12',
  'football12',
  'superman12',
  'master1234',
  'dragon1234',
]);

const TRIVIAL_SEQUENCES = [
  '0123456789',
  '9876543210',
  'abcdefghij',
  'zyxwvutsrq',
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
];

export interface PasswordValidationContext {
  email?: string | null;
  username?: string | null;
}

export type PasswordValidationResult =
  | { ok: true }
  | { ok: false; code: string; error: string };

function normalizeForDenylist(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function countCharacterClasses(value: string): number {
  let classes = 0;
  if (/[a-z]/.test(value)) classes += 1;
  if (/[A-Z]/.test(value)) classes += 1;
  if (/[0-9]/.test(value)) classes += 1;
  if (/[^a-zA-Z0-9]/.test(value)) classes += 1;
  return classes;
}

export function validatePasswordStrength(
  password: unknown,
  context?: PasswordValidationContext
): PasswordValidationResult {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      code: 'PASSWORD_TOO_SHORT',
      error: `A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    };
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      ok: false,
      code: 'PASSWORD_TOO_LONG',
      error: `A senha deve ter no máximo ${MAX_PASSWORD_LENGTH} caracteres.`,
    };
  }

  const lower = password.toLowerCase();

  if (/^(.)\1+$/.test(password) || TRIVIAL_SEQUENCES.some((seq) => lower.includes(seq))) {
    return {
      ok: false,
      code: 'PASSWORD_TRIVIAL_PATTERN',
      error: 'Evite sequências simples ou caracteres repetidos na senha.',
    };
  }

  const normalized = normalizeForDenylist(password);
  if (COMMON_LEAKED_PASSWORDS.has(lower) || COMMON_LEAKED_PASSWORDS.has(normalized)) {
    return {
      ok: false,
      code: 'PASSWORD_COMMON_LEAKED',
      error: 'Esta senha é muito comum ou consta em listas de senhas fracas. Escolha uma senha única.',
    };
  }

  if (countCharacterClasses(password) < 3) {
    return {
      ok: false,
      code: 'PASSWORD_TOO_WEAK',
      error:
        'A senha deve combinar pelo menos 3 tipos de caractere: letras minúsculas, maiúsculas, números ou símbolos.',
    };
  }

  const emailLocal = context?.email?.trim().toLowerCase().split('@')[0] || '';
  if (emailLocal.length >= 4 && lower.includes(emailLocal)) {
    return {
      ok: false,
      code: 'PASSWORD_CONTAINS_IDENTIFIER',
      error: 'A senha não deve conter o seu e-mail.',
    };
  }

  const username = context?.username?.trim().toLowerCase() || '';
  if (username.length >= 4 && lower.includes(username)) {
    return {
      ok: false,
      code: 'PASSWORD_CONTAINS_IDENTIFIER',
      error: 'A senha não deve conter o seu nome de usuário.',
    };
  }

  return { ok: true };
}

