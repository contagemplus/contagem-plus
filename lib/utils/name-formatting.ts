const PERSON_LOWERCASE_PREPOSITIONS = new Set([
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'del',
  'della',
  'di',
  'du',
  'van',
  'von',
  'y',
]);

const ROMAN_NUMERALS = new Set([
  'II',
  'III',
  'IV',
  'VI',
  'VII',
  'VIII',
  'IX',
]);

const CALLING_LOWERCASE_CONNECTORS = new Set([
  'a',
  'o',
  'as',
  'os',
  'ao',
  'aos',
  'à',
  'às',
  'de',
  'da',
  'das',
  'do',
  'dos',
  'e',
  'em',
  'na',
  'no',
  'nas',
  'nos',
  'para',
  'por',
  'pelo',
  'pela',
  'com',
  'como',
  'sem',
  'sob',
  'entre',
  'ou',
  'que',
]);

const CALLING_UPPERCASE_ACRONYMS = new Set([
  'JAS',
  'MAS',
  'ORM',
  'CTR',
  'FSY',
  'THF',
  'ECA',
  'CFS',
]);

const LOWERCASE_GENDER_PARENS = new Set(['(a)', '(o)', '(as)', '(os)']);

const PRESERVED_CANONICAL_CALLING_TITLES = new Set([
  'UNIDADE',
  'QUÓRUM DE ÉLDERES',
]);

function collapseSpaces(value?: string | null): string {
  return (value || '').trim().replace(/\s+/g, ' ');
}

function capitalizeWordPtBr(word: string): string {
  if (!word) return '';
  const lower = word.toLocaleLowerCase('pt-BR');
  return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
}

function formatApostropheToken(token: string, forceCapitalizeFirst: boolean): string {
  const parts = token.split("'");
  if (parts.length <= 1) return capitalizeWordPtBr(token);

  return parts
    .map((part, idx) => {
      if (!part) return '';
      if (idx === 0) {
        return forceCapitalizeFirst || part.length === 1
          ? capitalizeWordPtBr(part)
          : part.toLocaleLowerCase('pt-BR');
      }
      return capitalizeWordPtBr(part);
    })
    .join("'");
}

function formatPersonSegment(segment: string, isFirstWord: boolean): string {
  if (!segment) return '';

  const normalizedSegment = segment.replace(/[’‘]/g, "'");

  const upper = normalizedSegment.toLocaleUpperCase('pt-BR');
  if (!isFirstWord && ROMAN_NUMERALS.has(upper)) {
    return upper;
  }

  const lower = normalizedSegment.toLocaleLowerCase('pt-BR');
  if (!isFirstWord && PERSON_LOWERCASE_PREPOSITIONS.has(lower)) {
    return lower;
  }

  if (normalizedSegment.includes("'")) {
    return formatApostropheToken(normalizedSegment, true);
  }

  return capitalizeWordPtBr(normalizedSegment);
}

/**
 * Padroniza nomes pessoais brasileiros:
 * - Remove espaços extras no início, fim e entre palavras.
 * - Primeira letra maiúscula e restante minúscula.
 * - Mantém preposições comuns brasileiras (da, das, de, do, dos, e, etc.) em minúsculas após a primeira palavra.
 * - Trata hífen, apóstrofo (D'Ávila, Sant'Ana) e algarismos romanos (II, III).
 */
export function formatBrazilianPersonName(input?: string | null): string {
  const clean = collapseSpaces(input);
  if (!clean) return '';

  const words = clean.split(' ');
  return words
    .map((word, index) => {
      if (word.includes('-')) {
        return word
          .split('-')
          .map((part, partIdx) => formatPersonSegment(part, index === 0 && partIdx === 0))
          .join('-');
      }
      return formatPersonSegment(word, index === 0);
    })
    .join(' ');
}

/**
 * Padroniza nomes ou sobrenomes de famílias no padrão brasileiro.
 */
export function formatBrazilianFamilyName(input?: string | null): string {
  return formatBrazilianPersonName(input);
}

function formatCallingSegment(
  segment: string,
  options: {
    forceCapitalize: boolean;
    nextWordLower?: string;
  }
): string {
  if (!segment) return '';

  // Trata marcadores de gênero no meio/fim da palavra, ex.: "PROFESSOR(A)" -> "Professor(a)"
  const parenSuffixMatch = segment.match(/^([\p{L}]+)(\([ao]s?\))$/iu);
  if (parenSuffixMatch) {
    const base = formatCallingSegment(parenSuffixMatch[1], options);
    return `${base}${parenSuffixMatch[2].toLowerCase()}`;
  }

  const lower = segment.toLocaleLowerCase('pt-BR');
  if (LOWERCASE_GENDER_PARENS.has(lower)) {
    return lower;
  }

  // Trata sigla entre parênteses, ex.: "(ECA)"
  const wrappedAcronymMatch = segment.match(/^\(([\p{L}]+)\)$/u);
  if (wrappedAcronymMatch) {
    const innerUpper = wrappedAcronymMatch[1].toLocaleUpperCase('pt-BR');
    if (CALLING_UPPERCASE_ACRONYMS.has(innerUpper)) {
      return `(${innerUpper})`;
    }
    return `(${capitalizeWordPtBr(wrappedAcronymMatch[1])})`;
  }

  const upper = segment.toLocaleUpperCase('pt-BR');
  if (CALLING_UPPERCASE_ACRONYMS.has(upper)) {
    return upper;
  }

  // Caso especial: "Representante de A Liahona"
  if (lower === 'a' && options.nextWordLower === 'liahona') {
    return 'A';
  }

  if (!options.forceCapitalize && CALLING_LOWERCASE_CONNECTORS.has(lower)) {
    return lower;
  }

  const normalizedSegment = segment.replace(/[’‘]/g, "'");
  if (normalizedSegment.includes("'")) {
    return formatApostropheToken(normalizedSegment, true);
  }

  return capitalizeWordPtBr(normalizedSegment);
}

/**
 * Padroniza títulos de chamados, tópicos e subtópicos eclesiásticos:
 * - Mantém conectores/preposições em minúsculas após a primeira palavra ou após separadores (: - – — /).
 * - Preserva siglas oficiais da Igreja (JAS, MAS, ORM, CTR, FSY, THF, ECA, CFS).
 * - Mantém marcadores de gênero como (a), (o) em minúsculas.
 * - Preserva os identificadores canônicos de Membros do Sumo ("UNIDADE" e "QUÓRUM DE ÉLDERES").
 */
export function formatCallingTitle(input?: string | null): string {
  const clean = collapseSpaces(input);
  if (!clean) return '';

  if (PRESERVED_CANONICAL_CALLING_TITLES.has(clean)) {
    return clean;
  }

  const words = clean.split(' ');
  const formattedWords: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const prevWord = i > 0 ? words[i - 1] : '';
    const nextWordLower = i + 1 < words.length ? words[i + 1].toLocaleLowerCase('pt-BR') : '';

    // Separadores isolados (-, –, —, :)
    if (word === '-' || word === '–' || word === '—' || word === ':') {
      formattedWords.push(word);
      continue;
    }

    const afterSeparator =
      prevWord === '-' ||
      prevWord === '–' ||
      prevWord === '—' ||
      prevWord === ':' ||
      prevWord.endsWith(':');

    const isStartOfClause = i === 0 || afterSeparator;

    if (word.includes('/')) {
      const slashParts = word.split('/');
      formattedWords.push(
        slashParts
          .map((part, pIdx) =>
            formatCallingSegment(part, {
              forceCapitalize: isStartOfClause || pIdx > 0,
              nextWordLower,
            })
          )
          .join('/')
      );
      continue;
    }

    if (word.includes('-')) {
      const hyphenParts = word.split('-');
      formattedWords.push(
        hyphenParts
          .map((part, pIdx) =>
            formatCallingSegment(part, {
              forceCapitalize: (isStartOfClause && pIdx === 0) || pIdx > 0,
              nextWordLower,
            })
          )
          .join('-')
      );
      continue;
    }

    formattedWords.push(
      formatCallingSegment(word, {
        forceCapitalize: isStartOfClause,
        nextWordLower,
      })
    );
  }

  return formattedWords.join(' ');
}
