import { db } from '../storage';
import { getStoredStakeUser } from '../services/access-switching';
import { resolveUserAccountForSession } from '../services/account-permissions';
import type { User, UserAccount } from '../types';
import { formatBrazilianPersonName } from './name-formatting';

const GENERATIONAL_SUFFIXES = new Set([
  'júnior',
  'junior',
  'jr',
  'jr.',
  'filho',
  'filha',
  'neto',
  'neta',
  'sobrinho',
  'sobrinha',
  'segundo',
  'terceiro',
]);

const NAME_PREPOSITIONS = new Set([
  'da',
  'de',
  'do',
  'dos',
  'das',
  'e',
  "d'",
]);

export function getTimeOfDayGreeting(
  date: Date = new Date()
): 'Bom dia' | 'Boa tarde' | 'Boa noite' {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

/**
 * Formata o nome completo do líder em "Primeiro nome + último sobrenome",
 * preservando sufixos de geração (Júnior, Filho, Neto, etc.) e preposições
 * imediatamente antes do último sobrenome (da, de, do, dos, das, e).
 */
export function formatShortLeaderName(fullName?: string | null): string {
  const normalized = formatBrazilianPersonName(fullName || '').trim();
  if (!normalized) return '';

  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length <= 2) {
    return parts.join(' ');
  }

  const firstName = parts[0];
  let tailStart = parts.length - 1;

  const lastLower = parts[tailStart].toLowerCase();
  if (GENERATIONAL_SUFFIXES.has(lastLower) && tailStart - 1 >= 1) {
    tailStart -= 1;
  }

  while (
    tailStart - 1 >= 1 &&
    NAME_PREPOSITIONS.has(parts[tailStart - 1].toLowerCase())
  ) {
    tailStart -= 1;
  }

  return [firstName, ...parts.slice(tailStart)].join(' ');
}

export interface HomeGreetingHeader {
  title: string;
  subtitle?: string;
  isPersonalized: boolean;
}

export interface ResolveHomeGreetingOptions {
  user: User | null;
  stakeId?: string;
  mounted: boolean;
  now?: Date;
  accountOverride?: UserAccount | null;
  visitingStakeUserOverride?: User | null;
}

/**
 * Resolve o cabeçalho personalizado da página inicial (Estaca ou Unidade).
 * Quando um líder da Estaca estiver acessando uma unidade, mantém o nome e o
 * chamado originais da Estaca. Exibe exclusivamente o título do chamado na
 * linha inferior e recorre a "Visão Geral" para contas técnicas ou ocultas.
 */
export function resolveHomeGreetingHeader(
  options: ResolveHomeGreetingOptions
): HomeGreetingHeader {
  const visitingStakeUser =
    options.visitingStakeUserOverride !== undefined
      ? options.visitingStakeUserOverride
      : options.user?.role === 'unidade'
        ? getStoredStakeUser()
        : null;

  const identityUser =
    options.user?.role === 'unidade' && visitingStakeUser
      ? visitingStakeUser
      : options.user;

  const account =
    options.accountOverride !== undefined
      ? options.accountOverride
      : resolveUserAccountForSession(
          identityUser,
          options.stakeId || identityUser?.stakeId
        );

  if (!account || account.isSystemAdmin) {
    return { title: 'Visão Geral', isPersonalized: false };
  }

  const rawName = account.memberId
    ? db.getMember(account.memberId)?.fullName || account.memberName
    : account.memberName;

  const trimmedRaw = (rawName || '').trim();
  const trimmedUsername = (account.username || '').trim().toLowerCase();
  const trimmedCalling = (account.callingTitle || '').trim();

  if (
    !trimmedRaw ||
    (!account.memberId &&
      (trimmedRaw.toLowerCase() === trimmedUsername ||
        (trimmedCalling && trimmedRaw.toLowerCase() === trimmedCalling.toLowerCase())))
  ) {
    return { title: 'Visão Geral', isPersonalized: false };
  }

  const shortName = formatShortLeaderName(trimmedRaw);
  if (!shortName) {
    return { title: 'Visão Geral', isPersonalized: false };
  }

  const greeting = options.mounted ? getTimeOfDayGreeting(options.now) : 'Olá';

  return {
    title: `${greeting}, ${shortName}`,
    subtitle: trimmedCalling || undefined,
    isPersonalized: true,
  };
}
