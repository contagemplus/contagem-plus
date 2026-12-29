import { db } from '../storage';
import type {
  ConferenceConfirmationForm,
  ConferenceConfirmationFormField,
  ConferenceConfirmationResponse,
  ConferenceFormFieldSystemRole,
  ConferenceFormFieldType,
  ConferenceFormSessionSnapshot,
  ConferenceFormUnitDirectory,
  Gender,
  Member,
  StakeConferenceSession,
  User,
} from '../types';
import {
  calculateAge,
  calculateAgeAtDate,
  getAgeRangeFromAge,
  resolveMemberAttendanceGroup,
} from '../utils';
import { canManageStakeConference } from './stake-conferences';
import {
  DEFAULT_CONFERENCE_BACKGROUND_TONE,
  clampImagePosition,
  normalizeHexColor,
  type ConferenceFormBackgroundTone,
  type ConferenceFormHeaderImageFit,
} from './conference-form-theme';
import {
  createOgJpegBlobFromImage,
  optimizeImageToWebpBlob,
} from '../utils/image-optimization';
import {
  normalizeSearchString,
  searchByNormalizedName,
} from '../utils/member-search';
import { formatBrazilianPersonName } from '../utils/name-formatting';

export const DEFAULT_CONFERENCE_ORGANIZATIONS = [
  'Primária',
  'Moças',
  'Quóruns do Sacerdócio Aarônico',
  'Sociedade de Socorro',
  'Quórum de Élderes',
  'Visitante / Outro',
] as const;

export const LOCKED_SYSTEM_FIELD_TYPES: Record<
  ConferenceFormFieldSystemRole,
  ConferenceFormFieldType
> = {
  unit: 'select',
  full_name: 'short_text',
  birth_date: 'birth_date',
  organization: 'select',
};

export interface PublicConferenceFormView {
  id: string;
  token: string;
  stakeName: string;
  conferenceTitle: string;
  title: string;
  description?: string;
  locationAddress?: string;
  locationMapsUrl?: string;
  headerImageUrl?: string;
  headerOgImageUrl?: string;
  headerImagePosition?: number;
  headerImageFit?: ConferenceFormHeaderImageFit;
  themeColor?: string;
  themeBackgroundTone?: ConferenceFormBackgroundTone;
  sessionsSnapshot: ConferenceFormSessionSnapshot[];
  transmissionUnitNames?: string[];
  fields: ConferenceConfirmationFormField[];
  status: 'open' | 'closed';
  isExpired?: boolean;
  deactivatesOnDateIso?: string;
  confirmationMessage?: string;
}

export interface SaveConferenceConfirmationFormInput {
  id?: string;
  stakeId: string;
  conferenceId: string;
  title: string;
  description?: string;
  locationAddress?: string;
  locationMapsUrl?: string;
  headerImageUrl?: string;
  headerOgImageUrl?: string;
  headerImagePosition?: number;
  headerImageFit?: ConferenceFormHeaderImageFit;
  themeColor?: string;
  themeBackgroundTone?: ConferenceFormBackgroundTone;
  sessionIds: string[];
  fields: ConferenceConfirmationFormField[];
  status?: 'open' | 'closed';
  confirmationMessage?: string;
}

export interface SubmissionValidationResult {
  valid: boolean;
  error?: string;
  selectedSessionIds: string[];
  memberName: string;
  unitName?: string;
  organization?: string;
  birthDateIso?: string;
  sanitizedAnswers: Record<string, string | string[]>;
}

export interface ParsedBirthDateResult {
  valid: boolean;
  iso?: string;
  day?: number;
  month?: number;
  year?: number;
  error?: string;
}

function randomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function createFormId(prefix: string): string {
  return `${prefix}_${Date.now()}_${randomBase64Url(6)}`;
}

function createPublicToken(): string {
  return `cf_${randomBase64Url(16)}`;
}

function createOpaqueMemberRef(): string {
  return `mref_${randomBase64Url(9)}`;
}

function normalizeOrganizationDisplay(org?: string | null): string | null {
  if (!org || org === 'Não definido') return null;
  if (org.toLowerCase() === 'quórum de élderes') return 'Quórum de Élderes';
  return org;
}

/**
 * Valida uma data de nascimento digitada em DD/MM/AAAA (ou ISO YYYY-MM-DD).
 * Exige ano completo (>= 1905 até o ano atual) e data real de calendário <= hoje.
 */
export function parseAndValidateBrazilianBirthDate(
  raw: string,
  referenceToday: Date = new Date()
): ParsedBirthDateResult {
  const cleaned = String(raw || '').trim();
  if (!cleaned) {
    return { valid: false, error: 'Informe a data de nascimento no formato DD/MM/AAAA.' };
  }

  let day: number;
  let month: number;
  let year: number;

  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cleaned);
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);

  if (brMatch) {
    day = Number(brMatch[1]);
    month = Number(brMatch[2]);
    year = Number(brMatch[3]);
  } else if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    return { valid: false, error: 'Informe a data de nascimento completa (DD/MM/AAAA).' };
  }

  const currentYear = referenceToday.getFullYear();
  if (year < 1905 || year > currentYear) {
    return {
      valid: false,
      error: `Informe um ano de nascimento válido entre 1905 e ${currentYear}.`,
    };
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { valid: false, error: 'Data de nascimento inválida.' };
  }

  const checkDate = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    checkDate.getFullYear() !== year ||
    checkDate.getMonth() !== month - 1 ||
    checkDate.getDate() !== day
  ) {
    return { valid: false, error: 'Esta data de nascimento não existe no calendário.' };
  }

  const todayEnd = new Date(
    referenceToday.getFullYear(),
    referenceToday.getMonth(),
    referenceToday.getDate(),
    23,
    59,
    59,
    999
  );
  if (checkDate.getTime() > todayEnd.getTime()) {
    return { valid: false, error: 'A data de nascimento não pode estar no futuro.' };
  }

  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { valid: true, iso, day, month, year };
}

/**
 * Sugere a Organização para o campo do formulário público a partir da data de nascimento
 * e do gênero implícito (quando um nome da lista foi selecionado).
 * Para <= 11 anos retorna 'Primária' mesmo sem gênero.
 */
export function suggestOrganizationFromBirthDate(
  birthDateRaw: string,
  gender?: Gender | null,
  referenceDate: Date = new Date()
): string | null {
  const parsed = parseAndValidateBrazilianBirthDate(birthDateRaw, referenceDate);
  if (!parsed.valid || !parsed.iso) return null;

  const tempMember: Member = {
    id: 'temp',
    unitId: 'temp',
    fullName: 'temp',
    gender: gender === 'F' ? 'F' : 'M',
    birthDate: parsed.iso,
    birthDay: parsed.day,
    birthMonth: parsed.month,
    birthYear: parsed.year,
    participatesInAttendance: true,
    createdAt: '',
    updatedAt: '',
  };

  const age = calculateAgeAtDate(tempMember, referenceDate);
  if (age === null) return null;
  if (age <= 11) return 'Primária';
  if (!gender) return null;

  const resolved = resolveMemberAttendanceGroup(tempMember, referenceDate);
  return normalizeOrganizationDisplay(resolved);
}

/**
 * Gera os 4 campos estruturais padrão na ordem oficial:
 * 1. Unidade (obrigatório)
 * 2. Nome completo (obrigatório, liberado após unidade)
 * 3. Data de nascimento (obrigatório, antes de Organização)
 * 4. Organização (opcional, preenchida automaticamente pela idade + gênero implícito)
 */
export function createDefaultConferenceFormFields(
  unitNames: string[] = []
): ConferenceConfirmationFormField[] {
  const uniqueUnits = Array.from(
    new Set(unitNames.map((n) => n.trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const unitOptions = [...uniqueUnits, 'Visitante / Outra unidade'];

  return [
    {
      id: 'field_unit',
      label: 'Unidade',
      type: 'select',
      required: true,
      options: unitOptions,
      systemRole: 'unit',
    },
    {
      id: 'field_full_name',
      label: 'Nome completo',
      type: 'short_text',
      required: true,
      placeholder: 'Digite seu nome completo',
      systemRole: 'full_name',
    },
    {
      id: 'field_birth_date',
      label: 'Data de nascimento',
      type: 'birth_date',
      required: true,
      placeholder: 'DD/MM/AAAA',
      systemRole: 'birth_date',
    },
    {
      id: 'field_organization',
      label: 'Organização',
      type: 'select',
      required: false,
      options: [...DEFAULT_CONFERENCE_ORGANIZATIONS],
      systemRole: 'organization',
    },
  ];
}

/**
 * Garante que os 4 campos estruturais estejam presentes, preservem seu tipo bloqueado
 * e mantenham a ordem personalizada pelos líderes.
 */
export function ensureSystemConferenceFormFields(
  fields: ConferenceConfirmationFormField[],
  unitNames: string[] = []
): ConferenceConfirmationFormField[] {
  const defaults = createDefaultConferenceFormFields(unitNames);
  const defaultMap = new Map(defaults.map((d) => [d.systemRole!, d]));

  const sanitized: ConferenceConfirmationFormField[] = fields.map((f) => {
    if (!f.systemRole) {
      return {
        ...f,
        options: f.options ? [...f.options] : undefined,
      };
    }

    const lockedType = LOCKED_SYSTEM_FIELD_TYPES[f.systemRole];
    let options = f.options ? [...f.options] : undefined;

    if (f.systemRole === 'unit' && (!options || options.length === 0)) {
      options = [...(defaultMap.get('unit')?.options || ['Visitante / Outra unidade'])];
    } else if (f.systemRole === 'unit' && options && !options.includes('Visitante / Outra unidade')) {
      options = [...options, 'Visitante / Outra unidade'];
    }

    if (f.systemRole === 'organization' && (!options || options.length === 0)) {
      options = [...DEFAULT_CONFERENCE_ORGANIZATIONS];
    }

    return {
      ...f,
      type: lockedType,
      options,
      required: f.systemRole === 'organization' ? f.required : true,
    };
  });

  const hasRole = (role: ConferenceFormFieldSystemRole) =>
    sanitized.some((f) => f.systemRole === role);

  if (!hasRole('unit')) {
    sanitized.unshift(defaultMap.get('unit')!);
  }

  if (!hasRole('full_name')) {
    const unitIdx = sanitized.findIndex((f) => f.systemRole === 'unit');
    sanitized.splice(unitIdx + 1, 0, defaultMap.get('full_name')!);
  }

  if (!hasRole('birth_date')) {
    const orgIdx = sanitized.findIndex((f) => f.systemRole === 'organization');
    if (orgIdx >= 0) {
      sanitized.splice(orgIdx, 0, defaultMap.get('birth_date')!);
    } else {
      const nameIdx = sanitized.findIndex((f) => f.systemRole === 'full_name');
      sanitized.splice(nameIdx + 1, 0, defaultMap.get('birth_date')!);
    }
  }

  if (!hasRole('organization')) {
    const birthIdx = sanitized.findIndex((f) => f.systemRole === 'birth_date');
    sanitized.splice(birthIdx + 1, 0, defaultMap.get('organization')!);
  }

  return sanitized;
}

export function sanitizePublicHttpUrl(raw?: string | null): string | undefined {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return undefined;
  if (/^(?:javascript|data|vbscript|file):/i.test(trimmed)) return undefined;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
      return undefined;
    }
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export interface ConferenceFormExpirationInfo {
  lastSessionDateIso: string | null;
  deactivatesOnDateIso: string | null;
  isExpired: boolean;
}

/**
 * Calcula se o link do formulário já expirou automaticamente (após 1 dia completo
 * depois da data da última sessão vinculada).
 */
export function getConferenceFormExpirationInfo(
  form: Pick<ConferenceConfirmationForm, 'sessionsSnapshot'>,
  referenceDate: Date = new Date()
): ConferenceFormExpirationInfo {
  const validDates = (form.sessionsSnapshot || [])
    .map((s) => String(s.date || '').trim())
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  if (validDates.length === 0) {
    return {
      lastSessionDateIso: null,
      deactivatesOnDateIso: null,
      isExpired: false,
    };
  }

  const lastSessionDateIso = validDates[validDates.length - 1];
  const [y, m, d] = lastSessionDateIso.split('-').map(Number);

  // Permanece ativo no dia da última sessão (D) e durante todo o dia seguinte (D + 1)
  const cutoff = new Date(y, m - 1, d + 1, 23, 59, 59, 999);
  const deactivatesDate = new Date(y, m - 1, d + 2, 12, 0, 0, 0);
  const deactivatesOnDateIso = `${deactivatesDate.getFullYear()}-${String(
    deactivatesDate.getMonth() + 1
  ).padStart(2, '0')}-${String(deactivatesDate.getDate()).padStart(2, '0')}`;

  return {
    lastSessionDateIso,
    deactivatesOnDateIso,
    isExpired: referenceDate.getTime() > cutoff.getTime(),
  };
}

export function isConferenceFormExpired(
  form: Pick<ConferenceConfirmationForm, 'sessionsSnapshot'>,
  referenceDate: Date = new Date()
): boolean {
  return getConferenceFormExpirationInfo(form, referenceDate).isExpired;
}

export function getEffectiveConferenceFormStatus(
  form: Pick<ConferenceConfirmationForm, 'status' | 'sessionsSnapshot'>,
  referenceDate: Date = new Date()
): 'open' | 'closed' {
  if (form.status !== 'open') return 'closed';
  return isConferenceFormExpired(form, referenceDate) ? 'closed' : 'open';
}

/**
 * Converte o formulário completo para uma visão pública segura,
 * removendo metadados administrativos internos e nunca expondo lista de membros ou gênero.
 */
export function toPublicConferenceForm(
  form: ConferenceConfirmationForm
): PublicConferenceFormView {
  const expiration = getConferenceFormExpirationInfo(form);
  return {
    id: form.id,
    token: form.token,
    stakeName: form.stakeName,
    conferenceTitle: form.conferenceTitle,
    title: form.title,
    description: form.description,
    locationAddress: form.locationAddress,
    locationMapsUrl: sanitizePublicHttpUrl(form.locationMapsUrl),
    headerImageUrl: form.headerImageUrl,
    headerOgImageUrl: form.headerOgImageUrl,
    headerImagePosition: clampImagePosition(form.headerImagePosition),
    headerImageFit: form.headerImageFit === 'contain' ? 'contain' : 'cover',
    themeColor: normalizeHexColor(form.themeColor),
    themeBackgroundTone: form.themeBackgroundTone || DEFAULT_CONFERENCE_BACKGROUND_TONE,
    sessionsSnapshot: form.sessionsSnapshot,
    transmissionUnitNames: Array.isArray(form.transmissionUnitNames)
      ? form.transmissionUnitNames
      : [],
    fields: form.fields,
    status: getEffectiveConferenceFormStatus(form),
    isExpired: expiration.isExpired,
    deactivatesOnDateIso: expiration.deactivatesOnDateIso || undefined,
    confirmationMessage: form.confirmationMessage,
  };
}

/**
 * Valida respostas enviadas pelo link público do formulário de conferência.
 */
export function validateConferenceFormSubmission(
  form: Pick<ConferenceConfirmationForm, 'status' | 'sessionIds' | 'fields'> & {
    sessionsSnapshot?: ConferenceFormSessionSnapshot[];
  },
  rawSelectedSessionIds: string[] = [],
  rawAnswers: Record<string, string | string[]> = {}
): SubmissionValidationResult {
  if (form.sessionsSnapshot && isConferenceFormExpired({ sessionsSnapshot: form.sessionsSnapshot })) {
    return {
      valid: false,
      error: 'Este link expirou automaticamente após o encerramento da conferência.',
      selectedSessionIds: [],
      memberName: '',
      sanitizedAnswers: {},
    };
  }

  if (form.status !== 'open') {
    return {
      valid: false,
      error: 'Este formulário está encerrado e não aceita mais confirmações.',
      selectedSessionIds: [],
      memberName: '',
      sanitizedAnswers: {},
    };
  }

  const allowedSessions = new Set(form.sessionIds);
  let selectedSessionIds: string[] = [];

  if (form.sessionIds.length === 1) {
    selectedSessionIds = [form.sessionIds[0]];
  } else if (form.sessionIds.length > 1) {
    selectedSessionIds = Array.from(
      new Set(
        (rawSelectedSessionIds || [])
          .map((id) => String(id).trim())
          .filter((id) => allowedSessions.has(id))
      )
    );
    if (selectedSessionIds.length === 0) {
      return {
        valid: false,
        error: 'Selecione pelo menos uma sessão em que você participará.',
        selectedSessionIds: [],
        memberName: '',
        sanitizedAnswers: {},
      };
    }
  }

  const sanitizedAnswers: Record<string, string | string[]> = {};
  let extractedBirthDateIso: string | undefined;

  for (const field of form.fields) {
    const rawVal = rawAnswers[field.id];

    if (field.type === 'multiple_choice') {
      const list = Array.isArray(rawVal)
        ? rawVal.map((v) => String(v).trim()).filter(Boolean)
        : typeof rawVal === 'string' && rawVal.trim()
        ? [rawVal.trim()]
        : [];
      if (list.length > 30 || list.some((item) => item.length > 200)) {
        return {
          valid: false,
          error: `Seleção inválida ou longa demais no campo: ${field.label}.`,
          selectedSessionIds: [],
          memberName: '',
          sanitizedAnswers: {},
        };
      }
      if (field.required && list.length === 0) {
        return {
          valid: false,
          error: `Preencha a pergunta obrigatória: ${field.label}.`,
          selectedSessionIds: [],
          memberName: '',
          sanitizedAnswers: {},
        };
      }
      if (list.length > 0) {
        sanitizedAnswers[field.id] = list;
      }
    } else if (field.type === 'birth_date' || field.systemRole === 'birth_date') {
      const textVal = Array.isArray(rawVal)
        ? String(rawVal[0] || '').trim()
        : String(rawVal || '').trim();

      if (field.required && !textVal) {
        return {
          valid: false,
          error: `Preencha a pergunta obrigatória: ${field.label}.`,
          selectedSessionIds: [],
          memberName: '',
          sanitizedAnswers: {},
        };
      }

      if (textVal) {
        const parsedDate = parseAndValidateBrazilianBirthDate(textVal);
        if (!parsedDate.valid || !parsedDate.iso || !parsedDate.day || !parsedDate.month || !parsedDate.year) {
          return {
            valid: false,
            error: parsedDate.error || `Data inválida no campo ${field.label}.`,
            selectedSessionIds: [],
            memberName: '',
            sanitizedAnswers: {},
          };
        }
        const formattedBr = `${String(parsedDate.day).padStart(2, '0')}/${String(
          parsedDate.month
        ).padStart(2, '0')}/${parsedDate.year}`;
        sanitizedAnswers[field.id] = formattedBr;
        if (field.systemRole === 'birth_date' || !extractedBirthDateIso) {
          extractedBirthDateIso = parsedDate.iso;
        }
      }
    } else {
      const textVal = Array.isArray(rawVal)
        ? String(rawVal[0] || '').trim()
        : String(rawVal || '').trim();
      const maxLen = field.type === 'paragraph' ? 2000 : 500;
      if (textVal.length > maxLen) {
        return {
          valid: false,
          error: `O campo "${field.label}" excede o limite de ${maxLen} caracteres.`,
          selectedSessionIds: [],
          memberName: '',
          sanitizedAnswers: {},
        };
      }
      if (field.required && !textVal) {
        return {
          valid: false,
          error: `Preencha a pergunta obrigatória: ${field.label}.`,
          selectedSessionIds: [],
          memberName: '',
          sanitizedAnswers: {},
        };
      }
      if (textVal) {
        sanitizedAnswers[field.id] = textVal;
      }
    }
  }

  const fullNameField =
    form.fields.find((f) => f.systemRole === 'full_name') ||
    form.fields.find((f) => f.type === 'short_text');
  const rawName = fullNameField ? sanitizedAnswers[fullNameField.id] : '';
  const memberName = formatBrazilianPersonName(
    Array.isArray(rawName) ? rawName[0] : rawName || ''
  );

  if (!memberName) {
    return {
      valid: false,
      error: 'Informe seu nome completo para confirmar a presença.',
      selectedSessionIds: [],
      memberName: '',
      sanitizedAnswers: {},
    };
  }
  if (memberName.length > 160) {
    return {
      valid: false,
      error: 'O nome completo deve ter no máximo 160 caracteres.',
      selectedSessionIds: [],
      memberName: '',
      sanitizedAnswers: {},
    };
  }
  if (fullNameField) {
    sanitizedAnswers[fullNameField.id] = memberName;
  }

  const unitField = form.fields.find((f) => f.systemRole === 'unit');
  const orgField = form.fields.find((f) => f.systemRole === 'organization');

  const rawUnit = unitField ? sanitizedAnswers[unitField.id] : undefined;
  const rawOrg = orgField ? sanitizedAnswers[orgField.id] : undefined;

  const unitName = Array.isArray(rawUnit) ? rawUnit.join(', ') : rawUnit;
  const organization = Array.isArray(rawOrg) ? rawOrg.join(', ') : rawOrg;

  return {
    valid: true,
    selectedSessionIds,
    memberName,
    unitName: unitName || undefined,
    organization: organization || undefined,
    birthDateIso: extractedBirthDateIso,
    sanitizedAnswers,
  };
}

/**
 * Atualiza silenciosamente apenas a data de nascimento no cadastro do membro
 * (substituindo sempre pela última data válida enviada) e define o vínculo de
 * organização interno como automático pela idade + gênero do cadastro.
 * A organização escolhida no formulário público nunca sobrescreve `attendanceGroup`.
 */
export function applyConfirmedBirthDateToMember(
  response: ConferenceConfirmationResponse
): boolean {
  if (!response.birthDateIso) return false;
  const parsed = parseAndValidateBrazilianBirthDate(response.birthDateIso);
  if (!parsed.valid || !parsed.iso || !parsed.day || !parsed.month || !parsed.year) {
    return false;
  }

  let targetMember: Member | undefined;

  if (response.matchedMemberId) {
    targetMember = db.getMember(response.matchedMemberId);
  }

  // Fallback por correspondência exata única de nome dentro da unidade selecionada
  if (
    !targetMember &&
    response.unitName &&
    normalizeSearchString(response.unitName) !== normalizeSearchString('Visitante / Outra unidade')
  ) {
    const normUnit = normalizeSearchString(response.unitName);
    const unit = db
      .getUnitsByStake(response.stakeId)
      .find((u) => u.active !== false && normalizeSearchString(u.name) === normUnit);
    if (unit) {
      const normName = normalizeSearchString(response.memberName);
      const candidates = db
        .getMembers(unit.id)
        .filter((m) => normalizeSearchString(m.fullName) === normName);
      if (candidates.length === 1) {
        targetMember = candidates[0];
      }
    }
  }

  if (!targetMember) return false;

  const age = calculateAge({
    ...targetMember,
    birthDate: parsed.iso,
    birthDay: parsed.day,
    birthMonth: parsed.month,
    birthYear: parsed.year,
  });

  const nextAgeRange = age !== null ? getAgeRangeFromAge(age) : targetMember.ageRange;

  const alreadySameBirthAndAuto =
    targetMember.birthDate === parsed.iso &&
    targetMember.birthDay === parsed.day &&
    targetMember.birthMonth === parsed.month &&
    targetMember.birthYear === parsed.year &&
    targetMember.ageRange === nextAgeRange &&
    (targetMember.memberStatus === 'amigo_da_igreja' ||
      (!targetMember.attendanceGroup && !targetMember.adultOrganizationManual));

  if (alreadySameBirthAndAuto) {
    return false;
  }

  const updatedMember: Member = {
    ...targetMember,
    birthDate: parsed.iso,
    birthDay: parsed.day,
    birthMonth: parsed.month,
    birthYear: parsed.year,
    ageRange: nextAgeRange,
    ...(targetMember.memberStatus === 'amigo_da_igreja'
      ? {}
      : {
          attendanceGroup: undefined,
          adultOrganizationManual: null,
        }),
    updatedAt: new Date().toISOString(),
  };

  db.saveMember(updatedMember);
  return true;
}

function buildSessionsSnapshot(
  sessions: StakeConferenceSession[],
  selectedIds: string[]
): ConferenceFormSessionSnapshot[] {
  const map = new Map(sessions.map((s) => [s.id, s]));
  return selectedIds
    .map((id) => map.get(id))
    .filter((s): s is StakeConferenceSession => Boolean(s))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''))
    .map((s) => ({
      id: s.id,
      title: s.title,
      date: s.date,
      startTime: s.startTime,
      location: s.location,
    }));
}

/**
 * Determina se um membro deve ser excluído do snapshot público de autocomplete
 * (LGPD Art. 14 — proteção reforçada para crianças e adolescentes < 18 anos).
 */
export function isMinorMemberForPublicDirectory(
  member: Member,
  referenceDate: Date = new Date()
): boolean {
  const age = calculateAgeAtDate(member, referenceDate);
  if (age !== null && age < 18) return true;
  if (
    member.ageRange === '0-8' ||
    member.ageRange === '9-11' ||
    member.ageRange === '12-17'
  ) {
    return true;
  }
  if (
    member.attendanceGroup === 'Primária' ||
    member.attendanceGroup === 'Moças' ||
    member.attendanceGroup === 'Quóruns do Sacerdócio Aarônico'
  ) {
    return true;
  }
  return false;
}

function buildUnitDirectorySnapshot(stakeId: string): ConferenceFormUnitDirectory[] {
  const activeUnits = db
    .getUnitsByStake(stakeId)
    .filter((u) => u.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return activeUnits.map((unit) => {
    const members = db
      .getMembers(unit.id)
      .filter((m) => !isMinorMemberForPublicDirectory(m))
      .slice()
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'))
      .map((m) => ({
        ref: createOpaqueMemberRef(),
        memberId: m.id,
        fullName: m.fullName,
        gender: m.gender,
      }));
    return {
      unitId: unit.id,
      unitName: unit.name,
      members,
    };
  });
}

/**
 * Retorna os nomes das unidades marcadas para acompanhar a Sessão Geral de domingo
 * por transmissão na conferência informada.
 */
export function getConferenceTransmissionUnitNames(
  conferenceId: string,
  stakeId: string
): string[] {
  if (!conferenceId || !stakeId) return [];

  const transmissions = db
    .getStakeConferenceTransmissions(conferenceId)
    .filter((t) => t.isTransmission);
  if (transmissions.length === 0) return [];

  const activeUnitMap = new Map(
    db
      .getUnitsByStake(stakeId)
      .filter((u) => u.active !== false)
      .map((u) => [u.id, u.name])
  );

  const names = new Set<string>();
  for (const t of transmissions) {
    const unitName = activeUnitMap.get(t.unitId) || db.getUnit(t.unitId)?.name;
    if (unitName && unitName.trim()) {
      names.add(unitName.trim());
    }
  }

  return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function areTransmissionUnitListsEqual(a?: string[], b?: string[]): boolean {
  const normA = (a || []).map((item) => normalizeSearchString(item)).filter(Boolean).sort();
  const normB = (b || []).map((item) => normalizeSearchString(item)).filter(Boolean).sort();
  if (normA.length !== normB.length) return false;
  return normA.every((val, idx) => val === normB[idx]);
}

function assertConferenceFormPermission(user: User | null | undefined, stakeId: string) {
  if (user && !canManageStakeConference(user, stakeId)) {
    throw new Error('Somente a liderança autorizada da Estaca pode gerenciar formulários de confirmação.');
  }
}

export async function ensureConferenceAdminSession(
  user?: User | null,
  stakeId?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  if (!user || user.role !== 'estaca') return false;
  try {
    const canManage = canManageStakeConference(user, stakeId || user.stakeId);
    const res = await fetch('/api/conference-forms/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        role: user.role,
        stakeId: stakeId || user.stakeId,
        canManage,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function readCurrentStoredUserBestEffort(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('auth_user');
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

async function fetchAdminWithSessionRetry(
  input: RequestInfo | URL,
  init: RequestInit,
  user?: User | null,
  stakeId?: string
): Promise<Response> {
  let res = await fetch(input, init);
  if (res.status === 401) {
    const effectiveUser = user || readCurrentStoredUserBestEffort();
    const ok = await ensureConferenceAdminSession(effectiveUser, stakeId);
    if (ok) {
      res = await fetch(input, init);
    }
  }
  return res;
}

async function syncFormToServerBestEffort(
  form: ConferenceConfirmationForm,
  user?: User | null
): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    await fetchAdminWithSessionRetry(
      '/api/conference-forms',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ form }),
      },
      user,
      form.stakeId
    );
  } catch {
    // Fallback offline-safe: mantém localStorage operacional mesmo sem servidor
  }
}

async function deleteFormOnServerBestEffort(
  formId: string,
  user?: User | null,
  stakeId?: string
): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    await fetchAdminWithSessionRetry(
      `/api/conference-forms?formId=${encodeURIComponent(formId)}`,
      { method: 'DELETE' },
      user,
      stakeId
    );
  } catch {}
}

async function deleteResponseOnServerBestEffort(
  responseId: string,
  user?: User | null,
  stakeId?: string
): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    await fetchAdminWithSessionRetry(
      `/api/conference-forms?responseId=${encodeURIComponent(responseId)}`,
      { method: 'DELETE' },
      user,
      stakeId
    );
  } catch {}
}

/**
 * Cria ou atualiza um formulário de confirmação de presença (local + sincronização com servidor).
 */
export function createOrUpdateConferenceForm(
  input: SaveConferenceConfirmationFormInput,
  user?: User | null
): ConferenceConfirmationForm {
  assertConferenceFormPermission(user, input.stakeId);

  const conference = db.getStakeConferenceById(input.conferenceId);
  if (!conference || conference.stakeId !== input.stakeId) {
    throw new Error('Conferência da Estaca não encontrada.');
  }

  const title = input.title.trim();
  if (!title) {
    throw new Error('Informe um título para o formulário.');
  }

  const allSessions = db.getStakeConferenceSessions(input.conferenceId);
  const validSessionIds = Array.from(
    new Set(input.sessionIds.filter((id) => allSessions.some((s) => s.id === id)))
  );
  if (validSessionIds.length === 0) {
    throw new Error('Selecione ao menos uma sessão da conferência para vincular ao formulário.');
  }

  const activeUnits = db
    .getUnitsByStake(input.stakeId)
    .filter((u) => u.active !== false);
  const unitNames = activeUnits.map((u) => u.name);

  const rawCleanedFields = input.fields
    .map((f) => ({
      ...f,
      label: f.label.trim(),
      placeholder: f.placeholder?.trim() || undefined,
      imageUrl: f.imageUrl?.trim() || undefined,
      options: f.options?.map((o) => o.trim()).filter(Boolean),
    }))
    .filter((f) => f.systemRole || f.label.length > 0);

  const normalizedFields = ensureSystemConferenceFormFields(rawCleanedFields, unitNames);

  if (normalizedFields.some((f) => !f.label.trim())) {
    throw new Error('Todas as perguntas precisam ter um texto válido.');
  }

  const stake = db.getStake(input.stakeId);
  const existing = input.id
    ? db.getConferenceConfirmationForms(input.conferenceId).find((f) => f.id === input.id)
    : undefined;

  const now = new Date().toISOString();
  const sessionsSnapshot = buildSessionsSnapshot(allSessions, validSessionIds);
  const targetStatus = input.status || existing?.status || 'open';
  const unitDirectorySnapshot =
    getEffectiveConferenceFormStatus({ status: targetStatus, sessionsSnapshot }) === 'open'
      ? buildUnitDirectorySnapshot(input.stakeId)
      : [];
  const rawMapsUrl = input.locationMapsUrl?.trim();
  const sanitizedMapsUrl = rawMapsUrl ? sanitizePublicHttpUrl(rawMapsUrl) : undefined;
  if (rawMapsUrl && !sanitizedMapsUrl) {
    throw new Error('Informe um link válido do Google Maps (ex.: https://maps.app.goo.gl/...).');
  }

  const form: ConferenceConfirmationForm = {
    id: existing?.id || createFormId('cform'),
    token: existing?.token || createPublicToken(),
    stakeId: input.stakeId,
    stakeName: stake?.name || 'Estaca',
    conferenceId: input.conferenceId,
    conferenceTitle: conference.title,
    title,
    description: input.description?.trim() || undefined,
    locationAddress: input.locationAddress?.trim() || undefined,
    locationMapsUrl: sanitizedMapsUrl,
    headerImageUrl: input.headerImageUrl?.trim() || undefined,
    headerOgImageUrl: input.headerImageUrl?.trim()
      ? input.headerOgImageUrl?.trim() || undefined
      : undefined,
    headerImagePosition: input.headerImageUrl?.trim()
      ? clampImagePosition(input.headerImagePosition)
      : undefined,
    headerImageFit: input.headerImageUrl?.trim()
      ? input.headerImageFit === 'contain'
        ? 'contain'
        : 'cover'
      : undefined,
    themeColor: normalizeHexColor(input.themeColor || existing?.themeColor),
    themeBackgroundTone:
      input.themeBackgroundTone ||
      existing?.themeBackgroundTone ||
      DEFAULT_CONFERENCE_BACKGROUND_TONE,
    sessionIds: validSessionIds,
    sessionsSnapshot,
    transmissionUnitNames: getConferenceTransmissionUnitNames(input.conferenceId, input.stakeId),
    fields: normalizedFields,
    unitDirectorySnapshot,
    status: targetStatus,
    confirmationMessage:
      input.confirmationMessage?.trim() ||
      existing?.confirmationMessage ||
      'Sua confirmação de presença foi registrada com sucesso. Esperamos por você!',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  db.saveConferenceConfirmationForm(form);
  void syncFormToServerBestEffort(form, user);
  return form;
}

export function toggleConferenceFormStatus(
  conferenceId: string,
  formId: string,
  user?: User | null
): ConferenceConfirmationForm {
  const existing = db
    .getConferenceConfirmationForms(conferenceId)
    .find((f) => f.id === formId);
  if (!existing) {
    throw new Error('Formulário não encontrado.');
  }
  assertConferenceFormPermission(user, existing.stakeId);

  const nextStatus = existing.status === 'open' ? 'closed' : 'open';
  if (nextStatus === 'open' && isConferenceFormExpired(existing)) {
    throw new Error(
      'Este formulário expirou automaticamente após 1 dia da última sessão e não pode ser reaberto.'
    );
  }

  const updated: ConferenceConfirmationForm = {
    ...existing,
    unitDirectorySnapshot:
      nextStatus === 'closed' ? [] : buildUnitDirectorySnapshot(existing.stakeId),
    transmissionUnitNames: getConferenceTransmissionUnitNames(conferenceId, existing.stakeId),
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };
  db.saveConferenceConfirmationForm(updated);
  void syncFormToServerBestEffort(updated, user);
  return updated;
}

/**
 * Atualiza a lista de unidades em transmissão em todos os formulários desta conferência
 * e sincroniza com o servidor público para refletir alterações feitas em Responsabilidades.
 */
export function syncConferenceFormsTransmissionUnits(
  conferenceId: string,
  user?: User | null
): void {
  const existingForms = db.getConferenceConfirmationForms(conferenceId);
  if (existingForms.length === 0) return;

  const now = new Date().toISOString();
  for (const form of existingForms) {
    const nextUnits = getConferenceTransmissionUnitNames(conferenceId, form.stakeId);
    if (
      Array.isArray(form.transmissionUnitNames) &&
      areTransmissionUnitListsEqual(form.transmissionUnitNames, nextUnits)
    ) {
      continue;
    }

    const updated: ConferenceConfirmationForm = {
      ...form,
      transmissionUnitNames: nextUnits,
      updatedAt: now,
    };
    db.saveConferenceConfirmationForm(updated);
    void syncFormToServerBestEffort(updated, user);
  }
}

export function deleteConferenceForm(
  conferenceId: string,
  formId: string,
  stakeId: string,
  user?: User | null
): void {
  assertConferenceFormPermission(user, stakeId);
  const existing = db
    .getConferenceConfirmationForms(conferenceId)
    .find((f) => f.id === formId);
  if (!existing || existing.stakeId !== stakeId) return;

  db.deleteConferenceConfirmationForm(formId);
  void deleteFormOnServerBestEffort(formId, user, stakeId);
}

export function listConferenceForms(conferenceId: string): ConferenceConfirmationForm[] {
  return db
    .getConferenceConfirmationForms(conferenceId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function listConferenceResponses(
  conferenceId: string,
  formId?: string
): ConferenceConfirmationResponse[] {
  return db
    .getConferenceConfirmationResponses(conferenceId, formId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function deleteConferenceResponse(
  responseId: string,
  stakeId: string,
  user?: User | null
): void {
  assertConferenceFormPermission(user, stakeId);
  db.deleteConferenceConfirmationResponse(responseId);
  void deleteResponseOnServerBestEffort(responseId, user, stakeId);
}

/**
 * Sincroniza respostas enviadas por links públicos (outros dispositivos/navegadores)
 * para a visualização da Conferência no painel da Estaca e aplica datas de nascimento
 * confirmadas em ordem cronológica (último envio sempre prevalece).
 */
export async function syncConferenceFormsFromServer(
  conferenceId: string,
  user?: User | null
): Promise<{
  forms: ConferenceConfirmationForm[];
  responses: ConferenceConfirmationResponse[];
}> {
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const localForms = db.getConferenceConfirmationForms(conferenceId);
      const effectiveUser = user || readCurrentStoredUserBestEffort();
      const stakeId = localForms[0]?.stakeId || effectiveUser?.stakeId;

      const res = await fetchAdminWithSessionRetry(
        `/api/conference-forms?conferenceId=${encodeURIComponent(conferenceId)}`,
        { cache: 'no-store' },
        effectiveUser,
        stakeId
      );
      if (res.ok) {
        const data = (await res.json()) as {
          forms?: ConferenceConfirmationForm[];
          responses?: ConferenceConfirmationResponse[];
        };

        const serverForms = Array.isArray(data.forms) ? data.forms : [];
        const serverResponses = Array.isArray(data.responses) ? data.responses : [];

        // Garante que formulários criados localmente antes existam no servidor (já com diretório atualizado)
        const serverFormIds = new Set(serverForms.map((f) => f.id));
        for (const lf of localForms) {
          if (!serverFormIds.has(lf.id)) {
            const enriched: ConferenceConfirmationForm = {
              ...lf,
              unitDirectorySnapshot: buildUnitDirectorySnapshot(lf.stakeId),
              transmissionUnitNames: getConferenceTransmissionUnitNames(conferenceId, lf.stakeId),
            };
            void syncFormToServerBestEffort(enriched, effectiveUser);
          }
        }

        for (const sf of serverForms) {
          const localMatch = localForms.find((f) => f.id === sf.id);
          if (!localMatch || sf.updatedAt >= localMatch.updatedAt) {
            db.saveConferenceConfirmationForm(sf);
          }
        }

        // Garante que formulários já existentes recebam unidades de transmissão atualizadas
        const canManage =
          !effectiveUser ||
          (stakeId ? canManageStakeConference(effectiveUser, stakeId) : true);
        if (canManage) {
          syncConferenceFormsTransmissionUnits(conferenceId, effectiveUser);
        }

        // Ordena em ordem cronológica crescente para que a última confirmação sempre vença
        const chronological = [...serverResponses].sort((a, b) =>
          a.submittedAt.localeCompare(b.submittedAt)
        );
        const localResponseIds = new Set(
          db.getConferenceConfirmationResponses(conferenceId).map((r) => r.id)
        );
        for (const sr of chronological) {
          if (!localResponseIds.has(sr.id)) {
            db.saveConferenceConfirmationResponse(sr);
          }
          applyConfirmedBirthDateToMember(sr);
        }
      }
    } catch {}
  }

  return {
    forms: listConferenceForms(conferenceId),
    responses: listConferenceResponses(conferenceId),
  };
}

export async function fetchPublicConferenceForm(
  token: string
): Promise<PublicConferenceFormView | null> {
  if (!token) return null;

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const res = await fetch(
        `/api/conference-forms/${encodeURIComponent(token)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const payload = (await res.json()) as { form?: PublicConferenceFormView };
        if (payload.form) return payload.form;
      }
    } catch {}
  }

  // Fallback local caso o membro e o líder estejam testando no mesmo navegador offline
  const localForm = db.getConferenceConfirmationFormByToken(token);
  return localForm ? toPublicConferenceForm(localForm) : null;
}

export async function searchPublicFormMembers(
  token: string,
  unitName: string,
  query: string
): Promise<Array<{ ref: string; fullName: string }>> {
  const normQuery = normalizeSearchString(query || '');
  const normUnit = normalizeSearchString(unitName || '');
  if (!token || !normUnit || normQuery.replace(/\s/g, '').length < 3) return [];
  if (normUnit === normalizeSearchString('Visitante / Outra unidade')) return [];

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const res = await fetch(
        `/api/conference-forms/${encodeURIComponent(token)}/members?unit=${encodeURIComponent(
          unitName
        )}&q=${encodeURIComponent(query)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          members?: Array<{ ref: string; fullName: string }>;
        };
        if (Array.isArray(data.members) && data.members.length > 0) {
          return data.members;
        }
      }
    } catch {}
  }

  // Fallback local (somente se o formulário estiver no localStorage do mesmo navegador)
  const localForm = db.getConferenceConfirmationFormByToken(token);
  if (!localForm || getEffectiveConferenceFormStatus(localForm) !== 'open') return [];
  const unit = db
    .getUnitsByStake(localForm.stakeId)
    .find((u) => u.active !== false && normalizeSearchString(u.name) === normUnit);
  if (!unit) return [];

  const adultMembers = db
    .getMembers(unit.id)
    .filter((m) => !isMinorMemberForPublicDirectory(m));

  return searchByNormalizedName(adultMembers, query, 6).map((m) => ({
    ref: `local_${m.id}`,
    fullName: m.fullName,
  }));
}

export async function suggestPublicOrganization(
  token: string,
  birthDateRaw: string,
  matchedMemberRef?: string
): Promise<string | null> {
  const parsed = parseAndValidateBrazilianBirthDate(birthDateRaw);
  if (!parsed.valid) return null;

  // <= 11 anos já resolve localmente como Primária sem precisar de gênero
  const localPrimary = suggestOrganizationFromBirthDate(birthDateRaw, null);
  if (localPrimary) return localPrimary;

  if (!matchedMemberRef) return null;

  if (matchedMemberRef.startsWith('local_')) {
    const memberId = matchedMemberRef.slice('local_'.length);
    const localMember = db.getMember(memberId);
    return suggestOrganizationFromBirthDate(birthDateRaw, localMember?.gender ?? null);
  }

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const res = await fetch(
        `/api/conference-forms/${encodeURIComponent(token)}/suggest-organization`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ref: matchedMemberRef,
            birthDate: birthDateRaw,
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { organization?: string | null };
        return data.organization ?? null;
      }
    } catch {}
  }

  return null;
}

export interface PublicFormEntryInput {
  selectedSessionIds: string[];
  answers: Record<string, string | string[]>;
  matchedMemberRef?: string;
}

export async function submitPublicConferenceForm(
  token: string,
  payload:
    | (PublicFormEntryInput & { website?: string })
    | { entries: PublicFormEntryInput[]; website?: string }
): Promise<{
  ok: boolean;
  error?: string;
  confirmedSessions?: ConferenceFormSessionSnapshot[];
  confirmedPeople?: Array<{
    memberName: string;
    confirmedSessions: ConferenceFormSessionSnapshot[];
  }>;
}> {
  if (!token) {
    return { ok: false, error: 'Link do formulário inválido.' };
  }

  const rawEntries: PublicFormEntryInput[] =
    'entries' in payload && Array.isArray(payload.entries)
      ? payload.entries
      : [
          {
            selectedSessionIds:
              'selectedSessionIds' in payload ? payload.selectedSessionIds : [],
            answers: 'answers' in payload ? payload.answers : {},
            matchedMemberRef:
              'matchedMemberRef' in payload ? payload.matchedMemberRef : undefined,
          },
        ];

  if (rawEntries.length === 0 || rawEntries.length > 15) {
    return {
      ok: false,
      error:
        rawEntries.length === 0
          ? 'Adicione pelo menos uma pessoa para confirmar presença.'
          : 'É possível enviar no máximo 15 pessoas por vez.',
    };
  }

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    let notFoundOnServer = false;
    try {
      const res = await fetch(
        `/api/conference-forms/${encodeURIComponent(token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            entries: rawEntries,
            website: payload.website,
          }),
        }
      );

      let data: {
        ok?: boolean;
        error?: string;
        confirmedSessions?: ConferenceFormSessionSnapshot[];
        confirmedPeople?: Array<{
          memberName: string;
          confirmedSessions: ConferenceFormSessionSnapshot[];
        }>;
      } = {};
      try {
        data = (await res.json()) as typeof data;
      } catch {
        data = {};
      }

      if (res.ok && data.ok) {
        return {
          ok: true,
          confirmedSessions: data.confirmedSessions,
          confirmedPeople: data.confirmedPeople,
        };
      }

      if (res.status === 404) {
        notFoundOnServer = true;
      } else {
        return {
          ok: false,
          error:
            data.error ||
            'Não foi possível enviar sua confirmação agora. Tente novamente em instantes.',
        };
      }
    } catch {
      return {
        ok: false,
        error:
          'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.',
      };
    }

    if (!notFoundOnServer) {
      return {
        ok: false,
        error:
          'Não foi possível enviar sua confirmação agora. Tente novamente em instantes.',
      };
    }
  }

  // Fallback local se o formulário só existir no mesmo navegador
  const localForm = db.getConferenceConfirmationFormByToken(token);
  if (!localForm) {
    return { ok: false, error: 'Formulário não encontrado ou link expirado.' };
  }

  const nowMs = Date.now();
  const responsesToSave: ConferenceConfirmationResponse[] = [];
  const confirmedPeople: Array<{
    memberName: string;
    confirmedSessions: ConferenceFormSessionSnapshot[];
  }> = [];

  for (let idx = 0; idx < rawEntries.length; idx++) {
    const entry = rawEntries[idx];
    const validation = validateConferenceFormSubmission(
      localForm,
      entry.selectedSessionIds,
      entry.answers
    );
    if (!validation.valid) {
      const prefix = rawEntries.length > 1 ? `Pessoa ${idx + 1}: ` : '';
      return { ok: false, error: `${prefix}${validation.error}` };
    }

    const matchedMemberId = entry.matchedMemberRef?.startsWith('local_')
      ? entry.matchedMemberRef.slice('local_'.length)
      : undefined;

    const response: ConferenceConfirmationResponse = {
      id: `${createFormId('cresp')}_${idx}`,
      formId: localForm.id,
      formToken: localForm.token,
      conferenceId: localForm.conferenceId,
      stakeId: localForm.stakeId,
      memberName: validation.memberName,
      unitName: validation.unitName,
      organization: validation.organization,
      matchedMemberId,
      birthDateIso: validation.birthDateIso,
      selectedSessionIds: validation.selectedSessionIds,
      answers: validation.sanitizedAnswers,
      submittedAt: new Date(nowMs + idx).toISOString(),
    };

    responsesToSave.push(response);
    confirmedPeople.push({
      memberName: validation.memberName,
      confirmedSessions: localForm.sessionsSnapshot.filter((s) =>
        validation.selectedSessionIds.includes(s.id)
      ),
    });
  }

  for (const response of responsesToSave) {
    db.saveConferenceConfirmationResponse(response);
    applyConfirmedBirthDateToMember(response);
  }

  const allSessionIdsSet = new Set(
    responsesToSave.flatMap((r) => r.selectedSessionIds)
  );
  const confirmedSessions = localForm.sessionsSnapshot.filter((s) =>
    allSessionIdsSet.has(s.id)
  );
  return { ok: true, confirmedSessions, confirmedPeople };
}

async function uploadBlobToConferenceServer(
  blob: Blob,
  fileName: string,
  user?: User | null,
  stakeId?: string
): Promise<string> {
  if (blob.size > 1.5 * 1024 * 1024) {
    throw new Error('Mesmo após compactação, a imagem excedeu 1,5 MB. Tente outra imagem.');
  }

  const formData = new FormData();
  formData.append('file', blob, fileName);

  const res = await fetchAdminWithSessionRetry(
    '/api/conference-forms/upload',
    {
      method: 'POST',
      body: formData,
    },
    user,
    stakeId
  );

  const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Não foi possível enviar a imagem.');
  }

  return data.url;
}

/**
 * Redimensiona e converte uma imagem no cliente para WebP leve (máx 1200px, q=0.80,
 * mantendo transparência quando houver), com fallback JPEG apenas se o navegador
 * não suportar codificação WebP.
 */
export async function compressAndUploadConferenceImage(
  file: File,
  user?: User | null,
  stakeId?: string
): Promise<string> {
  const { blob, ext } = await optimizeImageToWebpBlob(file, {
    maxWidth: 1200,
    quality: 0.8,
  });
  return uploadBlobToConferenceServer(blob, `upload.${ext}`, user, stakeId);
}

/**
 * Envia a imagem de topo em WebP leve para carregamento rápido no formulário
 * e gera em paralelo uma versão compacta JPEG 1200×630 para o Link Preview (WhatsApp).
 */
export async function uploadConferenceHeaderImage(
  file: File,
  user?: User | null,
  stakeId?: string,
  options?: { positionYPercent?: number; fit?: 'cover' | 'contain' }
): Promise<{ headerImageUrl: string; headerOgImageUrl?: string }> {
  const headerImageUrl = await compressAndUploadConferenceImage(file, user, stakeId);

  let headerOgImageUrl: string | undefined;
  try {
    const ogBlob = await createOgJpegBlobFromImage(file, {
      width: 1200,
      height: 630,
      quality: 0.78,
      positionYPercent: options?.positionYPercent ?? 50,
      fit: options?.fit ?? 'cover',
    });
    if (ogBlob && ogBlob.size > 0 && ogBlob.size <= 1.5 * 1024 * 1024) {
      headerOgImageUrl = await uploadBlobToConferenceServer(
        ogBlob,
        'og-preview.jpg',
        user,
        stakeId
      );
    }
  } catch {
    // Fallback silencioso: rota /api/conference-forms/[token]/og (PNG) assume se falhar
  }

  return { headerImageUrl, headerOgImageUrl };
}

export function buildPublicFormUrl(token: string, origin?: string): string {
  const path = `/confirmar-presenca/${encodeURIComponent(token)}`;
  if (origin) return `${origin}${path}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}
