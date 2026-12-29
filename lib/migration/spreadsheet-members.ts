import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { formatBrazilianPersonName } from '@/lib/utils/name-formatting';
import { isFakeOrPlaceholderPhone } from '@/lib/utils/phone';

export const MAX_SPREADSHEET_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_SPREADSHEET_ROWS = 5000;

export const VALID_BRAZIL_DDDS = new Set([
  // SP
  '11', '12', '13', '14', '15', '16', '17', '18', '19',
  // RJ / ES
  '21', '22', '24', '27', '28',
  // MG
  '31', '32', '33', '34', '35', '37', '38',
  // PR / SC
  '41', '42', '43', '44', '45', '46', '47', '48', '49',
  // RS
  '51', '53', '54', '55',
  // DF / GO / TO / MT / MS / AC / RO
  '61', '62', '63', '64', '65', '66', '67', '68', '69',
  // BA / SE
  '71', '73', '74', '75', '77', '79',
  // PE / AL / PB / RN / CE / PI
  '81', '82', '83', '84', '85', '86', '87', '88', '89',
  // PA / AP / AM / RR / MA
  '91', '92', '93', '94', '95', '96', '97', '98', '99',
]);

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

export type PhoneNormalizationStatus =
  | 'empty'
  | 'valid_mobile'
  | 'valid_landline'
  | 'valid_other_ddd_mobile'
  | 'valid_other_ddd_landline'
  | 'normalized_added_ddd_and_9'
  | 'normalized_added_ddd_mobile'
  | 'normalized_added_ddd_landline'
  | 'normalized_added_9'
  | 'discarded_suspect_other_ddd_10_digit'
  | 'discarded_invalid';

export interface NormalizedPhoneResult {
  status: PhoneNormalizationStatus;
  phone: string | null;
  reason: string | null;
}

export interface ParsedBirthDateResult {
  ok: true;
  birthDate: string | null;
  birthDay: number | null;
  birthMonth: number | null;
  birthYear: number | null;
}

export interface NormalizedSpreadsheetMember {
  sourceRow: number;
  legacyId: string;
  fullName: string;
  gender: 'M' | 'F';
  birthDate: string | null;
  birthDay: number | null;
  birthMonth: number | null;
  birthYear: number | null;
  ageRange: string | null;
  attendanceGroup: string | null;
  adultOrganizationManual: 'elders_quorum' | 'relief_society' | null;
  phone: string | null;
  phoneStatus: PhoneNormalizationStatus;
}

export interface SpreadsheetImportIssue {
  row: number;
  field: 'name' | 'gender' | 'birth_date' | 'phone' | 'duplicate';
  code: string;
  detail: string;
}

export interface SpreadsheetImportSummary {
  totalRowsRead: number;
  emptyRowsSkipped: number;
  validMembers: number;
  invalidRowsSkipped: number;
  duplicatesInFile: number;
  withFullBirthDate: number;
  withYearlessBirthDate: number;
  withoutBirthDate: number;
  classifiedAsAdultFallback: number;
  phones: Record<PhoneNormalizationStatus, number>;
}

export interface ParsedMembersSpreadsheet {
  unitName: string;
  unitSlug: string;
  defaultDdd: string;
  classifyYearlessAsAdult: boolean;
  members: NormalizedSpreadsheetMember[];
  summary: SpreadsheetImportSummary;
  issues: SpreadsheetImportIssue[];
}

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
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
          part && typeof part === 'object' && 'text' in part ? String((part as { text: unknown }).text ?? '') : ''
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

export function normalizeUnitSlugForLegacyId(unitName: string): string {
  const slug = stripAccents(unitName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'unidade';
}

export function normalizeSpreadsheetMemberName(
  raw: unknown
): { ok: true; fullName: string } | { ok: false; error: string } {
  const cleaned = toCleanText(raw);
  if (!cleaned) {
    return { ok: false, error: 'Nome vazio.' };
  }

  let reordered = cleaned;
  const commaIdx = cleaned.indexOf(',');
  if (commaIdx > 0) {
    const surname = cleaned.slice(0, commaIdx).trim();
    const givenNames = cleaned.slice(commaIdx + 1).trim();
    if (surname && givenNames) {
      reordered = `${givenNames} ${surname}`;
    } else {
      reordered = givenNames || surname;
    }
  }

  const formatted = formatBrazilianPersonName(reordered);
  if (!formatted || formatted.length < 2) {
    return { ok: false, error: 'Nome inválido ou curto demais.' };
  }

  return { ok: true, fullName: formatted };
}

export function normalizeSpreadsheetGender(
  raw: unknown
): { ok: true; gender: 'M' | 'F' } | { ok: false; error: string } {
  const cleaned = stripAccents(toCleanText(raw)).toUpperCase();
  if (!cleaned) {
    return { ok: false, error: 'Sexo vazio.' };
  }
  if (
    cleaned === 'M' ||
    cleaned === 'MASC' ||
    cleaned === 'MASCULINO' ||
    cleaned === 'MALE' ||
    cleaned === 'HOMEM'
  ) {
    return { ok: true, gender: 'M' };
  }
  if (
    cleaned === 'F' ||
    cleaned === 'FEM' ||
    cleaned === 'FEMININO' ||
    cleaned === 'FEMALE' ||
    cleaned === 'MULHER'
  ) {
    return { ok: true, gender: 'F' };
  }
  return { ok: false, error: 'Sexo inválido (esperado M ou F).' };
}

function isValidCalendarDate(day: number, month: number, year: number | null): boolean {
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  if (!Number.isInteger(day) || day < 1 || day > 31) return false;
  // Quando sem ano, usa ano bissexto 2000 para aceitar 29/02.
  const checkYear = year ?? 2000;
  const d = new Date(Date.UTC(checkYear, month - 1, day));
  return (
    d.getUTCFullYear() === checkYear &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseMonthToken(token: string): number | null {
  const normalized = stripAccents(token).toLowerCase().replace(/\.$/, '');
  return MONTH_NAME_MAP[normalized] ?? null;
}

function buildValidatedBirthResult(
  day: number,
  month: number,
  year: number | null,
  referenceYear: number
): ParsedBirthDateResult | { ok: false; error: string } {
  if (year !== null && (year < 1900 || year > referenceYear)) {
    return { ok: false, error: 'Ano de nascimento fora do intervalo válido.' };
  }
  if (!isValidCalendarDate(day, month, year)) {
    return { ok: false, error: 'Data de nascimento inexistente no calendário.' };
  }
  return {
    ok: true,
    birthDate: year !== null ? formatIsoDate(year, month, day) : null,
    birthDay: day,
    birthMonth: month,
    birthYear: year,
  };
}

export function parseSpreadsheetBirthDate(
  raw: unknown,
  referenceYear: number = new Date().getUTCFullYear()
): ParsedBirthDateResult | { ok: false; error: string } {
  const unwrapped = unwrapCellValue(raw);

  if (unwrapped instanceof Date && !Number.isNaN(unwrapped.getTime())) {
    const rawYear = unwrapped.getUTCFullYear();
    const month = unwrapped.getUTCMonth() + 1;
    const day = unwrapped.getUTCDate();
    const year = rawYear < 1901 ? null : rawYear;
    return buildValidatedBirthResult(day, month, year, referenceYear);
  }

  if (typeof unwrapped === 'number' && Number.isFinite(unwrapped)) {
    if (unwrapped < 1 || unwrapped > 100000) {
      return { ok: false, error: 'Número serial de data inválido.' };
    }
    const utcMs = Date.UTC(1899, 11, 30) + Math.trunc(unwrapped) * 86_400_000;
    const dt = new Date(utcMs);
    const rawYear = dt.getUTCFullYear();
    const month = dt.getUTCMonth() + 1;
    const day = dt.getUTCDate();
    const year = rawYear < 1901 ? null : rawYear;
    return buildValidatedBirthResult(day, month, year, referenceYear);
  }

  const text = toCleanText(unwrapped);
  if (!text || text === '-' || text === '—' || text.toUpperCase() === 'N/A') {
    return { ok: true, birthDate: null, birthDay: null, birthMonth: null, birthYear: null };
  }

  // ISO: YYYY-MM-DD
  let m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (m) {
    return buildValidatedBirthResult(Number(m[3]), Number(m[2]), Number(m[1]), referenceYear);
  }

  // Completa: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) {
    return buildValidatedBirthResult(Number(m[1]), Number(m[2]), Number(m[3]), referenceYear);
  }

  // Sem ano: DD/MM, DD-MM, DD.MM
  m = text.match(/^(\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    return buildValidatedBirthResult(Number(m[1]), Number(m[2]), null, referenceYear);
  }

  // Completa textual: "18 jan 2013", "18 de jan de 2013", "18-jan-2013", "18/jan/2013"
  m = text.match(/^(\d{1,2})(?:\s+de\s+|[\s\-/]+)([A-Za-zÀ-ÿ.]+)(?:\s+de\s+|[\s\-/,]+)(\d{4})$/i);
  if (m) {
    const month = parseMonthToken(m[2]);
    if (month !== null) {
      return buildValidatedBirthResult(Number(m[1]), month, Number(m[3]), referenceYear);
    }
  }

  // Sem ano textual: "18 jan", "18-jan", "18/jan", "18 de janeiro"
  m = text.match(/^(\d{1,2})(?:\s+de\s+|[\s\-/]+)([A-Za-zÀ-ÿ.]+)$/i);
  if (m) {
    const month = parseMonthToken(m[2]);
    if (month !== null) {
      return buildValidatedBirthResult(Number(m[1]), month, null, referenceYear);
    }
  }

  // Inglês: "Jan 18, 2013" ou "Jan 18 2013"
  m = text.match(/^([A-Za-zÀ-ÿ.]+)[\s\-/]+(\d{1,2})(?:,?\s+|[\s\-/]+)(\d{4})$/i);
  if (m) {
    const month = parseMonthToken(m[1]);
    if (month !== null) {
      return buildValidatedBirthResult(Number(m[2]), month, Number(m[3]), referenceYear);
    }
  }

  // Inglês sem ano: "Jan 18"
  m = text.match(/^([A-Za-zÀ-ÿ.]+)[\s\-/]+(\d{1,2})$/i);
  if (m) {
    const month = parseMonthToken(m[1]);
    if (month !== null) {
      return buildValidatedBirthResult(Number(m[2]), month, null, referenceYear);
    }
  }

  return { ok: false, error: 'Formato de data de nascimento não reconhecido.' };
}

export function resolveImportedAdultClassification(
  gender: 'M' | 'F',
  birthYear: number | null,
  classifyYearlessAsAdult = true
): {
  attendanceGroup: string | null;
  adultOrganizationManual: 'elders_quorum' | 'relief_society' | null;
  ageRange: string | null;
} {
  if (birthYear === null && classifyYearlessAsAdult) {
    return gender === 'M'
      ? {
          attendanceGroup: 'Quórum de élderes',
          adultOrganizationManual: 'elders_quorum',
          ageRange: 'Adulto',
        }
      : {
          attendanceGroup: 'Sociedade de Socorro',
          adultOrganizationManual: 'relief_society',
          ageRange: 'Adulto',
        };
  }
  return {
    attendanceGroup: null,
    adultOrganizationManual: null,
    ageRange: null,
  };
}

function formatMobilePhone(ddd: string, local9: string): string {
  return `(${ddd}) ${local9.slice(0, 5)}-${local9.slice(5)}`;
}

function formatLandlinePhone(ddd: string, local8: string): string {
  return `(${ddd}) ${local8.slice(0, 4)}-${local8.slice(4)}`;
}

function allDigitsIdentical(digits: string): boolean {
  return digits.length > 0 && /^(\d)\1+$/.test(digits);
}

export function normalizeSpreadsheetPhone(
  raw: unknown,
  defaultDdd = '31'
): NormalizedPhoneResult {
  const safeDdd = VALID_BRAZIL_DDDS.has(defaultDdd) ? defaultDdd : '31';
  const unwrapped = unwrapCellValue(raw);

  let text = '';
  if (typeof unwrapped === 'number' && Number.isFinite(unwrapped)) {
    text = Math.trunc(unwrapped).toString();
  } else {
    text = toCleanText(unwrapped);
  }

  if (!text || text === '-' || text === '—' || text.toUpperCase() === 'N/A') {
    return { status: 'empty', phone: null, reason: null };
  }

  let digits = text.replace(/\D/g, '');
  if (!digits) {
    return { status: 'empty', phone: null, reason: null };
  }

  // Remove código de país 55 quando claramente presente
  if (digits.startsWith('55') && (digits.length >= 12 || text.startsWith('+55') || text.startsWith('55 '))) {
    digits = digits.slice(2);
  }

  // Remove zero inicial antes do DDD (ex.: 031988887777 ou 03133334444)
  if (digits.startsWith('0') && (digits.length === 11 || digits.length === 12)) {
    digits = digits.slice(1);
  }

  if (digits.length < 8 || digits.length > 11) {
    return {
      status: 'discarded_invalid',
      phone: null,
      reason: `Quantidade de dígitos inválida (${digits.length}).`,
    };
  }

  if (allDigitsIdentical(digits) || isFakeOrPlaceholderPhone(digits)) {
    return {
      status: 'discarded_invalid',
      phone: null,
      reason: 'Número fictício ou repetido.',
    };
  }

  // 8 dígitos (sem DDD)
  if (digits.length === 8) {
    const first = digits[0];
    if (['2', '3', '4', '5'].includes(first)) {
      return {
        status: 'normalized_added_ddd_landline',
        phone: formatLandlinePhone(safeDdd, digits),
        reason: null,
      };
    }
    if (['6', '7', '8', '9'].includes(first)) {
      return {
        status: 'normalized_added_ddd_and_9',
        phone: formatMobilePhone(safeDdd, `9${digits}`),
        reason: null,
      };
    }
    return {
      status: 'discarded_invalid',
      phone: null,
      reason: 'Número de 8 dígitos com prefixo inválido.',
    };
  }

  // 9 dígitos (sem DDD)
  if (digits.length === 9) {
    if (digits[0] === '9' && digits[1] !== '0' && !allDigitsIdentical(digits.slice(1))) {
      return {
        status: 'normalized_added_ddd_mobile',
        phone: formatMobilePhone(safeDdd, digits),
        reason: null,
      };
    }
    return {
      status: 'discarded_invalid',
      phone: null,
      reason: 'Número de 9 dígitos inválido (esperado celular iniciado com 9).',
    };
  }

  const ddd = digits.slice(0, 2);
  const local = digits.slice(2);

  if (!VALID_BRAZIL_DDDS.has(ddd)) {
    return {
      status: 'discarded_invalid',
      phone: null,
      reason: 'DDD inexistente no Brasil.',
    };
  }

  if (allDigitsIdentical(local)) {
    return {
      status: 'discarded_invalid',
      phone: null,
      reason: 'Número local repetido/fictício.',
    };
  }

  // 10 dígitos (DDD + 8 dígitos)
  if (digits.length === 10) {
    const first = local[0];
    if (['2', '3', '4', '5'].includes(first)) {
      return {
        status: ddd === safeDdd ? 'valid_landline' : 'valid_other_ddd_landline',
        phone: formatLandlinePhone(ddd, local),
        reason: null,
      };
    }
    if (['6', '7', '8', '9'].includes(first)) {
      if (ddd === safeDdd) {
        return {
          status: 'normalized_added_9',
          phone: formatMobilePhone(ddd, `9${local}`),
          reason: null,
        };
      }
      return {
        status: 'discarded_suspect_other_ddd_10_digit',
        phone: null,
        reason: 'Número de 10 dígitos de outro DDD que não é fixo (suspeito/inválido).',
      };
    }
    return {
      status: 'discarded_invalid',
      phone: null,
      reason: 'Número de 10 dígitos com prefixo inválido.',
    };
  }

  // 11 dígitos (DDD + 9 dígitos)
  if (local[0] === '9' && local[1] !== '0') {
    return {
      status: ddd === safeDdd ? 'valid_mobile' : 'valid_other_ddd_mobile',
      phone: formatMobilePhone(ddd, local),
      reason: null,
    };
  }

  return {
    status: 'discarded_invalid',
    phone: null,
    reason: 'Número de 11 dígitos inválido (esperado 9º dígito após o DDD).',
  };
}

function emptyPhoneCounts(): Record<PhoneNormalizationStatus, number> {
  return {
    empty: 0,
    valid_mobile: 0,
    valid_landline: 0,
    valid_other_ddd_mobile: 0,
    valid_other_ddd_landline: 0,
    normalized_added_ddd_and_9: 0,
    normalized_added_ddd_mobile: 0,
    normalized_added_ddd_landline: 0,
    normalized_added_9: 0,
    discarded_suspect_other_ddd_10_digit: 0,
    discarded_invalid: 0,
  };
}

type ColumnRole = 'name' | 'gender' | 'birthDate' | 'phone';

function normalizeHeaderCell(raw: unknown): string {
  return stripAccents(toCleanText(raw))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function classifyHeader(normalized: string): ColumnRole | null {
  if (!normalized) return null;
  if (
    normalized === 'nome' ||
    normalized === 'nome completo' ||
    normalized === 'name' ||
    normalized === 'full name' ||
    normalized === 'membro' ||
    normalized === 'membros'
  ) {
    return 'name';
  }
  if (
    normalized === 'sexo' ||
    normalized === 'genero' ||
    normalized === 'gender' ||
    normalized === 'sex'
  ) {
    return 'gender';
  }
  if (
    normalized === 'data de nascimento' ||
    normalized === 'data nascimento' ||
    normalized === 'nascimento' ||
    normalized === 'dt nascimento' ||
    normalized === 'birth date' ||
    normalized === 'birthdate' ||
    normalized === 'date of birth' ||
    normalized === 'aniversario'
  ) {
    return 'birthDate';
  }
  if (
    normalized === 'telefone' ||
    normalized === 'celular' ||
    normalized === 'fone' ||
    normalized === 'whatsapp' ||
    normalized === 'numero de telefone' ||
    normalized === 'numero telefone' ||
    normalized === 'contato' ||
    normalized === 'phone' ||
    normalized === 'phone number'
  ) {
    return 'phone';
  }
  return null;
}

function detectHeaderRow(rows: unknown[][]): {
  headerIndex: number;
  columns: { name: number; gender: number; birthDate: number; phone: number };
} | null {
  const maxScan = Math.min(rows.length, 10);
  for (let r = 0; r < maxScan; r += 1) {
    const row = rows[r] || [];
    const cols: Partial<Record<ColumnRole, number>> = {};
    for (let c = 0; c < row.length; c += 1) {
      const role = classifyHeader(normalizeHeaderCell(row[c]));
      if (role && cols[role] === undefined) {
        cols[role] = c;
      }
    }
    if (cols.name !== undefined && cols.gender !== undefined) {
      return {
        headerIndex: r,
        columns: {
          name: cols.name,
          gender: cols.gender,
          birthDate: cols.birthDate ?? -1,
          phone: cols.phone ?? -1,
        },
      };
    }
  }
  return null;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function decodeCsvBuffer(buffer: Buffer): string {
  let text = buffer.toString('utf8');
  if (text.includes('\uFFFD')) {
    text = buffer.toString('latin1');
  }
  return text.replace(/^\uFEFF/, '');
}

function detectCsvDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 5).filter((l) => l.trim().length > 0);
  let semiScore = 0;
  let commaScore = 0;
  for (const line of sample) {
    semiScore += parseCsvLine(line, ';').length - 1;
    commaScore += parseCsvLine(line, ',').length - 1;
  }
  return semiScore >= commaScore ? ';' : ',';
}

export function validateUploadedSpreadsheetBuffer(
  buffer: Buffer,
  fileName: string
): { ok: true; ext: '.xlsx' | '.csv' } | { ok: false; status: 400 | 413; error: string } {
  if (!buffer || buffer.length === 0) {
    return { ok: false, status: 400, error: 'O arquivo enviado está vazio.' };
  }
  if (buffer.length > MAX_SPREADSHEET_FILE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'O arquivo excede o limite máximo de 2 MB.',
    };
  }
  const ext = path.extname(fileName || '').toLowerCase();
  if (ext !== '.xlsx' && ext !== '.csv') {
    return {
      ok: false,
      status: 400,
      error: 'Formato não suportado. Envie uma planilha .xlsx ou .csv.',
    };
  }
  if (ext === '.xlsx') {
    const isZip =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04;
    if (!isZip) {
      return {
        ok: false,
        status: 400,
        error: 'Arquivo .xlsx inválido ou corrompido.',
      };
    }
    return { ok: true, ext: '.xlsx' };
  }
  if (buffer.includes(0)) {
    return {
      ok: false,
      status: 400,
      error: 'Arquivo .csv inválido (conteúdo binário detectado).',
    };
  }
  return { ok: true, ext: '.csv' };
}

function extractWorksheetRows(worksheet: ExcelJS.Worksheet): unknown[][] {
  const rows: unknown[][] = [];
  worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    if (rows.length > MAX_SPREADSHEET_ROWS + 20) return;
    const values: unknown[] = [];
    for (let c = 1; c <= row.cellCount; c += 1) {
      values.push(row.getCell(c).value);
    }
    while (rows.length < rowNumber - 1) {
      rows.push([]);
    }
    rows.push(values);
  });
  return rows;
}

async function readSpreadsheetRowsFromBuffer(
  buffer: Buffer,
  ext: '.xlsx' | '.csv'
): Promise<unknown[][]> {
  if (ext === '.csv') {
    const content = decodeCsvBuffer(buffer);
    const lines = content.split(/\r?\n/);
    if (lines.length > MAX_SPREADSHEET_ROWS + 50) {
      throw new Error(`A planilha excede o limite de ${MAX_SPREADSHEET_ROWS} linhas por importação.`);
    }
    const delimiter = detectCsvDelimiter(lines);
    return lines.map((line) => (line.trim() === '' ? [] : parseCsvLine(line, delimiter)));
  }

  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  ) as ArrayBuffer;
  await workbook.xlsx.load(arrayBuffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('A planilha .xlsx não possui nenhuma aba.');
  }
  if (worksheet.rowCount > MAX_SPREADSHEET_ROWS + 50) {
    throw new Error(`A planilha excede o limite de ${MAX_SPREADSHEET_ROWS} linhas por importação.`);
  }
  return extractWorksheetRows(worksheet);
}

async function readSpreadsheetRows(filePath: string): Promise<unknown[][]> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext !== '.csv' && ext !== '.xlsx') {
    throw new Error(`Formato não suportado (${ext || 'sem extensão'}). Use .xlsx ou .csv.`);
  }
  return readSpreadsheetRowsFromBuffer(fs.readFileSync(filePath), ext);
}

export async function parseMembersSpreadsheetBuffer(
  buffer: Buffer,
  fileName: string,
  options: {
    unitName: string;
    defaultDdd?: string;
    classifyYearlessAsAdult?: boolean;
    referenceYear?: number;
  }
): Promise<ParsedMembersSpreadsheet> {
  const validated = validateUploadedSpreadsheetBuffer(buffer, fileName);
  if (!validated.ok) {
    throw new Error(validated.error);
  }
  const rows = await readSpreadsheetRowsFromBuffer(buffer, validated.ext);
  return parseMembersRows(rows, options);
}

export function buildDeterministicMemberLegacyId(
  unitSlug: string,
  fullName: string,
  gender: 'M' | 'F',
  birthYear: number | null,
  birthMonth: number | null,
  birthDay: number | null
): string {
  const normName = stripAccents(fullName).toLowerCase().replace(/\s+/g, ' ').trim();
  const dateKey = `${birthYear ?? 'xxxx'}-${birthMonth !== null ? String(birthMonth).padStart(2, '0') : 'xx'}-${birthDay !== null ? String(birthDay).padStart(2, '0') : 'xx'}`;
  const hash = crypto
    .createHash('sha256')
    .update(`${normName}|${gender}|${dateKey}`)
    .digest('hex')
    .slice(0, 16);
  return `sheet:${unitSlug}:${hash}`;
}

export function parseMembersRows(
  rows: unknown[][],
  options: {
    unitName: string;
    defaultDdd?: string;
    classifyYearlessAsAdult?: boolean;
    referenceYear?: number;
  }
): ParsedMembersSpreadsheet {
  const unitName = options.unitName.trim().replace(/\s+/g, ' ');
  if (!unitName) {
    throw new Error('Informe o nome da unidade (--unit "Nome da Ala").');
  }
  const defaultDdd = options.defaultDdd && VALID_BRAZIL_DDDS.has(options.defaultDdd) ? options.defaultDdd : '31';
  const classifyYearlessAsAdult = options.classifyYearlessAsAdult !== false;
  const referenceYear = options.referenceYear ?? new Date().getUTCFullYear();
  const unitSlug = normalizeUnitSlugForLegacyId(unitName);

  const detected = detectHeaderRow(rows);
  if (!detected) {
    throw new Error(
      'Cabeçalho não encontrado nas primeiras 10 linhas. Garanta pelo menos as colunas de Nome (ex.: "Nome completo") e Sexo (ex.: "Sexo").'
    );
  }

  const summary: SpreadsheetImportSummary = {
    totalRowsRead: 0,
    emptyRowsSkipped: 0,
    validMembers: 0,
    invalidRowsSkipped: 0,
    duplicatesInFile: 0,
    withFullBirthDate: 0,
    withYearlessBirthDate: 0,
    withoutBirthDate: 0,
    classifiedAsAdultFallback: 0,
    phones: emptyPhoneCounts(),
  };

  const issues: SpreadsheetImportIssue[] = [];
  const members: NormalizedSpreadsheetMember[] = [];
  const seenLegacyIds = new Set<string>();

  for (let i = detected.headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i] || [];
    const excelRowNum = i + 1;
    const isEmpty = row.every((cell) => toCleanText(cell) === '' && !(unwrapCellValue(cell) instanceof Date));
    if (isEmpty) {
      summary.emptyRowsSkipped += 1;
      continue;
    }

    summary.totalRowsRead += 1;

    const nameRes = normalizeSpreadsheetMemberName(row[detected.columns.name]);
    if (!nameRes.ok) {
      summary.invalidRowsSkipped += 1;
      issues.push({ row: excelRowNum, field: 'name', code: 'INVALID_NAME', detail: nameRes.error });
      continue;
    }

    const genderRes = normalizeSpreadsheetGender(row[detected.columns.gender]);
    if (!genderRes.ok) {
      summary.invalidRowsSkipped += 1;
      issues.push({ row: excelRowNum, field: 'gender', code: 'INVALID_GENDER', detail: genderRes.error });
      continue;
    }

    const rawBirth = detected.columns.birthDate >= 0 ? row[detected.columns.birthDate] : '';
    const birthRes = parseSpreadsheetBirthDate(rawBirth, referenceYear);
    if (!birthRes.ok) {
      summary.invalidRowsSkipped += 1;
      issues.push({
        row: excelRowNum,
        field: 'birth_date',
        code: 'INVALID_BIRTH_DATE',
        detail: birthRes.error,
      });
      continue;
    }

    const legacyId = buildDeterministicMemberLegacyId(
      unitSlug,
      nameRes.fullName,
      genderRes.gender,
      birthRes.birthYear,
      birthRes.birthMonth,
      birthRes.birthDay
    );
    if (seenLegacyIds.has(legacyId)) {
      summary.duplicatesInFile += 1;
      issues.push({
        row: excelRowNum,
        field: 'duplicate',
        code: 'DUPLICATE_IN_FILE',
        detail: 'Registro duplicado dentro da própria planilha (ignorado).',
      });
      continue;
    }
    seenLegacyIds.add(legacyId);

    const rawPhone = detected.columns.phone >= 0 ? row[detected.columns.phone] : '';
    const phoneRes = normalizeSpreadsheetPhone(rawPhone, defaultDdd);
    summary.phones[phoneRes.status] += 1;
    if (
      phoneRes.status === 'discarded_invalid' ||
      phoneRes.status === 'discarded_suspect_other_ddd_10_digit'
    ) {
      issues.push({
        row: excelRowNum,
        field: 'phone',
        code: phoneRes.status.toUpperCase(),
        detail: phoneRes.reason || 'Telefone descartado.',
      });
    }

    const adultClass = resolveImportedAdultClassification(
      genderRes.gender,
      birthRes.birthYear,
      classifyYearlessAsAdult
    );

    if (birthRes.birthDate !== null) {
      summary.withFullBirthDate += 1;
    } else if (birthRes.birthDay !== null && birthRes.birthMonth !== null) {
      summary.withYearlessBirthDate += 1;
    } else {
      summary.withoutBirthDate += 1;
    }

    if (adultClass.attendanceGroup !== null) {
      summary.classifiedAsAdultFallback += 1;
    }

    members.push({
      sourceRow: excelRowNum,
      legacyId,
      fullName: nameRes.fullName,
      gender: genderRes.gender,
      birthDate: birthRes.birthDate,
      birthDay: birthRes.birthDay,
      birthMonth: birthRes.birthMonth,
      birthYear: birthRes.birthYear,
      ageRange: adultClass.ageRange,
      attendanceGroup: adultClass.attendanceGroup,
      adultOrganizationManual: adultClass.adultOrganizationManual,
      phone: phoneRes.phone,
      phoneStatus: phoneRes.status,
    });
    summary.validMembers += 1;
  }

  return {
    unitName,
    unitSlug,
    defaultDdd,
    classifyYearlessAsAdult,
    members,
    summary,
    issues,
  };
}

export async function parseMembersSpreadsheetFile(
  filePath: string,
  options: {
    unitName: string;
    defaultDdd?: string;
    classifyYearlessAsAdult?: boolean;
    referenceYear?: number;
  }
): Promise<ParsedMembersSpreadsheet> {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Arquivo não encontrado: ${resolved}`);
  }
  const rows = await readSpreadsheetRows(resolved);
  return parseMembersRows(rows, options);
}

function sqlLiteral(value: string | number | boolean | null): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Valor numérico inválido para SQL.');
    return String(value);
  }
  const sanitized = value.replace(/\0/g, '').replace(/'/g, "''");
  return `'${sanitized}'`;
}

export function buildSpreadsheetImportSql(
  parsed: ParsedMembersSpreadsheet,
  options?: {
    stakeName?: string;
    createUnit?: boolean;
    dryRun?: boolean;
    startDateIso?: string;
  }
): string {
  const dryRun = options?.dryRun !== false;
  const createUnit = Boolean(options?.createUnit);
  const startDateIso = options?.startDateIso || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDateIso)) {
    throw new Error('Data inicial inválida (esperado YYYY-MM-DD).');
  }

  const unitType = /^ramo\b/i.test(parsed.unitName) ? 'ramo' : 'ala';
  const stakeSelectorSql = options?.stakeName?.trim()
    ? `
      select id, name into v_stake_id, v_stake_name
      from public.stakes
      where status = 'active'
        and lower(btrim(name)) = lower(btrim(${sqlLiteral(options.stakeName.trim())}))
      limit 1;
      if v_stake_id is null then
        raise exception 'Estaca ativa não encontrada com o nome informado.';
      end if;
    `
    : `
      select count(*) into v_stake_count from public.stakes where status = 'active';
      if v_stake_count <> 1 then
        raise exception 'Esperada exatamente 1 estaca ativa (encontradas: %). Informe --stake-name.', v_stake_count;
      end if;
      select id, name into v_stake_id, v_stake_name from public.stakes where status = 'active' limit 1;
    `;

  const memberUpsertStatements = parsed.members
    .map((m) => {
      return `
  insert into public.members (
    stake_id, unit_id, legacy_id, full_name, gender,
    birth_date, birth_day, birth_month, birth_year,
    age_range, adult_organization_manual, attendance_group,
    phone, participates_in_attendance, is_friend_of_church, member_status
  ) values (
    v_stake_id, v_unit_id, ${sqlLiteral(m.legacyId)}, ${sqlLiteral(m.fullName)}, ${sqlLiteral(m.gender)},
    ${m.birthDate ? `${sqlLiteral(m.birthDate)}::date` : 'null'},
    ${sqlLiteral(m.birthDay)}, ${sqlLiteral(m.birthMonth)}, ${sqlLiteral(m.birthYear)},
    ${sqlLiteral(m.ageRange)}, ${sqlLiteral(m.adultOrganizationManual)}, ${sqlLiteral(m.attendanceGroup)},
    ${sqlLiteral(m.phone)}, true, false, 'membro'
  )
  on conflict (stake_id, legacy_id) do update set
    unit_id = excluded.unit_id,
    full_name = excluded.full_name,
    gender = excluded.gender,
    birth_date = excluded.birth_date,
    birth_day = excluded.birth_day,
    birth_month = excluded.birth_month,
    birth_year = excluded.birth_year,
    age_range = excluded.age_range,
    adult_organization_manual = excluded.adult_organization_manual,
    attendance_group = excluded.attendance_group,
    phone = excluded.phone,
    participates_in_attendance = true,
    member_status = 'membro'
  returning id into v_member_id;

  insert into public.member_unit_history (stake_id, member_id, unit_id, start_date, notes)
  select v_stake_id, v_member_id, v_unit_id, ${sqlLiteral(startDateIso)}::date, 'Importação inicial por planilha'
  where not exists (
    select 1 from public.member_unit_history h
    where h.member_id = v_member_id
      and h.unit_id = v_unit_id
      and h.end_date is null
  );
  v_processed := v_processed + 1;`;
    })
    .join('\n');

  const lines = [
    'set standard_conforming_strings = on;',
    'begin;',
    'do $$',
    'declare',
    '  v_stake_id uuid;',
    '  v_stake_name text;',
    '  v_stake_count integer := 0;',
    '  v_unit_id uuid;',
    '  v_unit_created boolean := false;',
    '  v_member_id uuid;',
    '  v_processed integer := 0;',
    '  v_total_in_unit integer := 0;',
    'begin',
    stakeSelectorSql,
    `  select id into v_unit_id`,
    `  from public.units`,
    `  where stake_id = v_stake_id`,
    `    and lower(btrim(name)) = lower(btrim(${sqlLiteral(parsed.unitName)}))`,
    `  limit 1;`,
    '',
    '  if v_unit_id is null then',
    createUnit
      ? `    insert into public.units (stake_id, legacy_id, name, active)
    values (v_stake_id, ${sqlLiteral(`sheet-unit:${parsed.unitSlug}`)}, ${sqlLiteral(parsed.unitName)}, true)
    returning id into v_unit_id;
    insert into public.unit_profiles (unit_id, stake_id, unit_type)
    values (v_unit_id, v_stake_id, ${sqlLiteral(unitType)})
    on conflict (unit_id) do nothing;
    v_unit_created := true;`
      : `    raise exception 'Unidade não encontrada na estaca: %. Use --create-unit para criá-la automaticamente.', ${sqlLiteral(parsed.unitName)};`,
    '  end if;',
    '',
    memberUpsertStatements,
    '',
    '  select count(*) into v_total_in_unit',
    '  from public.members',
    '  where stake_id = v_stake_id and unit_id = v_unit_id and archived_at is null;',
    '',
    `  perform pg_catalog.set_config('contagem.import_result', json_build_object(`,
    `    'stake_name', v_stake_name,`,
    `    'unit_name', ${sqlLiteral(parsed.unitName)},`,
    `    'unit_created', v_unit_created,`,
    `    'processed_rows', v_processed,`,
    `    'members_in_unit_total', v_total_in_unit,`,
    `    'dry_run', ${dryRun ? 'true' : 'false'}`,
    `  )::text, true);`,
    'end;',
    '$$;',
    `select pg_catalog.current_setting('contagem.import_result', true) as import_result_json;`,
    dryRun ? 'rollback;' : 'commit;',
  ];

  return `${lines.join('\n')}\n`;
}

export async function buildMembersSpreadsheetTemplateBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Membros');
  sheet.columns = [
    { header: 'Nome completo', key: 'name', width: 32 },
    { header: 'Sexo', key: 'gender', width: 10 },
    { header: 'Data de nascimento', key: 'birthDate', width: 20 },
    { header: 'Telefone', key: 'phone', width: 22 },
  ];
  // Exclusivamente exemplos sintéticos
  sheet.addRow({
    name: 'Silva, Maria Exemplo',
    gender: 'F',
    birthDate: '15/03',
    phone: '8800-0001',
  });
  sheet.addRow({
    name: 'Santos, Pedro Exemplo',
    gender: 'M',
    birthDate: '18/01/2013',
    phone: '(31) 3000-0002',
  });
  sheet.addRow({
    name: 'Oliveira, Ana Exemplo',
    gender: 'F',
    birthDate: '',
    phone: '(19) 98000-0003',
  });
  sheet.getRow(1).font = { bold: true };
  const raw = await workbook.xlsx.writeBuffer();
  return Buffer.from(raw);
}

export async function generateMembersSpreadsheetTemplate(outputPath: string): Promise<string> {
  const resolved = path.resolve(outputPath);
  const buffer = await buildMembersSpreadsheetTemplateBuffer();
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, buffer);
  return resolved;
}
