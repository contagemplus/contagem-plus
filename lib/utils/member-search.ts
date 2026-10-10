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
 * Realiza busca inteligente na lista de membros:
 * - Apenas se houver texto digitado (a partir de 1 caractere)
 * - Ignora acentos, maiúsculas, cedilha e espaços extras
 * - Busca parcial por palavras (todos os termos digitados devem estar presentes em alguma parte do nome)
 * - Retorna até `limit` resultados (padrão: 5), priorizando os mais relevantes
 */
export function searchMembers(members: Member[], query?: string | null, limit = 5): Member[] {
  if (!query) return [];
  const normalizedQuery = normalizeSearchString(query);
  if (!normalizedQuery) return [];

  const queryTokens = normalizedQuery.split(' ').filter(Boolean);
  if (queryTokens.length === 0) return [];

  interface ScoredMember {
    member: Member;
    score: number;
  }

  const matches: ScoredMember[] = [];

  for (const member of members) {
    if (!member.fullName) continue;
    const normalizedName = normalizeSearchString(member.fullName);
    if (!normalizedName) continue;

    if (!matchesNormalizedSearch(member.fullName, query)) continue;

    // Cálculo de relevância
    let score = 0;

    // 1. Coincidência exata
    if (normalizedName === normalizedQuery) {
      score += 1000;
    } 
    // 2. Inicia com a busca completa
    else if (normalizedName.startsWith(normalizedQuery)) {
      score += 500;
    } 
    // 3. Relevância por palavras
    else {
      const nameWords = normalizedName.split(' ');
      
      // Quantas palavras do nome iniciam com os termos digitados
      let prefixMatchCount = 0;
      for (const token of queryTokens) {
        if (nameWords.some(w => w.startsWith(token))) {
          prefixMatchCount++;
        }
      }
      score += prefixMatchCount * 50;

      // Posição do primeiro termo no nome (quanto mais no início, mais relevante)
      const firstIndex = normalizedName.indexOf(queryTokens[0]);
      if (firstIndex !== -1) {
        score -= firstIndex;
      }
    }

    matches.push({ member, score });
  }

  // Ordenar por score decrescente e depois alfabeticamente
  matches.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.member.fullName.localeCompare(b.member.fullName);
  });

  return matches.slice(0, limit).map(m => m.member);
}
