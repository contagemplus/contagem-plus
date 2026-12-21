import { UnitConference, Unit, UnitProfile, LeadershipPosition } from '../types';
import { db } from '../storage';
import { formatarMascaraTelefone } from '../utils';
import { getBishopricCallingsForUnit } from './stake-management';

export interface BishopricLeaderContact {
  role: string;
  name: string;
  phone?: string;
  formattedPhone?: string;
  whatsappUrl?: string;
}

export interface UnitProfileSummary {
  unitId: string;
  unitName: string;
  unitType: string;
  meetingTime: string;
  locationText: string;
  mapUrl?: string;
  onlineUrl?: string;
  bishopricLeaders: BishopricLeaderContact[];
  hasCompleteAddress: boolean;
  hasLeadersWithPhone: boolean;
}

export interface UnitConferenceDetails {
  conference: UnitConference;
  unit: Unit;
  profile?: UnitProfile;
  displayDate: string; // Ex: "15/03/2026"
  fullDisplayDate: string; // Ex: "Domingo, 15 de Março de 2026"
  meetingTime: string;
  locationText: string;
  mapUrl?: string;
  onlineUrl?: string;
  bishopricLeaders: BishopricLeaderContact[];
}

export interface MonthConferenceGroup {
  month: number; // 1 a 12
  monthName: string; // "Janeiro", "Fevereiro", ...
  year: number;
  conferences: UnitConferenceDetails[];
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/**
 * Converte um número de telefone em URL direta para WhatsApp web / app (wa.me)
 */
export function buildWhatsAppUrl(phone?: string): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  if (!digits || digits.length < 8) return undefined;

  // Se já tem código do país 55 e tem mais de 11 dígitos
  if (digits.startsWith('55') && digits.length >= 12) {
    return `https://wa.me/${digits}`;
  }

  // Se for celular brasileiro (ex: 31985253175 -> 11 dígitos, ou 3185253175 -> 10 dígitos)
  return `https://wa.me/55${digits}`;
}

/**
 * Monta o endereço formatado e amigável da unidade a partir do seu perfil
 */
export function formatUnitLocation(profile?: UnitProfile): { text: string; mapUrl?: string; isComplete: boolean } {
  if (!profile || !profile.location) {
    return { text: 'Endereço não cadastrado no perfil da unidade', isComplete: false };
  }

  const loc = profile.location;
  const parts: string[] = [];

  if (loc.street) {
    let streetPart = loc.street;
    if (loc.number) streetPart += `, ${loc.number}`;
    if (loc.complement) streetPart += ` - ${loc.complement}`;
    parts.push(streetPart);
  } else if (loc.addressLine1) {
    parts.push(loc.addressLine1);
  }

  if (loc.neighborhood) {
    parts.push(loc.neighborhood);
  }

  if (loc.city) {
    let cityPart = loc.city;
    if (loc.state) cityPart += ` - ${loc.state}`;
    parts.push(cityPart);
  } else if (loc.addressLine2) {
    parts.push(loc.addressLine2);
  }

  if (loc.zipCode) {
    parts.push(`CEP ${loc.zipCode}`);
  }

  const text = parts.length > 0 ? parts.join(', ') : 'Endereço não cadastrado no perfil da unidade';
  const isComplete = Boolean((loc.street || loc.addressLine1) && (loc.city || loc.addressLine2));

  return {
    text,
    mapUrl: loc.mapUrl,
    isComplete,
  };
}

/**
 * Puxa os líderes do bispado / presidência do ramo com seus respectivos números de telefone e links do WhatsApp
 */
export function getBishopricLeadersForUnit(unitId: string, store = db): BishopricLeaderContact[] {
  const leaders: BishopricLeaderContact[] = [];
  const profile = store.getUnitProfile(unitId);

  // 1. Tentar obter pelo perfil da unidade (LeadershipGroup)
  if (profile && profile.leadership) {
    const bishopricGroup = profile.leadership.find(g => {
      const name = g.groupName.toLowerCase();
      return name.includes('bispado') || name.includes('presid') || name.includes('presidência');
    }) || profile.leadership[0];

    if (bishopricGroup && bishopricGroup.positions) {
      for (const pos of bishopricGroup.positions) {
        if (!pos.isOpen && pos.name) {
          let phone = pos.phone || pos.phoneSnapshot;

          // Se não encontrou telefone no profile, busca no Member ou conta
          if (!phone && pos.memberId) {
            const member = store.getMember(pos.memberId);
            if (member && member.phone) {
              phone = member.phone;
            }
          }

          leaders.push({
            role: pos.title,
            name: pos.name,
            phone: phone || undefined,
            formattedPhone: phone ? formatarMascaraTelefone(phone) : undefined,
            whatsappUrl: buildWhatsAppUrl(phone),
          });
        }
      }
    }
  }

  // 2. Se a lista estiver vazia, tenta pelos chamados atribuídos da unidade
  if (leaders.length === 0) {
    const bishopricCallings = getBishopricCallingsForUnit(unitId, undefined, store);
    for (const c of bishopricCallings) {
      if (c.memberName) {
        let phone: string | undefined = undefined;
        if (c.account && c.account.phone) {
          phone = c.account.phone;
        } else if (c.memberId) {
          const m = store.getMember(c.memberId);
          if (m?.phone) phone = m.phone;
        }

        leaders.push({
          role: c.title,
          name: c.memberName,
          phone,
          formattedPhone: phone ? formatarMascaraTelefone(phone) : undefined,
          whatsappUrl: buildWhatsAppUrl(phone),
        });
      }
    }
  }

  return leaders;
}

/**
 * Retorna o resumo consolidado do perfil da unidade para a tela de edição
 */
export function getUnitProfileSummaryForConference(unitId: string, store = db): UnitProfileSummary {
  const unit = store.getUnit(unitId);
  const profile = store.getUnitProfile(unitId);
  const loc = formatUnitLocation(profile);
  const leaders = getBishopricLeadersForUnit(unitId, store);

  return {
    unitId,
    unitName: unit?.name || 'Unidade',
    unitType: profile?.unitType || (unit?.name.toLowerCase().includes('ramo') ? 'ramo' : 'ala'),
    meetingTime: profile?.sacramentMeeting?.time || '09:00',
    locationText: loc.text,
    mapUrl: loc.mapUrl,
    onlineUrl: profile?.sacramentMeeting?.onlineUrl,
    bishopricLeaders: leaders,
    hasCompleteAddress: loc.isComplete,
    hasLeadersWithPhone: leaders.some(l => Boolean(l.phone)),
  };
}

/**
 * Enriquece uma conferência com todos os detalhes da unidade, perfil, local e liderança
 */
export function getUnitConferenceDetails(conference: UnitConference, store = db): UnitConferenceDetails {
  const unit = store.getUnit(conference.unitId) || {
    id: conference.unitId,
    name: 'Unidade Desconhecida',
    active: true,
    stakeId: conference.stakeId,
  };
  const profile = store.getUnitProfile(conference.unitId);
  const loc = formatUnitLocation(profile);
  const leaders = getBishopricLeadersForUnit(conference.unitId, store);

  // Formatação da data
  let displayDate = conference.date;
  let fullDisplayDate = conference.date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(conference.date)) {
    const [y, m, d] = conference.date.split('-').map(Number);
    displayDate = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
    const dateObj = new Date(y, m - 1, d);
    const dayNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const dayName = dayNames[dateObj.getDay()] || 'Domingo';
    const monthName = MONTH_NAMES[m - 1] || '';
    fullDisplayDate = `${dayName}, ${d} de ${monthName} de ${y}`;
  }

  const meetingTime = conference.time || profile?.sacramentMeeting?.time || '09:00';
  const locationText = conference.customLocation || loc.text;
  const onlineUrl = conference.customOnlineUrl || profile?.sacramentMeeting?.onlineUrl;

  return {
    conference,
    unit,
    profile,
    displayDate,
    fullDisplayDate,
    meetingTime,
    locationText,
    mapUrl: loc.mapUrl,
    onlineUrl,
    bishopricLeaders: leaders,
  };
}

/**
 * Lista os anos que possuem conferências cadastradas (sempre inclui o ano corrente)
 */
export function getAvailableConferenceYears(stakeId: string, store = db): number[] {
  const currentYear = new Date().getFullYear();
  const conferences = store.getUnitConferences(stakeId);
  const yearsSet = new Set<number>([currentYear]);

  for (const c of conferences) {
    if (c.date && /^\d{4}/.test(c.date)) {
      const y = parseInt(c.date.substring(0, 4), 10);
      if (!isNaN(y)) {
        yearsSet.add(y);
      }
    }
  }

  return Array.from(yearsSet).sort((a, b) => b - a);
}

/**
 * Retorna as conferências das unidades agrupadas por mês para um ano específico.
 * REGRA ESSENCIAL: Somente meses que possuem conferências agendadas são retornados!
 */
export function getUnitConferencesGroupedByMonth(
  stakeId: string,
  year: number,
  store = db
): MonthConferenceGroup[] {
  const allConferences = store.getUnitConferences(stakeId);

  // Filtrar apenas do ano especificado
  const yearConferences = allConferences.filter(c => {
    if (!c.date) return false;
    return c.date.startsWith(`${year}-`);
  });

  // Ordenar cronologicamente
  yearConferences.sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return (a.time || '').localeCompare(b.time || '');
  });

  // Agrupar por mês
  const mapByMonth = new Map<number, UnitConferenceDetails[]>();

  for (const c of yearConferences) {
    const monthNumber = parseInt(c.date.split('-')[1], 10);
    if (!monthNumber || monthNumber < 1 || monthNumber > 12) continue;

    if (!mapByMonth.has(monthNumber)) {
      mapByMonth.set(monthNumber, []);
    }
    mapByMonth.get(monthNumber)!.push(getUnitConferenceDetails(c, store));
  }

  // Ordenar os meses cronologicamente de 1 a 12
  const sortedMonths = Array.from(mapByMonth.keys()).sort((a, b) => a - b);

  return sortedMonths.map(month => ({
    month,
    monthName: MONTH_NAMES[month - 1],
    year,
    conferences: mapByMonth.get(month)!,
  }));
}

/**
 * Salva ou cria uma conferência de unidade
 */
export function saveUnitConference(
  input: {
    id?: string;
    stakeId: string;
    unitId: string;
    date: string;
    time?: string;
    customLocation?: string;
    customOnlineUrl?: string;
    notes?: string;
  },
  store = db
): UnitConference {
  const id = input.id || `uc_${input.unitId}_${input.date.replace(/-/g, '')}_${Date.now()}`;
  const now = new Date().toISOString();

  const existing = input.id ? store.getUnitConference(input.id) : undefined;

  const entity: UnitConference = {
    id,
    stakeId: input.stakeId,
    unitId: input.unitId,
    date: input.date,
    time: input.time || undefined,
    customLocation: input.customLocation || undefined,
    customOnlineUrl: input.customOnlineUrl || undefined,
    notes: input.notes || undefined,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  store.saveUnitConference(entity);
  return entity;
}

/**
 * Exclui uma conferência de unidade
 */
export function deleteUnitConference(id: string, store = db): void {
  store.deleteUnitConference(id);
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalIsoDate(dateIso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateIso || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

/**
 * Valida se uma data ISO (`YYYY-MM-DD`) corresponde a um domingo válido no calendário local.
 */
export function isSundayIsoDate(dateIso: string): boolean {
  const dt = parseLocalIsoDate(dateIso);
  return Boolean(dt && dt.getDay() === 0);
}

/**
 * Retorna o rótulo canônico ("Conferência da Ala" ou "Conferência do Ramo").
 */
export function getUnitConferenceLabel(unitName?: string, unitType?: string): string {
  if (unitType?.toLowerCase() === 'ramo' || unitName?.toLowerCase().includes('ramo')) {
    return 'Conferência do Ramo';
  }
  return 'Conferência da Ala';
}

/**
 * Classifica a data da conferência em relação à data de referência (hoje local por padrão).
 */
export function getUnitConferenceDateStatus(
  dateIso: string,
  referenceDateIso = getLocalTodayIso()
): 'past' | 'today' | 'upcoming' {
  if (dateIso === referenceDateIso) return 'today';
  return dateIso < referenceDateIso ? 'past' : 'upcoming';
}

/**
 * Lista todas as conferências cadastradas para uma unidade específica, em ordem cronológica.
 */
export function getUnitConferencesForUnit(
  unitId: string,
  store = db
): UnitConferenceDetails[] {
  if (!unitId) return [];
  const unit = store.getUnit(unitId);
  const stakeId = unit?.stakeId || 's1';

  return store
    .getUnitConferences(stakeId)
    .filter((c) => c.unitId === unitId)
    .slice()
    .sort((a, b) => {
      const dateCmp = (a.date || '').localeCompare(b.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (a.time || '').localeCompare(b.time || '');
    })
    .map((c) => getUnitConferenceDetails(c, store));
}

/**
 * Retorna os detalhes da conferência da unidade caso exista na data exata (`YYYY-MM-DD`).
 */
export function getUnitConferenceForDate(
  unitId: string,
  dateIso: string,
  store = db
): UnitConferenceDetails | null {
  if (!unitId || !dateIso) return null;
  const list = getUnitConferencesForUnit(unitId, store);
  return list.find((item) => item.conference.date === dateIso) || null;
}

/**
 * Retorna a próxima conferência agendada para a unidade a partir da data de referência
 * (opcionalmente limitada a `maxDaysAhead` dias à frente).
 */
export function getUpcomingUnitConference(
  unitId: string,
  referenceDateIso = getLocalTodayIso(),
  maxDaysAhead?: number,
  store = db
): UnitConferenceDetails | null {
  const refDate = parseLocalIsoDate(referenceDateIso);
  const list = getUnitConferencesForUnit(unitId, store).filter(
    (item) => item.conference.date >= referenceDateIso
  );

  if (list.length === 0) return null;
  const next = list[0];

  if (typeof maxDaysAhead === 'number' && refDate) {
    const nextDate = parseLocalIsoDate(next.conference.date);
    if (!nextDate) return null;
    const diffDays = Math.round((nextDate.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays > maxDaysAhead) return null;
  }

  return next;
}
