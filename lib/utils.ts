import { Member, AgeRange, Address } from './types';
import { startOfWeek, endOfWeek, isWithinInterval } from 'date-fns';
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function parseMemberBirthData(member: {
  birthDate?: string | null;
  birthDay?: number | null;
  birthMonth?: number | null;
  birthYear?: number | null;
}): {
  day: number | null;
  month: number | null;
  year: number | null;
  isFullDate: boolean;
  isPartialDate: boolean;
} {
  let day: number | null = null;
  let month: number | null = null;
  let year: number | null = null;

  if (typeof member.birthDay === 'number' && member.birthDay >= 1 && member.birthDay <= 31) {
    day = member.birthDay;
  }
  if (typeof member.birthMonth === 'number' && member.birthMonth >= 1 && member.birthMonth <= 12) {
    month = member.birthMonth;
  }
  if (typeof member.birthYear === 'number' && member.birthYear >= 1900 && member.birthYear <= new Date().getFullYear()) {
    year = member.birthYear;
  }

  if ((!day || !month || !year) && member.birthDate && typeof member.birthDate === 'string') {
    const raw = member.birthDate.trim();
    if (raw.includes('/')) {
      const parts = raw.split('/');
      if (parts.length >= 2) {
        const d = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (!isNaN(d) && d >= 1 && d <= 31 && !day) day = d;
        if (!isNaN(m) && m >= 1 && m <= 12 && !month) month = m;
      }
      if (parts.length >= 3) {
        let y = parseInt(parts[2], 10);
        if (parts[2].trim().length === 2 && !isNaN(y)) {
          const currentTwoDigits = new Date().getFullYear() % 100;
          y = y <= currentTwoDigits ? 2000 + y : 1900 + y;
        }
        if (!isNaN(y) && y >= 1900 && y <= new Date().getFullYear() && !year) year = y;
      }
    } else if (raw.includes('-')) {
      const clean = raw.split('T')[0];
      const parts = clean.split('-');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          // YYYY-MM-DD
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10);
          const d = parseInt(parts[2], 10);
          if (!isNaN(y) && y >= 1900 && y <= new Date().getFullYear() && !year) year = y;
          if (!isNaN(m) && m >= 1 && m <= 12 && !month) month = m;
          if (!isNaN(d) && d >= 1 && d <= 31 && !day) day = d;
        } else {
          // DD-MM-YYYY or DD-MM-YY
          const d = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10);
          let y = parseInt(parts[2], 10);
          if (parts[2].trim().length === 2 && !isNaN(y)) {
            const currentTwoDigits = new Date().getFullYear() % 100;
            y = y <= currentTwoDigits ? 2000 + y : 1900 + y;
          }
          if (!isNaN(d) && d >= 1 && d <= 31 && !day) day = d;
          if (!isNaN(m) && m >= 1 && m <= 12 && !month) month = m;
          if (!isNaN(y) && y >= 1900 && y <= new Date().getFullYear() && !year) year = y;
        }
      } else if (parts.length === 2) {
        const m = parseInt(parts[0], 10);
        const d = parseInt(parts[1], 10);
        if (!isNaN(m) && m >= 1 && m <= 12 && !month) month = m;
        if (!isNaN(d) && d >= 1 && d <= 31 && !day) day = d;
      }
    }
  }

  const isFullDate = !!(day && month && year);
  const isPartialDate = !!(day && month && !year);

  return { day, month, year, isFullDate, isPartialDate };
}

/**
 * Se não existir ano: não calcular idade. Retornar null.
 * Nunca retorna NaN.
 */
export function calculateAge(member: {
  birthDate?: string | null;
  birthDay?: number | null;
  birthMonth?: number | null;
  birthYear?: number | null;
}): number | null {
  const parsed = parseMemberBirthData(member);
  if (!parsed.year) return null;

  const today = new Date();
  let age = today.getFullYear() - parsed.year;

  if (parsed.month && parsed.day) {
    const currentMonth = today.getMonth() + 1;
    const currentDay = today.getDate();
    if (currentMonth < parsed.month || (currentMonth === parsed.month && currentDay < parsed.day)) {
      age -= 1;
    }
  }

  if (isNaN(age) || age < 0) return null;
  return age;
}

/**
 * Formata a idade calculada para exibição amigável.
 * Nunca exibe "0 anos". Retorna "< 1 ano" para bebês, "1 ano" para 1 ano e "X anos" para X > 1.
 * Retorna null se não houver idade informada/calculada.
 */
export function formatAge(exactAge: number | null | undefined): string | null {
  if (exactAge === null || exactAge === undefined || isNaN(exactAge) || exactAge < 0) return null;
  if (exactAge === 0) return '< 1 ano';
  if (exactAge === 1) return '1 ano';
  return `${exactAge} anos`;
}

export function getMemberAge(member: {
  birthDate?: string | null;
  birthDay?: number | null;
  birthMonth?: number | null;
  birthYear?: number | null;
}): number | null {
  return calculateAge(member);
}

export function formatMemberBirthDate(member: {
  birthDate?: string | null;
  birthDay?: number | null;
  birthMonth?: number | null;
  birthYear?: number | null;
}): string | null {
  const parsed = parseMemberBirthData(member);
  if (!parsed.day || !parsed.month) return null;
  const dd = String(parsed.day).padStart(2, '0');
  const mm = String(parsed.month).padStart(2, '0');
  if (parsed.year) {
    return `${dd}/${mm}/${parsed.year}`;
  }
  return `${dd}/${mm}`;
}

export function getAgeRangeFromAge(age: number | null): AgeRange {
  if (age === null || isNaN(age) || age < 0) return 'Não informado';
  if (age <= 8) return '0-8';
  if (age <= 11) return '9-11';
  if (age <= 17) return '12-17';
  if (age <= 30) return '18-30';
  if (age <= 45) return '31-45';
  if (age <= 59) return '46-59';
  return '60+';
}

export function getMemberAgeSummary(member: Member) {
  const parsed = parseMemberBirthData(member);
  const exactAge = calculateAge(member);
  
  const hasFullDate = exactAge !== null;
  const hasPartialDate = !hasFullDate && !!(parsed.day && parsed.month);
  
  const birthdayText = (parsed.day && parsed.month) 
    ? `${String(parsed.day).padStart(2, '0')}/${String(parsed.month).padStart(2, '0')}`
    : null;
    
  const formattedBirthDate = formatMemberBirthDate(member);
  
  let ageRange: AgeRange | null = null;
  if (member.ageRange && member.ageRange !== 'Não informado') {
    ageRange = member.ageRange;
  } else if (exactAge !== null) {
    ageRange = getAgeRangeFromAge(exactAge);
  }

  const ageText = formatAge(exactAge);

  let primaryDisplay = 'Idade não informada';
  if (hasFullDate && ageText) {
    primaryDisplay = ageText;
  } else if (hasPartialDate) {
    primaryDisplay = `Aniversário: ${birthdayText}`;
  } else if (ageRange) {
    primaryDisplay = `Faixa etária: ${ageRange}`;
  }

  return {
    hasFullDate,
    hasPartialDate,
    exactAge,
    ageText,
    birthdayText,
    formattedBirthDate,
    ageRange,
    ageRangeText: ageRange ? `Faixa etária: ${ageRange}` : null,
    primaryDisplay,
  };
}







export function formatPercent(value: number): string {
  if (isNaN(value)) return '0%';
  return `${Math.round(value * 100)}%`;
}

export function normalizeBrazilWhatsAppNumber(phone: string | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 0) return '';
  if (digits.startsWith('55') && digits.length >= 12) {
    return digits;
  }
  return `55${digits}`;
}

export function getBirthdaysForWeek(members: Member[], referenceDate: Date = new Date()): Member[] {
  const start = startOfWeek(referenceDate, { weekStartsOn: 0 }); // Sunday
  const end = endOfWeek(referenceDate, { weekStartsOn: 0 }); // Saturday

  return members.filter(m => {
    const parsed = parseMemberBirthData(m);
    if (parsed.day && parsed.month) {
      const thisYearBirthday = new Date(referenceDate.getFullYear(), parsed.month - 1, parsed.day);
      return isWithinInterval(thisYearBirthday, { start, end });
    }
    return false;
  });
}

export function getBirthdaysForMonth(members: Member[], referenceDate: Date = new Date()): Member[] {
  const currentMonth = referenceDate.getMonth();
  
  return members.filter(m => {
    const parsed = parseMemberBirthData(m);
    if (parsed.month !== null) {
      return (parsed.month - 1) === currentMonth;
    }
    return false;
  });
}



export function calculateAgeAtDate(member: import('./types').Member, referenceDate: Date = new Date()): number | null {
  const parsed = parseMemberBirthData(member);
  if (!parsed.year) return null;
  let age = referenceDate.getFullYear() - parsed.year;
  if (parsed.month && parsed.day) {
    const currentMonth = referenceDate.getMonth() + 1;
    const currentDay = referenceDate.getDate();
    if (currentMonth < parsed.month || (currentMonth === parsed.month && currentDay < parsed.day)) {
      age -= 1;
    }
  }
  if (isNaN(age) || age < 0) return null;
  return age;
}

export function resolveMemberAttendanceGroup(
  member: import('./types').Member,
  referenceDate: Date = new Date()
): import('./types').AttendanceGroup | 'Não definido' {
  // 1. Override manual (must be a valid specific group)
  if (member.attendanceGroup && member.attendanceGroup !== 'Não definido' && (member.attendanceGroup as any) !== 'Jovens' && (member.attendanceGroup as any) !== 'Adultos') {
    return member.attendanceGroup;
  }
  
  // 2. Dados legados (adultOrganizationManual)
  if (member.adultOrganizationManual === 'elders_quorum') {
    return 'Quórum de élderes';
  } else if (member.adultOrganizationManual === 'relief_society') {
    return 'Sociedade de Socorro';
  }
  
  // 3. Amigo da Igreja
  if (member.memberStatus === 'amigo_da_igreja' && member.friendInfo?.responsibleOrg && member.friendInfo.responsibleOrg !== 'Não definido') {
    if (member.friendInfo.responsibleOrg === 'elders_quorum' || member.friendInfo.responsibleOrg === 'Quórum de élderes') return 'Quórum de élderes';
    if (member.friendInfo.responsibleOrg === 'relief_society' || member.friendInfo.responsibleOrg === 'Sociedade de Socorro') return 'Sociedade de Socorro';
    if (member.friendInfo.responsibleOrg === 'Moças') return 'Moças';
    if (member.friendInfo.responsibleOrg === 'Quóruns do Sacerdócio Aarônico') return 'Quóruns do Sacerdócio Aarônico';
    if (member.friendInfo.responsibleOrg === 'Primária') return 'Primária';
  }
  
  // 4. Cálculo automático por idade e gênero
  const age = calculateAgeAtDate(member, referenceDate);
  if (age !== null) {
    if (age <= 11) return 'Primária';
    if (age >= 12 && age <= 17) {
      return member.gender === 'M' ? 'Quóruns do Sacerdócio Aarônico' : 'Moças';
    }
    if (age >= 18) {
      return member.gender === 'M' ? 'Quórum de élderes' : 'Sociedade de Socorro';
    }
  }
  
  // 5. Fallback
  return 'Não definido';
}

export function getMemberAttendanceGroup(member: import('./types').Member): import('./types').AttendanceGroup | 'Não definido' {
  return resolveMemberAttendanceGroup(member, new Date());
}

export function resolveAttendanceGroupFromSnapshot(
  record: import('./types').AttendanceRecord, 
  member?: import('./types').Member,
  sessionDateStr?: string
): import('./types').AttendanceGroup | 'Não definido' {
  if (record.attendanceGroupSnapshot && record.attendanceGroupSnapshot !== 'Não definido' && (record.attendanceGroupSnapshot as any) !== 'Jovens' && (record.attendanceGroupSnapshot as any) !== 'Adultos') {
    return record.attendanceGroupSnapshot;
  }
  
  if (record.memberAdultOrganizationSnapshot === 'elders_quorum') {
    return 'Quórum de élderes';
  } else if (record.memberAdultOrganizationSnapshot === 'relief_society') {
    return 'Sociedade de Socorro';
  }
  
  if (member) {
    let refDate: Date;
    if (sessionDateStr) {
      const ymd = sessionDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
      refDate = ymd
        ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0)
        : new Date(sessionDateStr);
    } else {
      refDate = new Date();
    }
    return resolveMemberAttendanceGroup(member, refDate);
  }
  
  return 'Não definido';
}

export function normalizeAddress(addr?: Address | string | null): Address | null {
  if (!addr) return null;
  if (typeof addr === 'string') {
    const trimmed = addr.trim();
    if (!trimmed) return null;
    return { street: trimmed };
  }
  const hasContent = Object.entries(addr).some(([_, val]) => typeof val === 'string' && val.trim().length > 0);
  return hasContent ? addr : null;
}

export interface FormattedAddressLines {
  streetLine?: string; // Rua, número
  neighborhood?: string; // Bairro
  cityState?: string; // Cidade - Estado (CEP)
  fullText: string;
}

export function formatAddressLines(addr?: Address | string | null): FormattedAddressLines | null {
  const normalized = normalizeAddress(addr);
  if (!normalized) return null;

  // 1. Rua, número, complemento
  const streetParts: string[] = [];
  if (normalized.street?.trim()) streetParts.push(normalized.street.trim());
  if (normalized.number?.trim()) streetParts.push(normalized.number.trim());
  if (normalized.complement?.trim()) streetParts.push(normalized.complement.trim());
  const streetLine = streetParts.length > 0 ? streetParts.join(', ') : undefined;

  // 2. Bairro
  const neighborhood = normalized.neighborhood?.trim() || undefined;

  // 3. Cidade - Estado (CEP)
  const cityStateParts: string[] = [];
  if (normalized.city?.trim()) cityStateParts.push(normalized.city.trim());
  if (normalized.state?.trim()) cityStateParts.push(normalized.state.trim());
  let cityState = cityStateParts.length > 0 ? cityStateParts.join(' - ') : undefined;
  if (normalized.zipCode?.trim()) {
    const zipFormatted = normalized.zipCode.trim();
    cityState = cityState ? `${cityState} (CEP: ${zipFormatted})` : `CEP: ${zipFormatted}`;
  }

  const partsForFull = [streetLine, neighborhood, cityState].filter(Boolean);
  if (partsForFull.length === 0) return null;

  return {
    streetLine,
    neighborhood,
    cityState,
    fullText: partsForFull.join(', '),
  };
}

export function getGoogleMapsUrl(addr?: Address | string | null): string | null {
  const formatted = formatAddressLines(addr);
  if (!formatted || !formatted.streetLine || !formatted.neighborhood || !formatted.cityState) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formatted.fullText)}`;
}

export { normalizarTelefoneBrasil, formatarTelefoneBrasil, formatarMascaraTelefone, isFakeOrPlaceholderPhone } from './utils/phone';
export { formatarMascaraData, validarDataBatismo } from './utils/date';
export { generateId } from './utils/id';
export { copyToClipboard } from './utils/clipboard';
export { searchMembers, normalizeSearchString, matchesNormalizedSearch } from './utils/member-search';
export { formatBrazilianPersonName, formatBrazilianFamilyName, formatCallingTitle } from './utils/name-formatting';
