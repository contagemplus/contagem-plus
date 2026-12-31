import type { Member, Unit, UnitCalling, UserAccount } from '@/lib/types';
import {
  formatBrazilianPersonName,
  formatCallingTitle,
} from '@/lib/utils/name-formatting';
import {
  OFFICIAL_CALLING_TEMPLATES,
  calculateCallingOrder,
  canonicalizeUnitCallingTopicAndSubtopic,
  formatCallingTextForUnit,
  getAvailableSubtopicsForTopic,
  getAvailableTopics,
  reconcileOfficialUnitCallingsFlags,
} from '@/lib/services/callings';
import {
  OFFICIAL_STAKE_CALLING_TEMPLATES,
  reconcileOfficialStakeCallingsFlags,
} from '@/lib/services/stake-leadership-callings-seed';

export const MAX_CALLINGS_SPREADSHEET_BYTES = 2 * 1024 * 1024;
export const MAX_CALLINGS_SPREADSHEET_ROWS = 5000;

export type CallingsImportScope = 'unit' | 'stake';
export type CallingImportCategory = 'matched' | 'dynamic_class' | 'unmatched' | 'redundant';
export type CallingImportMatchKind =
  | 'exact'
  | 'normalized'
  | 'translated'
  | 'positional'
  | 'cross_topic'
  | 'same_as_bispo'
  | 'extra_slot'
  | 'existing_member_slot'
  | 'none';
export type CallingImportAction = 'apply' | 'link_existing' | 'create_custom' | 'ignore';
export type MemberMatchStatus = 'exact' | 'suggested' | 'not_found' | 'vacant';
export type CallingComparisonStatus =
  | 'new_assignment'
  | 'updated_member'
  | 'updated_date'
  | 'unchanged'
  | 'extra_slot'
  | 'new_custom'
  | 'vacant_kept'
  | 'vacant_cleared'
  | 'redundant_ignored';

export interface ParsedCallingRow {
  rowKey: string;
  sourceRow: number;
  sectionOrder: number;
  rowIndexInSection: number;
  rawSection: string;
  rawSubSection: string | null;
  rawTitle: string;
  cleanedTitle: string;
  spreadsheetMarkedCustom: boolean;
  isVacant: boolean;
  rawMemberName: string;
  formattedMemberName: string | null;
  memberNameVariants: string[];
  dateAssigned: string | null;
  memberUnitNameRaw: string | null;
  classNote: string | null;
  classAgeLabel: string | null;
}

export interface ParsedCallingsSpreadsheet {
  detectedScope: CallingsImportScope;
  hasUnitColumn: boolean;
  totalRowsRead: number;
  rows: ParsedCallingRow[];
  warnings: string[];
}

export interface MemberCandidateSuggestion {
  memberId: string;
  fullName: string;
  unitId: string;
  unitName: string;
  score: number;
}

export interface CallingCandidateSuggestion {
  callingId: string;
  topic: string;
  subtopic?: string;
  title: string;
  currentMemberName?: string;
  isCustom: boolean;
  score: number;
}

export interface AnalyzedCallingRow extends ParsedCallingRow {
  category: CallingImportCategory;
  matchKind: CallingImportMatchKind;
  comparisonStatus: CallingComparisonStatus;
  suggestedAction: CallingImportAction;
  redundancyReason?: string;
  /** Precedência do sistema sobre a planilha para oficial vs personalizado */
  effectiveIsCustom: boolean;
  customPrecedenceNote?: string;
  /** Chamado existente vinculado (quando encontrado) */
  matchedCallingId?: string;
  matchedCallingTitle?: string;
  matchedCallingCurrentMember?: string;
  matchedCallingCurrentDate?: string;
  matchedCallingIsCustom?: boolean;
  /** Destino sugerido (para vincular, criar personalizado ou turma dinâmica) */
  suggestedTopic: string;
  suggestedSubtopic?: string;
  suggestedTitle: string;
  suggestedDesignation?: string;
  /** Resolução do membro no cadastro */
  memberMatchStatus: MemberMatchStatus;
  matchedMemberId?: string;
  matchedMemberName?: string;
  matchedMemberUnitId?: string;
  matchedMemberUnitName?: string;
  memberSuggestions: MemberCandidateSuggestion[];
  /** Sugestões de chamados existentes para evitar criação duplicada */
  callingSuggestions: CallingCandidateSuggestion[];
}

export interface CallingsImportSummary {
  totalParsed: number;
  filledRows: number;
  vacantRows: number;
  matchedCount: number;
  extraSlotCount: number;
  dynamicClassCount: number;
  unmatchedCount: number;
  redundantCount: number;
  membersExactCount: number;
  membersSuggestedCount: number;
  membersNotFoundCount: number;
  withDateCount: number;
}

export interface CallingsImportAnalysis {
  scope: CallingsImportScope;
  unitId?: string;
  unitName?: string;
  detectedScope: CallingsImportScope;
  warnings: string[];
  summary: CallingsImportSummary;
  items: AnalyzedCallingRow[];
  availableTopics: string[];
  subtopicsByTopic: Record<string, string[]>;
}

export interface CallingImportDecision {
  rowKey: string;
  action: CallingImportAction;
  targetCallingId?: string;
  topic?: string;
  subtopic?: string;
  title?: string;
  designation?: string;
  memberId?: string;
  memberName?: string;
  memberUnitId?: string;
  memberUnitName?: string;
  dateAssigned?: string | null;
}

export interface CallingImportApplyItem {
  mode: 'update_existing' | 'create_new';
  targetCallingId?: string;
  organization: string;
  subtopic?: string;
  title: string;
  memberId?: string;
  memberName?: string;
  memberUnitId?: string;
  memberUnitName?: string;
  dateAssigned?: string | null;
  designation?: string;
  isCustom: boolean;
  sameAsBispo?: boolean;
  insertBelowCallingId?: string;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, janeiro: 1, january: 1,
  fev: 2, fevereiro: 2, feb: 2, february: 2,
  mar: 3, marco: 3, march: 3,
  abr: 4, abril: 4, apr: 4, april: 4,
  mai: 5, maio: 5, may: 5,
  jun: 6, junho: 6, june: 6,
  jul: 7, julho: 7, july: 7,
  ago: 8, agosto: 8, aug: 8, august: 8,
  set: 9, setembro: 9, sep: 9, sept: 9, september: 9,
  out: 10, outubro: 10, oct: 10, october: 10,
  nov: 11, novembro: 11, november: 11,
  dez: 12, dezembro: 12, dec: 12, december: 12,
};

const NAME_CONNECTORS = new Set(['da', 'das', 'de', 'do', 'dos', 'e', 'del', 'di', 'du']);
const NAME_SUFFIXES = new Set(['jr', 'jr.', 'junior', 'filho', 'neto', 'sobrinho']);

const STAKE_ONLY_SECTION_NORMS = new Set([
  'presidencia da estaca',
  'sumo conselho',
  'patriarca',
  'sociedade de socorro da estaca',
  'rapazes da estaca',
  'mocas da estaca',
  'escola dominical da estaca',
  'primaria da estaca',
  'templo e historia da familia da estaca',
  'missionarios de servico da igreja',
  'adultos solteiros',
  'auditoria',
  'comunicacao da igreja',
  'seminario e instituto',
  'atividades e esportes',
  'inicio do servico militar',
]);

const KNOWN_TOP_SECTIONS_UNIT = new Set([
  'bispado',
  'bispado e secretarios',
  'presidencia do ramo',
  'presidencia do ramo e secretarios',
  'quorum de elderes',
  'sociedade de socorro',
  'quoruns do sacerdocio aaronico',
  'rapazes',
  'mocas',
  'escola dominical',
  'primaria',
  'missionarios de ala',
  'missionarios de ramo',
  'templo e historia da familia',
  'jovens adultos solteiros',
  'membros adultos solteiros',
  'bem-estar e autossuficiencia',
  'historia',
  'historia da unidade',
  'instalacoes',
  'musica',
  'para o vigor da juventude',
  'revistas da igreja',
  'tecnologia',
  'recepcionista',
  'comunicacao',
  'reativacao e retencao',
  'chamados adicionais',
]);

const KNOWN_TOP_SECTIONS_STAKE = new Set([
  'presidencia da estaca',
  'sumo conselho',
  'patriarca',
  'sociedade de socorro da estaca',
  'sociedade de socorro',
  'rapazes da estaca',
  'mocas da estaca',
  'escola dominical da estaca',
  'escola dominical',
  'primaria da estaca',
  'jovens adultos solteiros',
  'adultos solteiros',
  'templo e historia da familia da estaca',
  'templo e historia da familia',
  'atividades e esportes',
  'auditoria',
  'bem-estar e autossuficiencia',
  'comunicacao da igreja',
  'historia',
  'instalacoes',
  'inicio do servico militar',
  'missionarios de servico da igreja',
  'musica',
  'para o vigor da juventude',
  'seminario e instituto',
  'tecnologia',
  'chamados adicionais',
]);

const ENGLISH_CALLING_TRANSLATIONS: Array<{ match: RegExp; unit: string; stake: string }> = [
  {
    match: /^young single adult committee chair$/i,
    unit: 'Presidente do Comitê de Jovens Adultos Solteiros',
    stake: 'Líder do Comitê',
  },
  {
    match: /^young single adult committee member$/i,
    unit: 'Membro do Comitê de Jovens Adultos Solteiros',
    stake: 'Líder do Comitê',
  },
  {
    match: /^aaronic priesthood quorums specialist\s*[-–—]\s*assistant camp director$/i,
    unit: 'Especialista dos Rapazes - Diretor Assistente de Acampamento',
    stake: 'Especialista dos Rapazes - Diretor Assistente de Acampamento',
  },
  {
    match: /^aaronic priesthood quorums specialist\s*[-–—]\s*camp director$/i,
    unit: 'Especialista dos Rapazes - Diretor de Acampamento',
    stake: 'Especialista dos Rapazes - Diretor de Acampamento',
  },
  {
    match: /^young men assistant camp director$/i,
    unit: 'Diretor Assistente de Acampamento dos Rapazes',
    stake: 'Diretor Assistente de Acampamento dos Rapazes',
  },
  {
    match: /^young men camp director$/i,
    unit: 'Diretor de Acampamento dos Rapazes',
    stake: 'Diretor de Acampamento dos Rapazes',
  },
  {
    match: /^young women assistant camp director$/i,
    unit: 'Diretora Assistente de Acampamento das Moças',
    stake: 'Diretora Assistente de Acampamento das Moças',
  },
  {
    match: /^young women camp director$/i,
    unit: 'Diretora de Acampamento das Moças',
    stake: 'Diretora de Acampamento das Moças',
  },
  {
    match: /^ward\/branch interpreter$/i,
    unit: 'Intérprete da Ala',
    stake: 'Intérprete da Estaca',
  },
  {
    match: /^stake interpreter$/i,
    unit: 'Intérprete da Estaca',
    stake: 'Intérprete da Estaca',
  },
  {
    match: /^stake interpretation coordinator$/i,
    unit: 'Coordenador de Interpretação da Estaca',
    stake: 'Coordenador de Interpretação da Estaca',
  },
  {
    match: /^s&i succeed in school instructor$/i,
    unit: 'Instrutor do Programa Sucesso na Escola (S&I)',
    stake: 'Instrutor do Programa Sucesso na Escola (S&I)',
  },
  {
    match: /^s&i succeed in school supervisor$/i,
    unit: 'Supervisor do Programa Sucesso na Escola (S&I)',
    stake: 'Supervisor do Programa Sucesso na Escola (S&I)',
  },
];

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normText(value?: string | null): string {
  return stripAccents(String(value || ''))
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function unwrapCellValue(raw: unknown): unknown {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return raw;
  if (typeof raw === 'number' || typeof raw === 'boolean' || typeof raw === 'string') {
    return raw;
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) =>
          part && typeof part === 'object' && 'text' in part
            ? String((part as { text: unknown }).text ?? '')
            : ''
        )
        .join('');
    }
    if ('result' in obj && obj.result !== undefined) {
      return unwrapCellValue(obj.result);
    }
    if ('text' in obj && obj.text !== undefined) {
      return unwrapCellValue(obj.text);
    }
  }
  return String(raw);
}

function toCleanText(raw: unknown): string {
  const unwrapped = unwrapCellValue(raw);
  if (unwrapped instanceof Date) return '';
  return String(unwrapped ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function decodeCsvBuffer(buffer: Buffer): string {
  const utf8 = buffer.toString('utf8');
  if (!utf8.includes('\uFFFD')) {
    return utf8.replace(/^\uFEFF/, '');
  }
  return buffer.toString('latin1').replace(/^\uFEFF/, '');
}

export function detectCsvDelimiter(lines: string[]): ';' | ',' | '\t' {
  const sample = lines.filter((l) => l.trim().length > 0).slice(0, 15);
  let semis = 0;
  let commas = 0;
  let tabs = 0;
  for (const line of sample) {
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes) {
        if (ch === ';') semis++;
        else if (ch === ',') commas++;
        else if (ch === '\t') tabs++;
      }
    }
  }
  if (tabs > semis && tabs > commas) return '\t';
  if (semis >= commas) return ';';
  return ',';
}

export function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function formatIsoUtc(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 1950 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function expandTwoDigitYear(yy: number): number {
  return yy <= 49 ? 2000 + yy : 1900 + yy;
}

/**
 * Converte datas da planilha (`Date`, serial Excel, `D-MMM-YY` EN/PT, `DD/MM/YYYY`, `YYYY-MM-DD`)
 * para `YYYY-MM-DD` sem desvio de fuso horário.
 */
export function parseCallingDateAssigned(raw: unknown): string | null {
  const unwrapped = unwrapCellValue(raw);
  if (unwrapped === null || unwrapped === undefined || unwrapped === '') return null;

  if (unwrapped instanceof Date && !Number.isNaN(unwrapped.getTime())) {
    return formatIsoUtc(
      unwrapped.getUTCFullYear(),
      unwrapped.getUTCMonth() + 1,
      unwrapped.getUTCDate()
    );
  }

  if (typeof unwrapped === 'number' && Number.isFinite(unwrapped) && unwrapped > 1000 && unwrapped < 80000) {
    // Excel epoch: 1899-12-30 UTC
    const utcMs = Date.UTC(1899, 11, 30) + Math.floor(unwrapped) * 86_400_000;
    const d = new Date(utcMs);
    return formatIsoUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  const text = String(unwrapped).replace(/\u00a0/g, ' ').trim();
  if (!text) return null;

  // ISO: YYYY-MM-DD
  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return formatIsoUtc(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // DD/MM/YYYY or DD/MM/YY
  const slashMatch = text.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/);
  if (slashMatch) {
    const rawYear = Number(slashMatch[3]);
    const year = slashMatch[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
    return formatIsoUtc(year, Number(slashMatch[2]), Number(slashMatch[1]));
  }

  // D-MMM-YY or D MMM YYYY (EN/PT)
  const textMonthMatch = text.match(/^(\d{1,2})[\s\-/.]+([A-Za-zÀ-ÿ]+)\.?[\s\-/.]+(\d{2,4})$/);
  if (textMonthMatch) {
    const day = Number(textMonthMatch[1]);
    const monthKey = stripAccents(textMonthMatch[2]).toLowerCase();
    const month = MONTH_NAME_MAP[monthKey];
    const rawYear = Number(textMonthMatch[3]);
    const year = textMonthMatch[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
    if (month) {
      return formatIsoUtc(year, month, day);
    }
  }

  return null;
}

/**
 * Converte notas de divisão de classe (Escola Dominical e Primária) em rótulos curtos e legíveis.
 */
export function parseClassAgeLabel(note?: string | null): string | null {
  const clean = (note || '').trim();
  if (!clean) return null;
  const n = normText(clean);

  if (n.includes('para adultos')) {
    return 'Adultos';
  }

  if (n.includes('combinacao de')) {
    const nums = Array.from(clean.matchAll(/(\d{1,2})/g)).map((m) => Number(m[1]));
    const uniqueSorted = Array.from(new Set(nums)).sort((a, b) => a - b);

    if (n.includes('valorosos')) {
      if (uniqueSorted.length >= 2) {
        return `Valorosos ${uniqueSorted[0]} a ${uniqueSorted[uniqueSorted.length - 1]}`;
      }
      if (uniqueSorted.length === 1) return `Valorosos ${uniqueSorted[0]}`;
      return 'Valorosos';
    }

    if (n.includes('ctr')) {
      if (uniqueSorted.length >= 2) {
        return `CTR ${uniqueSorted[0]} a ${uniqueSorted[uniqueSorted.length - 1]}`;
      }
      if (uniqueSorted.length === 1) return `CTR ${uniqueSorted[0]}`;
      return 'CTR';
    }

    if (n.includes('curso') && uniqueSorted.length > 0) {
      const first = uniqueSorted[0];
      const last = uniqueSorted[uniqueSorted.length - 1];
      if (uniqueSorted.length === 1) return `${first} anos`;
      if (uniqueSorted.length === 2 && last === first + 1) return `${first} e ${last} anos`;
      return `${first} a ${last} anos`;
    }

    const tail = clean.split(':').slice(1).join(':').replace(/\.$/, '').trim();
    return tail || null;
  }

  return null;
}

/**
 * Limpa o sufixo `Chamado personalizado` (mesmo colado sem espaço ou com ponto residual)
 * e padroniza a grafia do título do chamado.
 */
export function cleanSpreadsheetCallingTitle(raw: string): {
  title: string;
  markedCustom: boolean;
} {
  let working = String(raw || '').replace(/\u00a0/g, ' ').trim();
  const customRegex = /\s*chamado\s+personalizado\.?\s*$/i;
  const markedCustom = customRegex.test(working);
  if (markedCustom) {
    working = working.replace(customRegex, '').trim();
  }
  working = working
    .replace(/\.+$/, '')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    title: formatCallingTitle(working),
    markedCustom,
  };
}

/**
 * Converte nomes no formato LCR (`Sobrenome, Primeiros Nomes`) para o formato do app
 * (`Primeiros Nomes Sobrenome`), devolvendo variantes úteis para matching (`Jr`, etc.).
 */
export function normalizeCallingMemberName(raw: string): {
  isVacant: boolean;
  formatted: string | null;
  variants: string[];
} {
  const clean = String(raw || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const norm = normText(clean);
  if (
    !clean ||
    norm === 'chamado em aberto' ||
    norm === 'em aberto' ||
    norm === 'vago' ||
    norm === 'sem designacao'
  ) {
    return { isVacant: true, formatted: null, variants: [] };
  }

  const variantsSet = new Set<string>();
  const commaIdx = clean.indexOf(',');
  let primary = clean;

  if (commaIdx > 0) {
    const surname = clean.slice(0, commaIdx).trim();
    const given = clean.slice(commaIdx + 1).trim();
    if (surname && given) {
      primary = `${given} ${surname}`;
      const formattedPrimary = formatBrazilianPersonName(primary);
      if (formattedPrimary) variantsSet.add(formattedPrimary);

      // Variante com sufixo (Jr, Filho, Neto) movido para o final
      const givenTokens = given.split(' ').filter(Boolean);
      const lastGivenNorm = normText(givenTokens[givenTokens.length - 1]).replace(/\.$/, '');
      if (NAME_SUFFIXES.has(lastGivenNorm) && givenTokens.length > 1) {
        const suffix = givenTokens.pop()!;
        const reordered = formatBrazilianPersonName(`${givenTokens.join(' ')} ${surname} ${suffix}`);
        if (reordered) {
          primary = reordered;
          variantsSet.add(reordered);
        }
      }
      // Também adiciona a forma direta (sem vírgula)
      const directRaw = formatBrazilianPersonName(clean.replace(/,/g, ' '));
      if (directRaw) variantsSet.add(directRaw);
    }
  } else {
    primary = formatBrazilianPersonName(clean);
    if (primary) variantsSet.add(primary);
  }

  const formatted = formatBrazilianPersonName(primary) || null;
  if (formatted) variantsSet.add(formatted);

  return {
    isVacant: false,
    formatted,
    variants: Array.from(variantsSet),
  };
}

function isCountRow(text: string): boolean {
  return /^contagem\s*:\s*\d+/i.test(text);
}

function isHeaderRow(colA: string, colB: string): boolean {
  const a = normText(colA);
  const b = normText(colB);
  return a === 'chamado' && (b === 'nome' || b === 'pessoa' || b === 'membro');
}

function isNoiseRow(text: string): boolean {
  const n = normText(text);
  return (
    !n ||
    n === 'chamados' ||
    n === 'membros' ||
    n === 'nenhum chamado' ||
    /^sala\s*:/i.test(text)
  );
}

function isClassNoteRow(text: string): boolean {
  const n = normText(text);
  return (
    n.startsWith('essa classe e uma divisao') ||
    n.startsWith('essa classe e uma combinacao') ||
    n.startsWith('esta classe e uma divisao') ||
    n.startsWith('esta classe e uma combinacao')
  );
}

function isTopLevelSection(text: string, isStakeDetected: boolean): boolean {
  const n = normText(text);
  if (isStakeDetected) {
    return KNOWN_TOP_SECTIONS_STAKE.has(n);
  }
  return KNOWN_TOP_SECTIONS_UNIT.has(n);
}

function isKnownSubsectionInSection(sectionRaw: string, headingRaw: string): boolean {
  const sec = normText(sectionRaw);
  const head = normText(headingRaw);
  if (!head) return false;
  if (sec.includes('quorum de elderes') || sec.includes('sociedade de socorro')) {
    return [
      'presidencia do quorum de elderes',
      'presidencia da sociedade de socorro',
      'professores',
      'professoras',
      'ministrar como o salvador',
      'atividades',
      'servico',
      'musica',
    ].includes(head);
  }
  if (sec.includes('sacerdocio aaronico') || sec === 'rapazes') {
    return [
      'presidencia do sacerdocio aaronico',
      'quorum de sacerdotes',
      'presidencia do quorum de sacerdotes',
      'lideres adultos do quorum de sacerdotes',
      'quorum de mestres',
      'presidencia do quorum de mestres',
      'lideres adultos do quorum de mestres',
      'quorum de diaconos',
      'presidencia do quorum de diaconos',
      'lideres adultos do quorum de diaconos',
      'chamados adicionais dos quoruns do sacerdocio aaronico',
      'chamados adicionais',
    ].includes(head);
  }
  if (sec === 'mocas') {
    return [
      'presidencia das mocas',
      'guardias da luz',
      'presidencia da classe das guardias da luz',
      'lideres adultas da classe das guardias da luz',
      'mensageiras da esperanca',
      'presidencia da classe das mensageiras da esperanca',
      'lideres adultas da classe das mensageiras da esperanca',
      'edificadoras da fe',
      'presidencia da classe das edificadoras da fe',
      'lideres adultas da classe das edificadoras da fe',
      'outros chamados nas mocas',
      'chamados adicionais',
    ].includes(head);
  }
  return false;
}

/**
 * Máquina de estados pura para transformar linhas tabulares LCR em registros de chamados.
 */
export function parseCallingsRows(rawRows: unknown[][]): ParsedCallingsSpreadsheet {
  let hasUnitColumn = false;
  let hasStakeOnlySection = false;
  for (const row of rawRows.slice(0, 80)) {
    const a = toCleanText(row[0]);
    const b = toCleanText(row[1]);
    const d = toCleanText(row[3]);
    if (isHeaderRow(a, b) && normText(d).includes('unidade')) {
      hasUnitColumn = true;
    }
    if (!b && STAKE_ONLY_SECTION_NORMS.has(normText(a))) {
      hasStakeOnlySection = true;
    }
  }

  const detectedScope: CallingsImportScope =
    hasUnitColumn || hasStakeOnlySection ? 'stake' : 'unit';

  const rows: ParsedCallingRow[] = [];
  const warnings: string[] = [];

  let currentSection = '';
  let currentSubSection: string | null = null;
  let currentClassNote: string | null = null;
  let currentClassAgeLabel: string | null = null;
  let inTable = false;
  let afterOutrosChamados = false;
  let afterClassHeading = false;
  let sectionOrder = 0;
  let rowIndexInSection = 0;
  let pendingHeading: string | null = null;

  for (let i = 0; i < rawRows.length; i++) {
    const rawRow = rawRows[i] || [];
    const sourceRow = i + 1;
    const colA = toCleanText(rawRow[0]);
    const colB = toCleanText(rawRow[1]);
    const colCRaw = rawRow[2];
    const colD = toCleanText(rawRow[3]);

    if (!colA && !colB && (colCRaw === null || colCRaw === undefined || String(colCRaw).trim() === '') && !colD) {
      continue;
    }

    if (isCountRow(colA)) {
      inTable = false;
      rowIndexInSection = 0;
      currentClassNote = null;
      currentClassAgeLabel = null;
      afterClassHeading = false;
      continue;
    }

    if (isHeaderRow(colA, colB)) {
      inTable = true;
      rowIndexInSection = 0;
      if (pendingHeading) {
        if (!currentSection) {
          currentSection = pendingHeading;
          sectionOrder++;
        }
        pendingHeading = null;
      }
      if (normText(colD).includes('unidade')) {
        hasUnitColumn = true;
      }
      continue;
    }

    // Linha de título/subtítulo (apenas coluna A preenchida)
    if (colA && !colB && (colCRaw === null || colCRaw === undefined || String(colCRaw).trim() === '') && !colD) {
      const normA = normText(colA);

      if (isNoiseRow(colA)) {
        continue;
      }

      if (isClassNoteRow(colA)) {
        currentClassNote = colA;
        currentClassAgeLabel = parseClassAgeLabel(colA);
        afterClassHeading = false;
        continue;
      }

      if (normA === 'outros chamados') {
        afterOutrosChamados = true;
        inTable = false;
        currentSubSection = null;
        currentClassNote = null;
        currentClassAgeLabel = null;
        continue;
      }

      inTable = false;
      rowIndexInSection = 0;

      // Tratamento especial dentro de "Moças" (classes -> sub-presidência/líderes adultas)
      if (
        normText(currentSection) === 'mocas' &&
        (normA.includes('guardias da luz') ||
          normA.includes('mensageiras da esperanca') ||
          normA.includes('edificadoras da fe'))
      ) {
        if (normA.includes('guardias da luz')) currentSubSection = 'Guardiãs da Luz';
        else if (normA.includes('mensageiras da esperanca')) currentSubSection = 'Mensageiras da Esperança';
        else currentSubSection = 'Edificadoras da Fé';
        currentClassNote = null;
        currentClassAgeLabel = null;
        continue;
      }

      // Tratamento especial dentro de "Quóruns do Sacerdócio Aarônico"
      if (
        (normText(currentSection) === 'quoruns do sacerdocio aaronico' || normText(currentSection) === 'rapazes') &&
        (normA.includes('quorum de sacerdotes') ||
          normA.includes('quorum de mestres') ||
          normA.includes('quorum de diaconos'))
      ) {
        if (normA.includes('sacerdotes')) currentSubSection = 'Presidência do Quórum de Sacerdotes';
        else if (normA.includes('mestres')) currentSubSection = 'Presidência do Quórum de Mestres';
        else currentSubSection = 'Presidência do Quórum de Diáconos';
        currentClassNote = null;
        currentClassAgeLabel = null;
        continue;
      }

      // Dentro de Escola Dominical / Primária, qualquer heading que não seja outro tópico raiz vira subtópico (turma dinâmica)
      const normCurrent = normText(currentSection);
      if (
        !afterOutrosChamados &&
        detectedScope === 'unit' &&
        (normCurrent === 'escola dominical' || normCurrent === 'primaria') &&
        !isTopLevelSection(colA, false)
      ) {
        currentSubSection = colA;
        currentClassNote = null;
        currentClassAgeLabel = null;
        afterClassHeading = true;
        continue;
      }

      // Se estamos logo após "Outros Chamados" ou é um tópico raiz conhecido
      if (afterOutrosChamados || isTopLevelSection(colA, detectedScope === 'stake') || !currentSection) {
        // Verifica se "História", "Música", "Chamados Adicionais" é subseção dentro da organização atual
        if (
          !afterOutrosChamados &&
          currentSection &&
          isKnownSubsectionInSection(currentSection, colA)
        ) {
          currentSubSection = colA;
          currentClassNote = null;
          currentClassAgeLabel = null;
          continue;
        }
        currentSection = colA;
        currentSubSection = null;
        currentClassNote = null;
        currentClassAgeLabel = null;
        afterClassHeading = false;
        afterOutrosChamados = false;
        sectionOrder++;
        continue;
      }

      if (isKnownSubsectionInSection(currentSection, colA)) {
        currentSubSection = colA;
        currentClassNote = null;
        currentClassAgeLabel = null;
        continue;
      }

      // Qualquer outro heading isolado vira subtópico da seção atual
      currentSubSection = colA;
      currentClassNote = null;
      currentClassAgeLabel = null;
      pendingHeading = colA;
      if (afterClassHeading) afterClassHeading = false;
      continue;
    }

    // Linha de chamado (dentro da tabela ou com colunas A+B preenchidas)
    if (inTable || (colA && colB)) {
      if (!colA) continue;
      const { title: cleanedTitle, markedCustom } = cleanSpreadsheetCallingTitle(colA);
      const { isVacant, formatted, variants } = normalizeCallingMemberName(colB);
      const dateAssigned = isVacant ? null : parseCallingDateAssigned(colCRaw);

      rows.push({
        rowKey: `r${sourceRow}`,
        sourceRow,
        sectionOrder,
        rowIndexInSection,
        rawSection: currentSection || 'Chamados Adicionais',
        rawSubSection: currentSubSection,
        rawTitle: colA,
        cleanedTitle,
        spreadsheetMarkedCustom: markedCustom,
        isVacant,
        rawMemberName: colB,
        formattedMemberName: formatted,
        memberNameVariants: variants,
        dateAssigned,
        memberUnitNameRaw: colD || null,
        classNote: currentClassNote,
        classAgeLabel: currentClassAgeLabel,
      });

      rowIndexInSection++;
    }
  }

  if (rows.length === 0) {
    warnings.push('Nenhuma linha de chamado foi identificada na planilha.');
  }

  return {
    detectedScope,
    hasUnitColumn,
    totalRowsRead: rawRows.length,
    rows,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Matching de Membros
// ---------------------------------------------------------------------------

function normalizePersonKey(name: string): string {
  return normText(name)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSignificantTokens(name: string): string[] {
  return normalizePersonKey(name)
    .split(' ')
    .filter((t) => t.length > 0 && !NAME_CONNECTORS.has(t));
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const maxLen = Math.max(a.length, b.length);
  if (Math.abs(a.length - b.length) > 3 && maxLen > 12) return 99;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function jaccardSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

interface MemberIndexEntry {
  member: Member;
  unitName: string;
  normFull: string;
  normNoConnectors: string;
  tokens: string[];
  tokenSignature: string;
}

function buildMemberIndex(members: Member[], units: Unit[]): {
  entries: MemberIndexEntry[];
  byExact: Map<string, MemberIndexEntry[]>;
  bySignature: Map<string, MemberIndexEntry[]>;
} {
  const unitNameMap = new Map<string, string>();
  for (const u of units) unitNameMap.set(u.id, u.name);

  const entries: MemberIndexEntry[] = [];
  const byExact = new Map<string, MemberIndexEntry[]>();
  const bySignature = new Map<string, MemberIndexEntry[]>();

  for (const member of members) {
    const unitName = unitNameMap.get(member.unitId) || '';
    const normFull = normalizePersonKey(member.fullName);
    const tokens = getSignificantTokens(member.fullName);
    const normNoConnectors = tokens.join(' ');
    const tokenSignature = [...tokens].sort().join(' ');
    const entry: MemberIndexEntry = {
      member,
      unitName,
      normFull,
      normNoConnectors,
      tokens,
      tokenSignature,
    };
    entries.push(entry);

    if (normFull) {
      const list = byExact.get(normFull) || [];
      list.push(entry);
      byExact.set(normFull, list);
    }
    if (tokenSignature) {
      const list = bySignature.get(tokenSignature) || [];
      list.push(entry);
      bySignature.set(tokenSignature, list);
    }
  }

  return { entries, byExact, bySignature };
}

function pickBestUnitTieBreak(
  candidates: MemberIndexEntry[],
  unitHintRaw: string | null
): MemberIndexEntry {
  if (candidates.length === 1 || !unitHintRaw) return candidates[0];
  const hintNorm = normText(unitHintRaw);
  const exactUnit = candidates.find((c) => normText(c.unitName) === hintNorm);
  if (exactUnit) return exactUnit;
  const partialUnit = candidates.find(
    (c) =>
      c.unitName &&
      (normText(c.unitName).includes(hintNorm) || hintNorm.includes(normText(c.unitName)))
  );
  return partialUnit || candidates[0];
}

function matchCallingMember(
  row: ParsedCallingRow,
  index: ReturnType<typeof buildMemberIndex>
): {
  status: MemberMatchStatus;
  matched?: MemberIndexEntry;
  suggestions: MemberCandidateSuggestion[];
} {
  if (row.isVacant || !row.formattedMemberName) {
    return { status: 'vacant', suggestions: [] };
  }

  const variants = row.memberNameVariants.length > 0
    ? row.memberNameVariants
    : [row.formattedMemberName];

  // 1. Match exato normalizado (incluindo variante com Jr/Filho/Neto no final)
  for (const variant of variants) {
    const key = normalizePersonKey(variant);
    const exact = index.byExact.get(key);
    if (exact && exact.length > 0) {
      return {
        status: 'exact',
        matched: pickBestUnitTieBreak(exact, row.memberUnitNameRaw),
        suggestions: [],
      };
    }
  }

  // 2. Match exato por conjunto de tokens (ignorando preposições da/de/do/das/dos/e)
  for (const variant of variants) {
    const sig = [...getSignificantTokens(variant)].sort().join(' ');
    if (!sig) continue;
    const bySig = index.bySignature.get(sig);
    if (bySig && bySig.length > 0) {
      return {
        status: 'exact',
        matched: pickBestUnitTieBreak(bySig, row.memberUnitNameRaw),
        suggestions: [],
      };
    }
  }

  // 3. Match fuzzy para sugestões rápidas (1 clique)
  const targetNorm = normalizePersonKey(row.formattedMemberName);
  const targetTokens = getSignificantTokens(row.formattedMemberName);
  const scored: MemberCandidateSuggestion[] = [];

  for (const entry of index.entries) {
    const jac = jaccardSimilarity(targetTokens, entry.tokens);
    let score = jac;
    if (jac >= 0.5 || Math.abs(targetNorm.length - entry.normFull.length) <= 3) {
      const dist = levenshteinDistance(targetNorm, entry.normFull);
      if (dist <= 2) {
        score = Math.max(score, 0.92 - dist * 0.05);
      } else if (dist === 3 && targetNorm.length >= 12) {
        score = Math.max(score, 0.78);
      }
    }
    if (score >= 0.72) {
      scored.push({
        memberId: entry.member.id,
        fullName: entry.member.fullName,
        unitId: entry.member.unitId,
        unitName: entry.unitName,
        score: Number(score.toFixed(3)),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 3);
  return {
    status: top.length > 0 ? 'suggested' : 'not_found',
    suggestions: top,
  };
}

// ---------------------------------------------------------------------------
// Matching de Chamados (Canonicalização, Semântica, Posição e Redundâncias)
// ---------------------------------------------------------------------------

function normalizeTitleForMatching(title: string): string {
  let n = normText(title);
  // Remove gênero flexível
  n = n
    .replace(/\(a\)/g, '')
    .replace(/\(o\)/g, '')
    .replace(/\(as\)/g, '')
    .replace(/\(os\)/g, '')
    .replace(/\bprimeira\b/g, 'primeiro')
    .replace(/\bsegunda\b/g, 'segundo')
    .replace(/\bconselheira\b/g, 'conselheiro')
    .replace(/\bsecretaria\b/g, 'secretario')
    .replace(/\bprofessora\b/g, 'professor')
    .replace(/\bcoordenadora\b/g, 'coordenador')
    .replace(/\bdiretora\b/g, 'diretor')
    .replace(/\bconsultora\b/g, 'consultor')
    .replace(/\blideres\b/g, 'lider')
    .replace(/\bdeficiencias\b/g, 'deficiencia')
    .replace(/\bcomunicacoes\b/g, 'comunicacao')
    .replace(/\badjunta\b/g, 'adjunto')
    .replace(/\bmissionaria\b/g, 'missionario')
    .replace(/\balas?\b/g, 'ala')
    .replace(/\bdo ramo\b/g, 'da ala')
    .replace(/\bno ramo\b/g, 'na ala')
    .replace(/\bde ramo\b/g, 'de ala')
    .replace(/\bramo\b/g, 'ala')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return n;
}

function stripRedundantCallingSuffixes(normTitle: string): string {
  return normTitle
    .replace(/\s+(da|do|de|na|no)\s+presidencia\s+(da|do)\s+.*$/g, '')
    .replace(/\s+(da|do|de|na|no)\s+quorum\s+de\s+(elderes|sacerdotes|mestres|diaconos)$/g, '')
    .replace(/\s+(da|do|de|na|no)\s+classe\s+(das|dos)\s+.*$/g, '')
    .replace(/\s+(da|do|de)\s+sociedade\s+de\s+socorro$/g, '')
    .replace(/\s+(da|do|de)\s+sociedade\s+do\s+socorro$/g, '')
    .replace(/\s+(da|do|de)\s+escola\s+dominical$/g, '')
    .replace(/\s+(da|do|de)\s+primaria(\s+da\s+estaca)?$/g, '')
    .replace(/\s+(da|do|de|dos|das)\s+(rapazes|mocas)(\s+da\s+estaca)?$/g, '')
    .replace(/\s+(da|do)\s+estaca$/g, '')
    .replace(/\s+da\s+ala\s+[a-z0-9\s]+$/g, ' da ala')
    .replace(/\s+/g, ' ')
    .trim();
}

function translateEnglishCalling(cleanedTitle: string, scope: CallingsImportScope): string | null {
  const normalized = normText(cleanedTitle);
  for (const rule of ENGLISH_CALLING_TRANSLATIONS) {
    if (rule.match.test(normalized)) {
      return scope === 'stake' ? rule.stake : rule.unit;
    }
  }
  return null;
}

function mapSpreadsheetSectionToSystem(
  row: ParsedCallingRow,
  scope: CallingsImportScope
): {
  topic: string;
  subtopic?: string;
  isRedundantSection?: boolean;
  redundancyReason?: string;
  isDynamicClassSection?: boolean;
} {
  const sec = normText(row.rawSection);
  const sub = normText(row.rawSubSection);
  const titleNorm = normText(row.cleanedTitle);

  if (scope === 'stake') {
    if (sec === 'presidencia da estaca') {
      return {
        topic: 'Presidência da Estaca',
        subtopic: titleNorm.includes('secretari') ? 'Secretários' : undefined,
        isRedundantSection: true,
        redundancyReason:
          'A Presidência da Estaca e seus secretários são gerenciados em Gestão → Contas de Usuários e sincronizados automaticamente com a Liderança da Estaca.',
      };
    }
    if (sec === 'sumo conselho') {
      return {
        topic: 'Sumo Conselho',
        isRedundantSection: true,
        redundancyReason:
          'O Sumo Conselho é gerenciado em Gestão → Contas de Usuários e sincronizado automaticamente com a Liderança da Estaca.',
      };
    }
    if (sec === 'sociedade de socorro da estaca' || sec === 'sociedade de socorro') {
      return {
        topic: 'Sociedade de Socorro',
        subtopic:
          titleNorm.includes('secretari')
            ? 'Secretárias'
            : titleNorm.includes('armazenamento') || titleNorm.includes('atividade')
              ? 'Serviço'
              : row.rawSubSection || undefined,
      };
    }
    if (sec === 'rapazes da estaca') {
      return {
        topic: 'Rapazes da Estaca',
        subtopic: titleNorm.includes('secretari') ? 'Secretários' : undefined,
      };
    }
    if (sec === 'mocas da estaca') {
      return { topic: 'Moças da Estaca' };
    }
    if (sec === 'escola dominical da estaca' || sec === 'escola dominical') {
      return { topic: 'Escola Dominical' };
    }
    if (sec === 'primaria da estaca') {
      return { topic: 'Primária da Estaca' };
    }
    if (sec.includes('templo e historia da familia')) {
      return { topic: 'Templo e História da Família' };
    }
    if (sec === 'missionarios de servico da igreja') {
      return { topic: 'Missionários de Serviço da Igreja' };
    }
    if (sec === 'adultos solteiros') {
      return { topic: 'Adultos Solteiros' };
    }
    if (sec === 'jovens adultos solteiros') {
      return { topic: 'Jovens Adultos Solteiros' };
    }
    return {
      topic: formatCallingTitle(row.rawSection || 'Chamados Adicionais'),
      subtopic: row.rawSubSection ? formatCallingTitle(row.rawSubSection) : undefined,
    };
  }

  // Escopo UNIDADE (Ala / Ramo)
  if (sec === 'bispado' || sec === 'bispado e secretarios' || sec.startsWith('presidencia do ramo')) {
    return {
      topic: 'Bispado e Secretários',
      subtopic: titleNorm.includes('secretari') ? 'Secretários' : undefined,
    };
  }

  if (sec === 'quorum de elderes') {
    let subtopic: string | undefined = undefined;
    if (sub.includes('professor')) subtopic = 'Professores';
    else if (sub.includes('ministrar')) subtopic = 'Ministrar como o Salvador';
    else if (sub.includes('atividade')) subtopic = 'Atividades';
    else if (sub.includes('servico')) subtopic = 'Serviço';
    else if (sub.includes('presidencia')) subtopic = undefined;
    return { topic: 'Quórum de Élderes', subtopic };
  }

  if (sec === 'sociedade de socorro') {
    let subtopic: string | undefined = undefined;
    if (sub.includes('professor')) subtopic = 'Professoras';
    else if (sub.includes('ministrar')) subtopic = 'Ministrar como o Salvador';
    else if (sub.includes('atividade')) subtopic = 'Atividades';
    else if (sub.includes('servico')) subtopic = 'Serviço';
    else if (sub.includes('musica')) subtopic = 'Música';
    else if (sub.includes('presidencia')) subtopic = undefined;
    return { topic: 'Sociedade de Socorro', subtopic };
  }

  if (sec === 'quoruns do sacerdocio aaronico' || sec === 'rapazes') {
    if (sub.includes('presidencia do sacerdocio aaronico')) {
      return {
        topic: 'Bispado e Secretários',
        isRedundantSection: true,
        redundancyReason:
          'A Presidência do Sacerdócio Aarônico já é exercida pelo Bispado (omitida no sistema para evitar redundância).',
      };
    }
    if (sub.includes('sacerdotes')) {
      return { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Sacerdotes' };
    }
    if (sub.includes('mestres')) {
      return { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Mestres' };
    }
    if (sub.includes('diaconos')) {
      return { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Diáconos' };
    }
    if (sub.includes('adicionais')) {
      return {
        topic: 'Rapazes',
        subtopic: 'Chamados Adicionais dos Quóruns do Sacerdócio Aarônico',
      };
    }
    return { topic: 'Rapazes' };
  }

  if (sec === 'mocas') {
    if (sub.includes('presidencia das mocas')) return { topic: 'Moças', subtopic: 'Presidência das Moças' };
    if (sub.includes('guardias')) return { topic: 'Moças', subtopic: 'Guardiãs da Luz' };
    if (sub.includes('mensageiras')) return { topic: 'Moças', subtopic: 'Mensageiras da Esperança' };
    if (sub.includes('edificadoras')) return { topic: 'Moças', subtopic: 'Edificadoras da Fé' };
    if (sub.includes('outros')) return { topic: 'Moças', subtopic: 'Outros Chamados nas Moças' };
    return { topic: 'Moças', subtopic: row.rawSubSection ? formatCallingTitle(row.rawSubSection) : undefined };
  }

  if (sec === 'escola dominical') {
    if (!sub || sub.includes('presidencia')) return { topic: 'Escola Dominical' };
    if (sub.includes('nao designados')) {
      return { topic: 'Escola Dominical', subtopic: 'Professores Não Designados' };
    }
    if (sub.includes('centro de recursos')) {
      return { topic: 'Escola Dominical', subtopic: 'Centro de Recursos' };
    }
    return {
      topic: 'Escola Dominical',
      subtopic: formatCallingTitle(row.rawSubSection || ''),
      isDynamicClassSection: true,
    };
  }

  if (sec === 'primaria') {
    if (!sub || sub.includes('presidencia')) return { topic: 'Primária' };
    if (sub === 'musica') return { topic: 'Primária', subtopic: 'Música' };
    if (sub.includes('raios de sol')) return { topic: 'Primária', subtopic: 'Raios de Sol' };
    if (sub.includes('bercario')) return { topic: 'Primária', subtopic: 'Berçário' };
    if (sub.includes('nao designados')) return { topic: 'Primária', subtopic: 'Professores não Designados' };
    if (sub.includes('meninos')) return { topic: 'Primária', subtopic: 'Atividade da Primária - Meninos' };
    if (sub.includes('meninas')) return { topic: 'Primária', subtopic: 'Atividade da Primária - Meninas' };
    return {
      topic: 'Primária',
      subtopic: formatCallingTitle(row.rawSubSection || ''),
      isDynamicClassSection: true,
    };
  }

  if (sec === 'historia') {
    return { topic: 'História da Unidade' };
  }
  if (sec.includes('templo e historia da familia')) {
    return { topic: 'Templo e História da Família' };
  }

  const canon = canonicalizeUnitCallingTopicAndSubtopic(
    formatCallingTitle(row.rawSection),
    row.rawSubSection ? formatCallingTitle(row.rawSubSection) : undefined
  );
  return { topic: canon.organization, subtopic: canon.subtopic };
}

function getPositionalSlotType(normTitle: string): number | null {
  if (normTitle.includes('primeiro conselheiro') || normTitle.includes('primeiro assistente')) return 1;
  if (normTitle.includes('segundo conselheiro') || normTitle.includes('segundo assistente')) return 2;
  if (normTitle.startsWith('presidente')) return 0;
  if (normTitle.startsWith('secretario') && !normTitle.includes('assistente') && !normTitle.includes('adjunto') && !normTitle.includes('executivo') && !normTitle.includes('ministracao')) {
    return 3;
  }
  return null;
}

function getTitleMatchScore(
  queryTitle: string,
  candidate: UnitCalling,
  expectedTopic: string,
  expectedSubtopic: string | undefined,
  scope: CallingsImportScope
): { score: number; kind: CallingImportMatchKind } {
  const sameTopic = normText(candidate.organization) === normText(expectedTopic);
  const sameSub = normText(candidate.subtopic) === normText(expectedSubtopic);

  const translated = translateEnglishCalling(queryTitle, scope);
  const rawQueryNorm = normalizeTitleForMatching(queryTitle);
  const transNorm = translated ? normalizeTitleForMatching(translated) : '';
  const candNorm = normalizeTitleForMatching(candidate.title);
  const qStripped = stripRedundantCallingSuffixes(rawQueryNorm);
  const tStripped = transNorm ? stripRedundantCallingSuffixes(transNorm) : '';
  const cStripped = stripRedundantCallingSuffixes(candNorm);

  let base = 0;
  let kind: CallingImportMatchKind = 'none';

  if (rawQueryNorm && rawQueryNorm === candNorm) {
    base = 100;
    kind = 'exact';
  } else if (transNorm && transNorm === candNorm) {
    base = 96;
    kind = 'translated';
  } else if (qStripped && qStripped === cStripped) {
    base = 92;
    kind = 'normalized';
  } else if (tStripped && tStripped === cStripped) {
    base = 90;
    kind = 'translated';
  } else if (
    sameTopic &&
    sameSub &&
    qStripped.length >= 4 &&
    cStripped.length >= 4 &&
    (qStripped.startsWith(cStripped) || cStripped.startsWith(qStripped))
  ) {
    // Evita confundir "Secretário" com "Secretário Adjunto" ou "Coordenador" com "Coordenador Assistente"
    const isModifierMismatch =
      (qStripped.includes('assistente') !== cStripped.includes('assistente')) ||
      (qStripped.includes('adjunto') !== cStripped.includes('adjunto')) ||
      (qStripped.includes('executivo') !== cStripped.includes('executivo')) ||
      (qStripped.includes('financeiro') !== cStripped.includes('financeiro')) ||
      (qStripped.includes('registro') !== cStripped.includes('registro')) ||
      (qStripped.includes('ministracao') !== cStripped.includes('ministracao'));
    if (!isModifierMismatch) {
      base = 84;
      kind = 'normalized';
    }
  } else if (sameTopic && sameSub) {
    const qPos = getPositionalSlotType(rawQueryNorm);
    const cPos = getPositionalSlotType(candNorm);
    if (qPos !== null && cPos !== null && qPos === cPos) {
      base = 82;
      kind = 'positional';
    }
  }

  // Fallback por similaridade de tokens para sugestões
  if (base === 0) {
    const qTokens = (tStripped || qStripped).split(' ').filter((t) => t.length > 1 && !NAME_CONNECTORS.has(t));
    const cTokens = cStripped.split(' ').filter((t) => t.length > 1 && !NAME_CONNECTORS.has(t));
    const jac = jaccardSimilarity(qTokens, cTokens);
    if (jac >= 0.5) {
      base = Math.round(jac * 75);
      kind = 'normalized';
    }
  }

  if (base === 0) return { score: 0, kind: 'none' };

  if (sameTopic && sameSub) {
    return { score: base + 20, kind };
  }
  if (sameTopic) {
    return { score: base + 5, kind };
  }
  // Cross-topic (ex.: Chamados Adicionais na planilha -> tópico oficial no sistema)
  if (normText(expectedTopic) === 'chamados adicionais' && base >= 84) {
    return { score: base - 2, kind: 'cross_topic' };
  }
  return { score: Math.max(0, base - 20), kind: 'cross_topic' };
}

function getDynamicClassTargetHint(
  subtopicNorm: string
): string | undefined {
  if (subtopicNorm.includes('valorosos')) return 'Classe dos Valorosos';
  if (subtopicNorm.includes('ctr')) return 'Classe dos CTR';
  return undefined;
}

/**
 * Cruza os chamados interpretados da planilha com os chamados, membros e contas
 * já cadastrados no sistema (Unidade ou Estaca).
 */
export function analyzeCallingsImport(params: {
  parsed: ParsedCallingsSpreadsheet;
  scope: CallingsImportScope;
  unitId?: string;
  unitName?: string;
  existingCallings: UnitCalling[];
  members: Member[];
  units: Unit[];
  stakeAccounts?: UserAccount[];
}): CallingsImportAnalysis {
  const {
    parsed,
    scope,
    unitId,
    unitName,
    existingCallings,
    members,
    units,
    stakeAccounts = [],
  } = params;

  const memberIndex = buildMemberIndex(members, units);
  const usedCallingIds = new Set<string>();
  const primaryMatchedByKey = new Map<string, UnitCalling>();

  const stakeTopicsSet = new Set<string>();
  const stakeSubtopicsMap: Record<string, string[]> = {};
  if (scope === 'stake') {
    for (const tpl of OFFICIAL_STAKE_CALLING_TEMPLATES) {
      stakeTopicsSet.add(tpl.topic);
      if (tpl.subtopic) {
        const list = stakeSubtopicsMap[tpl.topic] || [];
        if (!list.some((s) => normText(s) === normText(tpl.subtopic))) list.push(tpl.subtopic);
        stakeSubtopicsMap[tpl.topic] = list;
      }
    }
    for (const c of existingCallings) {
      if (c.organization) stakeTopicsSet.add(c.organization);
      if (c.organization && c.subtopic) {
        const list = stakeSubtopicsMap[c.organization] || [];
        if (!list.some((s) => normText(s) === normText(c.subtopic))) list.push(c.subtopic);
        stakeSubtopicsMap[c.organization] = list;
      }
    }
  }

  const availableTopics =
    scope === 'stake'
      ? Array.from(stakeTopicsSet)
      : getAvailableTopics(existingCallings, { excludeSumo: true });

  const subtopicsByTopic: Record<string, string[]> =
    scope === 'stake' ? stakeSubtopicsMap : {};
  if (scope === 'unit') {
    for (const t of availableTopics) {
      subtopicsByTopic[t] = getAvailableSubtopicsForTopic(t, existingCallings);
    }
  }

  // Índice rápido de contas da Estaca para comparar Presidência/Sumo
  const stakeAccountByMemberId = new Set<string>();
  const stakeAccountByNormName = new Set<string>();
  for (const acc of stakeAccounts) {
    if (acc.accessArea === 'estaca' && acc.status !== 'inactive') {
      if (acc.memberId) stakeAccountByMemberId.add(acc.memberId);
      if (acc.memberName) stakeAccountByNormName.add(normalizePersonKey(acc.memberName));
    }
  }

  const items: AnalyzedCallingRow[] = [];

  for (const row of parsed.rows) {
    const mapped = mapSpreadsheetSectionToSystem(row, scope);
    const translatedTitle = translateEnglishCalling(row.cleanedTitle, scope);
    const effectiveDisplayTitle = formatCallingTitle(translatedTitle || row.cleanedTitle);
    const memberRes = matchCallingMember(row, memberIndex);

    const matchedMemberId = memberRes.matched?.member.id;
    const matchedMemberName = memberRes.matched?.member.fullName || row.formattedMemberName || undefined;
    const matchedMemberUnitId = memberRes.matched?.member.unitId;
    const matchedMemberUnitName = memberRes.matched?.unitName || row.memberUnitNameRaw || undefined;

    // 1. Seções redundantes / gerenciadas em Contas de Usuários
    if (mapped.isRedundantSection) {
      const alreadyInStakeAccounts =
        scope === 'stake' &&
        Boolean(
          (matchedMemberId && stakeAccountByMemberId.has(matchedMemberId)) ||
            (matchedMemberName && stakeAccountByNormName.has(normalizePersonKey(matchedMemberName)))
        );

      items.push({
        ...row,
        category: 'redundant',
        matchKind: 'none',
        comparisonStatus: 'redundant_ignored',
        suggestedAction: 'ignore',
        redundancyReason: alreadyInStakeAccounts
          ? `${mapped.redundancyReason} (Este líder já está cadastrado em Contas de Usuários.)`
          : mapped.redundancyReason,
        effectiveIsCustom: false,
        suggestedTopic: mapped.topic,
        suggestedSubtopic: mapped.subtopic,
        suggestedTitle: effectiveDisplayTitle,
        memberMatchStatus: memberRes.status,
        matchedMemberId,
        matchedMemberName,
        matchedMemberUnitId,
        matchedMemberUnitName,
        memberSuggestions: memberRes.suggestions,
        callingSuggestions: [],
      });
      continue;
    }

    // 2. Pontua todos os chamados existentes para match & sugestões
    const candidatePool = existingCallings.filter(
      (c) =>
        scope === 'stake'
          ? c.organization !== 'Presidência da Estaca' && c.organization !== 'Sumo Conselho'
          : normText(c.organization) !== 'membros do sumo'
    );

    const scoredCandidates: Array<{ calling: UnitCalling; score: number; kind: CallingImportMatchKind }> = [];
    for (const cand of candidatePool) {
      const { score, kind } = getTitleMatchScore(
        row.cleanedTitle,
        cand,
        mapped.topic,
        mapped.subtopic,
        scope
      );
      if (score >= 45) {
        scoredCandidates.push({ calling: cand, score, kind });
      }
    }

    // Para turmas dinâmicas da Escola Dominical e Primária, só casa automaticamente se o subtópico bater!
    let bestMatch: { calling: UnitCalling; score: number; kind: CallingImportMatchKind } | null = null;
    let isDynamicMissingClass = false;

    if (mapped.isDynamicClassSection) {
      const exactSubCandidates = scoredCandidates.filter(
        (s) =>
          normText(s.calling.organization) === normText(mapped.topic) &&
          normText(s.calling.subtopic) === normText(mapped.subtopic) &&
          s.score >= 90
      );
      if (exactSubCandidates.length > 0) {
        // Prefere chamado já preenchido com o mesmo membro (idempotente), depois vago não usado
        exactSubCandidates.sort((a, b) => {
          const aSame = matchedMemberId && a.calling.memberId === matchedMemberId ? 0 : 1;
          const bSame = matchedMemberId && b.calling.memberId === matchedMemberId ? 0 : 1;
          if (aSame !== bSame) return aSame - bSame;
          const aUnused = !usedCallingIds.has(a.calling.id) ? 0 : 1;
          const bUnused = !usedCallingIds.has(b.calling.id) ? 0 : 1;
          if (aUnused !== bUnused) return aUnused - bUnused;
          return b.score - a.score;
        });
        bestMatch = exactSubCandidates[0];
      } else {
        isDynamicMissingClass = true;
      }
    } else {
      const strong = scoredCandidates.filter((s) => s.score >= 82);
      if (strong.length > 0) {
        strong.sort((a, b) => {
          // 1º: mesmo membro já vinculado (idempotência)
          const aSameMember =
            !row.isVacant &&
            ((matchedMemberId && a.calling.memberId === matchedMemberId) ||
              (matchedMemberName &&
                a.calling.memberName &&
                normalizePersonKey(a.calling.memberName) === normalizePersonKey(matchedMemberName)))
              ? 0
              : 1;
          const bSameMember =
            !row.isVacant &&
            ((matchedMemberId && b.calling.memberId === matchedMemberId) ||
              (matchedMemberName &&
                b.calling.memberName &&
                normalizePersonKey(b.calling.memberName) === normalizePersonKey(matchedMemberName)))
              ? 0
              : 1;
          if (aSameMember !== bSameMember) return aSameMember - bSameMember;
          // 2º: score maior
          if (Math.abs(a.score - b.score) >= 5) return b.score - a.score;
          // 3º: chamado ainda não consumido nesta importação
          const aUnused = !usedCallingIds.has(a.calling.id) ? 0 : 1;
          const bUnused = !usedCallingIds.has(b.calling.id) ? 0 : 1;
          if (aUnused !== bUnused) return aUnused - bUnused;
          // 4º: chamado oficial fixo antes de personalizado
          const aOfficial = !a.calling.isCustom ? 0 : 1;
          const bOfficial = !b.calling.isCustom ? 0 : 1;
          if (aOfficial !== bOfficial) return aOfficial - bOfficial;
          return b.score - a.score;
        });
        bestMatch = strong[0];
      }
    }

    const topSuggestions: CallingCandidateSuggestion[] = scoredCandidates
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((s) => ({
        callingId: s.calling.id,
        topic: s.calling.organization,
        subtopic: s.calling.subtopic,
        title: s.calling.title,
        currentMemberName: s.calling.memberName,
        isCustom: Boolean(s.calling.isCustom),
        score: s.score,
      }));

    // 3. Caso: turma dinâmica de Escola Dominical ou Primária ainda não criada
    if (isDynamicMissingClass) {
      const hintSub = getDynamicClassTargetHint(normText(mapped.subtopic));
      if (hintSub) {
        const hintCalling = candidatePool.find(
          (c) =>
            normText(c.organization) === normText(mapped.topic) &&
            normText(c.subtopic) === normText(hintSub)
        );
        if (hintCalling && !topSuggestions.some((s) => s.callingId === hintCalling.id)) {
          topSuggestions.unshift({
            callingId: hintCalling.id,
            topic: hintCalling.organization,
            subtopic: hintCalling.subtopic,
            title: hintCalling.title,
            currentMemberName: hintCalling.memberName,
            isCustom: Boolean(hintCalling.isCustom),
            score: 88,
          });
        }
      }

      items.push({
        ...row,
        category: 'dynamic_class',
        matchKind: 'none',
        comparisonStatus: 'new_custom',
        suggestedAction: row.isVacant ? 'ignore' : 'create_custom',
        effectiveIsCustom: true,
        suggestedTopic: mapped.topic,
        suggestedSubtopic: mapped.subtopic,
        suggestedTitle: effectiveDisplayTitle,
        suggestedDesignation: row.classAgeLabel || undefined,
        memberMatchStatus: memberRes.status,
        matchedMemberId,
        matchedMemberName,
        matchedMemberUnitId,
        matchedMemberUnitName,
        memberSuggestions: memberRes.suggestions,
        callingSuggestions: topSuggestions.slice(0, 5),
      });
      continue;
    }

    // 4. Caso: encontrou um chamado correspondente no sistema
    if (bestMatch) {
      const matched = bestMatch.calling;
      const systemIsCustom = Boolean(matched.isCustom);
      const customPrecedenceNote =
        row.spreadsheetMarkedCustom && !systemIsCustom
          ? 'Marcado como personalizado na planilha, mas mantido como Oficial conforme o sistema.'
          : !row.spreadsheetMarkedCustom && systemIsCustom
            ? 'Sem marcação de personalizado na planilha, mas mantido como Personalizado conforme o sistema.'
            : undefined;

      // Verifica se é Presidente do Quórum de Sacerdotes (espelho do Bispo)
      if (matched.sameAsBispo) {
        usedCallingIds.add(matched.id);
        items.push({
          ...row,
          category: 'matched',
          matchKind: 'same_as_bispo',
          comparisonStatus: 'unchanged',
          suggestedAction: 'ignore',
          redundancyReason: 'Sincronizado automaticamente com o Bispo / Presidente do Ramo.',
          effectiveIsCustom: false,
          customPrecedenceNote,
          matchedCallingId: matched.id,
          matchedCallingTitle: matched.title,
          matchedCallingCurrentMember: matched.memberName,
          matchedCallingCurrentDate: matched.dateAssigned,
          matchedCallingIsCustom: systemIsCustom,
          suggestedTopic: matched.organization,
          suggestedSubtopic: matched.subtopic,
          suggestedTitle: matched.title,
          memberMatchStatus: memberRes.status,
          matchedMemberId,
          matchedMemberName,
          matchedMemberUnitId,
          matchedMemberUnitName,
          memberSuggestions: memberRes.suggestions,
          callingSuggestions: topSuggestions,
        });
        continue;
      }

      // Verifica se a vaga já foi consumida nesta importação (múltiplas pessoas no mesmo chamado)
      if (usedCallingIds.has(matched.id)) {
        if (row.isVacant) {
          // Vaga em aberto adicional de um chamado que já tem slot no sistema: ignora silenciosamente
          items.push({
            ...row,
            category: 'redundant',
            matchKind: 'extra_slot',
            comparisonStatus: 'redundant_ignored',
            suggestedAction: 'ignore',
            redundancyReason: 'Vaga em aberto duplicada de um chamado já representado no sistema.',
            effectiveIsCustom: systemIsCustom,
            matchedCallingId: matched.id,
            matchedCallingTitle: matched.title,
            suggestedTopic: matched.organization,
            suggestedSubtopic: matched.subtopic,
            suggestedTitle: matched.title,
            memberMatchStatus: 'vacant',
            memberSuggestions: [],
            callingSuggestions: topSuggestions,
          });
        } else {
          const primaryKey = `${normText(matched.organization)}:::${normText(matched.subtopic)}:::${normText(matched.title)}`;
          const primary = primaryMatchedByKey.get(primaryKey) || matched;
          items.push({
            ...row,
            category: 'matched',
            matchKind: 'extra_slot',
            comparisonStatus: 'extra_slot',
            suggestedAction: 'create_custom',
            effectiveIsCustom: true,
            matchedCallingId: primary.id,
            matchedCallingTitle: matched.title,
            matchedCallingIsCustom: systemIsCustom,
            suggestedTopic: matched.organization,
            suggestedSubtopic: matched.subtopic,
            suggestedTitle: matched.title,
            suggestedDesignation: row.classAgeLabel || matched.designation,
            memberMatchStatus: memberRes.status,
            matchedMemberId,
            matchedMemberName,
            matchedMemberUnitId,
            matchedMemberUnitName,
            memberSuggestions: memberRes.suggestions,
            callingSuggestions: topSuggestions,
          });
        }
        continue;
      }

      // Vaga principal consumida
      usedCallingIds.add(matched.id);
      const primaryKey = `${normText(matched.organization)}:::${normText(matched.subtopic)}:::${normText(matched.title)}`;
      if (!primaryMatchedByKey.has(primaryKey)) {
        primaryMatchedByKey.set(primaryKey, matched);
      }

      let comparisonStatus: CallingComparisonStatus = 'unchanged';
      const hadMember = Boolean(matched.memberName?.trim());
      if (row.isVacant) {
        comparisonStatus = hadMember ? 'vacant_cleared' : 'vacant_kept';
      } else {
        const samePerson =
          (matchedMemberId && matched.memberId === matchedMemberId) ||
          (matchedMemberName &&
            matched.memberName &&
            normalizePersonKey(matched.memberName) === normalizePersonKey(matchedMemberName));
        if (!hadMember) {
          comparisonStatus = 'new_assignment';
        } else if (!samePerson) {
          comparisonStatus = 'updated_member';
        } else if ((row.dateAssigned || '') !== (matched.dateAssigned || '')) {
          comparisonStatus = 'updated_date';
        } else {
          comparisonStatus = 'unchanged';
        }
      }

      const defaultAction: CallingImportAction =
        row.isVacant && comparisonStatus === 'vacant_kept'
          ? 'ignore'
          : row.isVacant && comparisonStatus === 'vacant_cleared'
            ? 'ignore'
            : comparisonStatus === 'unchanged'
              ? 'ignore'
              : 'apply';

      items.push({
        ...row,
        category: 'matched',
        matchKind: bestMatch.kind,
        comparisonStatus,
        suggestedAction: defaultAction,
        effectiveIsCustom: systemIsCustom,
        customPrecedenceNote,
        matchedCallingId: matched.id,
        matchedCallingTitle: matched.title,
        matchedCallingCurrentMember: matched.memberName,
        matchedCallingCurrentDate: matched.dateAssigned,
        matchedCallingIsCustom: systemIsCustom,
        suggestedTopic: matched.organization,
        suggestedSubtopic: matched.subtopic,
        suggestedTitle: matched.title,
        suggestedDesignation: row.classAgeLabel || matched.designation,
        memberMatchStatus: memberRes.status,
        matchedMemberId,
        matchedMemberName,
        matchedMemberUnitId,
        matchedMemberUnitName,
        memberSuggestions: memberRes.suggestions,
        callingSuggestions: topSuggestions,
      });
      continue;
    }

    // 5. Caso: chamado não encontrado no sistema
    const fallbackTopic = availableTopics.includes(mapped.topic)
      ? mapped.topic
      : mapped.topic;

    items.push({
      ...row,
      category: 'unmatched',
      matchKind: 'none',
      comparisonStatus: 'new_custom',
      suggestedAction: row.isVacant ? 'ignore' : 'create_custom',
      effectiveIsCustom: true,
      suggestedTopic: fallbackTopic,
      suggestedSubtopic: mapped.subtopic,
      suggestedTitle: effectiveDisplayTitle,
      suggestedDesignation: row.classAgeLabel || undefined,
      memberMatchStatus: memberRes.status,
      matchedMemberId,
      matchedMemberName,
      matchedMemberUnitId,
      matchedMemberUnitName,
      memberSuggestions: memberRes.suggestions,
      callingSuggestions: topSuggestions,
    });
  }

  const summary: CallingsImportSummary = {
    totalParsed: items.length,
    filledRows: items.filter((i) => !i.isVacant).length,
    vacantRows: items.filter((i) => i.isVacant).length,
    matchedCount: items.filter((i) => i.category === 'matched' && i.matchKind !== 'extra_slot').length,
    extraSlotCount: items.filter((i) => i.matchKind === 'extra_slot' && !i.isVacant).length,
    dynamicClassCount: items.filter((i) => i.category === 'dynamic_class').length,
    unmatchedCount: items.filter((i) => i.category === 'unmatched').length,
    redundantCount: items.filter((i) => i.category === 'redundant').length,
    membersExactCount: items.filter((i) => i.memberMatchStatus === 'exact').length,
    membersSuggestedCount: items.filter((i) => i.memberMatchStatus === 'suggested').length,
    membersNotFoundCount: items.filter((i) => i.memberMatchStatus === 'not_found').length,
    withDateCount: items.filter((i) => Boolean(i.dateAssigned)).length,
  };

  return {
    scope,
    unitId,
    unitName,
    detectedScope: parsed.detectedScope,
    warnings: parsed.warnings,
    summary,
    items,
    availableTopics,
    subtopicsByTopic,
  };
}

/**
 * Converte a análise + decisões editadas pelo líder em operações estruturadas
 * para envio ao servidor ou aplicação direta no `db` local.
 */
export function buildCallingsImportApplyItems(
  analysis: CallingsImportAnalysis,
  decisionsByRowKey: Record<string, CallingImportDecision>
): CallingImportApplyItem[] {
  const applyItems: CallingImportApplyItem[] = [];

  for (const item of analysis.items) {
    const decision = decisionsByRowKey[item.rowKey];
    const action: CallingImportAction = decision?.action ?? item.suggestedAction;
    if (action === 'ignore') continue;

    const finalMemberId = decision?.memberId !== undefined ? decision.memberId : item.matchedMemberId;
    const rawMemberName = decision?.memberName !== undefined ? decision.memberName : item.matchedMemberName;
    const finalMemberName = rawMemberName ? formatBrazilianPersonName(rawMemberName) : undefined;
    const finalMemberUnitId =
      decision?.memberUnitId !== undefined ? decision.memberUnitId : item.matchedMemberUnitId;
    const finalMemberUnitName =
      decision?.memberUnitName !== undefined ? decision.memberUnitName : item.matchedMemberUnitName;
    const finalDate =
      decision?.dateAssigned !== undefined ? decision.dateAssigned : item.dateAssigned;

    if ((action === 'apply' || action === 'link_existing') && (decision?.targetCallingId || item.matchedCallingId)) {
      const targetId = decision?.targetCallingId || item.matchedCallingId!;
      applyItems.push({
        mode: 'update_existing',
        targetCallingId: targetId,
        organization: formatCallingTitle(decision?.topic || item.suggestedTopic),
        subtopic: decision?.subtopic !== undefined
          ? (decision.subtopic.trim() ? formatCallingTitle(decision.subtopic) : undefined)
          : item.suggestedSubtopic,
        title: formatCallingTitle(decision?.title || item.suggestedTitle),
        memberId: finalMemberName ? finalMemberId : undefined,
        memberName: finalMemberName,
        memberUnitId: finalMemberName ? finalMemberUnitId : undefined,
        memberUnitName: finalMemberName ? finalMemberUnitName : undefined,
        dateAssigned: finalMemberName ? (finalDate || null) : null,
        designation: decision?.designation !== undefined ? decision.designation : item.suggestedDesignation,
        isCustom: item.effectiveIsCustom,
      });
      continue;
    }

    if (action === 'create_custom') {
      const topic = formatCallingTitle(decision?.topic || item.suggestedTopic || 'Chamados Adicionais');
      const subRaw = decision?.subtopic !== undefined ? decision.subtopic : item.suggestedSubtopic;
      const subtopic = subRaw && subRaw.trim() ? formatCallingTitle(subRaw) : undefined;
      const title = formatCallingTitle(decision?.title || item.suggestedTitle);
      if (!title) continue;

      applyItems.push({
        mode: 'create_new',
        organization: topic,
        subtopic,
        title,
        memberId: finalMemberName ? finalMemberId : undefined,
        memberName: finalMemberName,
        memberUnitId: finalMemberName ? finalMemberUnitId : undefined,
        memberUnitName: finalMemberName ? finalMemberUnitName : undefined,
        dateAssigned: finalMemberName ? (finalDate || null) : null,
        designation: decision?.designation !== undefined ? decision.designation : item.suggestedDesignation,
        isCustom: true,
        insertBelowCallingId: item.matchKind === 'extra_slot' ? item.matchedCallingId : undefined,
      });
    }
  }

  return applyItems;
}

/**
 * Aplica de forma pura e idempotente uma lista de `CallingImportApplyItem` sobre
 * a lista atual de chamados (Unidade ou Estaca), preservando registros não listados
 * e reconciliando `isCustom` de chamados oficiais fixos.
 */
export function buildCallingsImportMutations(params: {
  scope: CallingsImportScope;
  targetUnitOrStakeId: string;
  existingCallings: UnitCalling[];
  applyItems: CallingImportApplyItem[];
  nowIso?: string;
  idFactory?: () => string;
}): {
  nextCallings: UnitCalling[];
  updatedCount: number;
  createdCount: number;
} {
  const {
    scope,
    targetUnitOrStakeId,
    existingCallings,
    applyItems,
    nowIso = new Date().toISOString(),
    idFactory = () => `imp_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
  } = params;

  let working = existingCallings.map((c) => ({ ...c }));
  let updatedCount = 0;
  let createdCount = 0;

  for (const item of applyItems) {
    if (item.mode === 'update_existing' && item.targetCallingId) {
      const idx = working.findIndex((c) => c.id === item.targetCallingId);
      if (idx >= 0) {
        const current = working[idx];
        working[idx] = {
          ...current,
          memberId: item.memberName ? item.memberId : undefined,
          memberName: item.memberName,
          memberUnitId: item.memberName ? item.memberUnitId : undefined,
          memberUnitName: item.memberName ? item.memberUnitName : undefined,
          dateAssigned: item.memberName ? (item.dateAssigned || undefined) : undefined,
          designation: item.designation !== undefined ? item.designation : current.designation,
          // Preserva isCustom do chamado existente (regra de precedência do sistema)
          isCustom: Boolean(current.isCustom),
          updatedAt: nowIso,
        };
        updatedCount++;
        continue;
      }
    }

    // Idempotência para create_new: se já existe exatamente mesmo tópico/subtópico/título/membro, apenas atualiza data/designação
    const dupIdx = working.findIndex(
      (c) =>
        normText(c.organization) === normText(item.organization) &&
        normText(c.subtopic) === normText(item.subtopic) &&
        normText(c.title) === normText(item.title) &&
        Boolean(item.memberName) &&
        ((item.memberId && c.memberId === item.memberId) ||
          (c.memberName && normalizePersonKey(c.memberName) === normalizePersonKey(item.memberName!)))
    );
    if (dupIdx >= 0) {
      working[dupIdx] = {
        ...working[dupIdx],
        dateAssigned: item.dateAssigned || working[dupIdx].dateAssigned,
        designation: item.designation || working[dupIdx].designation,
        updatedAt: nowIso,
      };
      updatedCount++;
      continue;
    }

    const { targetOrder, updatedCallings } = calculateCallingOrder(
      working,
      item.organization,
      item.subtopic,
      item.insertBelowCallingId
    );
    working = updatedCallings;

    const newCalling: UnitCalling = {
      id: idFactory(),
      unitId: targetUnitOrStakeId,
      organization: item.organization,
      subtopic: item.subtopic,
      title: item.title,
      memberId: item.memberName ? item.memberId : undefined,
      memberName: item.memberName,
      memberUnitId: item.memberName ? item.memberUnitId : undefined,
      memberUnitName: item.memberName ? item.memberUnitName : undefined,
      dateAssigned: item.memberName ? (item.dateAssigned || undefined) : undefined,
      designation: item.designation,
      order: targetOrder,
      isCustom: true,
      sameAsBispo: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    working.push(newCalling);
    createdCount++;
  }

  const reconciled =
    scope === 'stake'
      ? reconcileOfficialStakeCallingsFlags(working).callings
      : reconcileOfficialUnitCallingsFlags(working).callings;

  return {
    nextCallings: reconciled,
    updatedCount,
    createdCount,
  };
}
