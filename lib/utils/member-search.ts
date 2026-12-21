import { Member } from '../types';

/**
 * Normaliza uma string para comparação de busca:
 * - Converte para minúsculas
 * - Remove acentos e diacríticos
 * - Converte cedilha (ç/Ç) para c
 * - Remove espaços no início e final
 * - Colapsa múltiplos espaços em um único espaço
 */
export function normalizeSearchString(str?: string | null): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ç/gi, 'c')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Compara textos usando a normalização oficial de busca de pessoas.
 * Também compara uma forma compacta para aceitar buscas sem espaços, como
 * "JOAOGONCALVES" para "João Gonçalves".
 */
export function matchesNormalizedSearch(value?: string | null, query?: string | null): boolean {
  const normalizedValue = normalizeSearchString(value);
  const normalizedQuery = normalizeSearchString(query);
  if (!normalizedQuery) return true;
  if (!normalizedValue) return false;

  const queryTokens = normalizedQuery.split(' ').filter(Boolean);
  if (queryTokens.every(token => normalizedValue.includes(token))) return true;

  const compactValue = normalizedValue.replace(/\s/g, '');
  const compactQuery = normalizedQuery.replace(/\s/g, '');
  return compactValue.includes(compactQuery);
}

/**
 * Realiza busca inteligente em qualquer coleção de pessoas com `fullName`:
 * - Ignora acentos, maiúsculas, cedilha (`ç`/`Ç` -> `c`) e espaços extras
 * - Busca parcial por palavras (todos os termos digitados devem estar presentes em alguma parte do nome)
 * - Aceita busca compacta sem espaços (ex: "JOAOSILVA" para "João da Silva")
 * - Retorna até `limit` resultados, priorizando correspondência exata, início e palavras
 */
export function searchByNormalizedName<T extends { fullName: string }>(
  items: T[],
  query?: string | null,
  limit = 6
): T[] {
  if (!query) return [];
  const normalizedQuery = normalizeSearchString(query);
  if (!normalizedQuery) return [];

  const queryTokens = normalizedQuery.split(' ').filter(Boolean);
  if (queryTokens.length === 0) return [];

  interface ScoredItem {
    item: T;
    score: number;
  }

  const matches: ScoredItem[] = [];

  for (const item of items) {
    if (!item.fullName) continue;
    const normalizedName = normalizeSearchString(item.fullName);
    if (!normalizedName) continue;

    if (!matchesNormalizedSearch(item.fullName, query)) continue;

    let score = 0;

    if (normalizedName === normalizedQuery) {
      score += 1000;
    } else if (normalizedName.startsWith(normalizedQuery)) {
      score += 500;
    } else {
      const nameWords = normalizedName.split(' ');
      let prefixMatchCount = 0;
      for (const token of queryTokens) {
        if (nameWords.some((w) => w.startsWith(token))) {
          prefixMatchCount++;
        }
      }
      score += prefixMatchCount * 50;

      const firstIndex = normalizedName.indexOf(queryTokens[0]);
      if (firstIndex !== -1) {
        score -= firstIndex;
      }
    }

    matches.push({ item, score });
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.item.fullName.localeCompare(b.item.fullName, 'pt-BR');
  });

  return matches.slice(0, limit).map((m) => m.item);
}

/**
 * Realiza busca inteligente na lista de membros:
 * - Apenas se houver texto digitado (a partir de 1 caractere)
 * - Ignora acentos, maiúsculas, cedilha e espaços extras
 * - Busca parcial por palavras (todos os termos digitados devem estar presentes em alguma parte do nome)
 * - Retorna até `limit` resultados (padrão: 5), priorizando os mais relevantes
 */
export function searchMembers(members: Member[], query?: string | null, limit = 5): Member[] {
  return searchByNormalizedName(members, query, limit);
}
