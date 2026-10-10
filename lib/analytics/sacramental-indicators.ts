import { SacramentalMeetingRecord, Member, Hymn } from '../types';
import { OFFICIAL_HYMNS } from '../data/hymns';
import { getMemberAttendanceGroup } from '../utils';

export interface SpeakerParticipationItem {
  id: string;
  ataId: string;
  date: string;
  person: string;
  personId?: string;
  member?: Member;
  theme?: string;
  type: 'mensagem' | 'testemunho';
}

export interface PrayerParticipationItem {
  id: string;
  ataId: string;
  date: string;
  person: string;
  personId?: string;
  member?: Member;
  slot: 'Abertura' | 'Encerramento';
}

export interface SuggestedMemberItem {
  member: Member;
  organization: string;
  hasPhone: boolean;
}

export interface ParticipantSummaryItem {
  name: string;
  personId?: string;
  member?: Member;
  organization?: string;
  speechesCount: number;
  prayersCount: number;
  totalParticipations: number;
  lastDate: string;
  isYouth: boolean;
  isNewConvert: boolean;
}

export interface ParticipationAnalytics {
  totalMeetings: number;
  totalSpeechesCount: number;
  uniqueSpeakersCount: number;
  totalPrayersCount: number;
  uniquePrayersCount: number;
  totalParticipationsCount: number;
  uniqueParticipantsCount: number;
  youthAndConvertsCount: number;
  suggestedMembersCount: number;
  speakersList: SpeakerParticipationItem[];
  prayersList: PrayerParticipationItem[];
  participantsSummary: ParticipantSummaryItem[];
  suggestedMembers: SuggestedMemberItem[];
}

export interface HymnExecutionItem {
  ataId: string;
  date: string;
  slot: 'Abertura' | 'Sacramento' | 'Intermediário' | 'Encerramento';
  hymnNumber?: number;
  hymnTitle: string;
  hymnCategory?: string;
}

export interface HymnFrequencyItem {
  key: string;
  hymnNumber?: number;
  hymnTitle: string;
  category?: string;
  count: number;
  executions: { ataId: string; date: string; slot: string }[];
}

export interface MeetingHymnsProgram {
  ataId: string;
  date: string;
  isFastAndTestimony?: boolean;
  opening?: HymnExecutionItem;
  sacrament?: HymnExecutionItem;
  intermediate?: HymnExecutionItem;
  closing?: HymnExecutionItem;
}

export interface HymnsAnalytics {
  totalExecutions: number;
  uniqueHymnsCount: number;
  varietyRate: number; // 0 - 100
  topHymn: HymnFrequencyItem | null;
  sacramentExecutionsCount: number;
  unsungHymnsCount: number;
  ranking: HymnFrequencyItem[];
  meetingHistory: MeetingHymnsProgram[];
  unsungHymns: Hymn[];
}

/**
 * Normaliza o identificador ou nome para agrupar pessoas
 */
function getPersonKey(personId?: string, name?: string): string {
  if (personId && personId.trim()) return `id:${personId.trim()}`;
  return `name:${(name || '').toLowerCase().trim()}`;
}

/**
 * Verifica se o membro é jovem (12-17 ou organização Moças/Rapazes)
 */
function isMemberYouth(member?: Member): boolean {
  if (!member) return false;
  const group = getMemberAttendanceGroup(member);
  if (group === 'Moças' || group === 'Quóruns do Sacerdócio Aarônico') return true;
  if (member.ageRange === '12-17') return true;
  return false;
}

/**
 * Verifica se o membro é recém-converso (menos de 1 ano de batismo ou status novo_membro)
 */
function isMemberNewConvert(member?: Member, referenceDateStr?: string): boolean {
  if (!member) return false;
  if (member.memberStatus === 'novo_membro') return true;
  if (member.baptismDate) {
    try {
      const bDate = new Date(member.baptismDate);
      const refDate = referenceDateStr ? new Date(referenceDateStr) : new Date();
      const diffMs = refDate.getTime() - bDate.getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays <= 365;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Calcula os indicadores de participação em reuniões sacramentais (discursos e orações)
 */
export function calculateParticipationAnalytics(
  atas: SacramentalMeetingRecord[],
  members: Member[],
  assignedGroupId?: string | null
): ParticipationAnalytics {
  const membersById = new Map<string, Member>();
  const membersByName = new Map<string, Member>();

  members.forEach((m) => {
    membersById.set(m.id, m);
    membersByName.set(m.fullName.toLowerCase().trim(), m);
  });

  const findMember = (personId?: string, personName?: string): Member | undefined => {
    if (personId && membersById.has(personId)) return membersById.get(personId);
    if (personName && membersByName.has(personName.toLowerCase().trim())) {
      return membersByName.get(personName.toLowerCase().trim());
    }
    return undefined;
  };

  const speakersList: SpeakerParticipationItem[] = [];
  const prayersList: PrayerParticipationItem[] = [];

  const participantsMap = new Map<
    string,
    {
      name: string;
      personId?: string;
      member?: Member;
      speechesCount: number;
      prayersCount: number;
      dates: string[];
    }
  >();

  const speakerKeys = new Set<string>();
  const prayerKeys = new Set<string>();
  const allParticipantKeys = new Set<string>();

  // Ordenar atas da mais recente para a mais antiga para consistência
  const sortedAtas = [...atas].sort((a, b) => b.date.localeCompare(a.date));

  sortedAtas.forEach((ata) => {
    // 1. Discursos / Mensagens
    if (ata.messages && ata.messages.length > 0) {
      ata.messages.forEach((msg) => {
        if (!msg.person || !msg.person.trim()) return;
        const mem = findMember(msg.personId, msg.person);
        const displayName = mem?.fullName || msg.person.trim();
        const key = getPersonKey(msg.personId, displayName);

        speakerKeys.add(key);
        allParticipantKeys.add(key);

        speakersList.push({
          id: msg.id || `${ata.id}-msg-${msg.person}`,
          ataId: ata.id,
          date: ata.date,
          person: displayName,
          personId: msg.personId || mem?.id,
          member: mem,
          theme: msg.theme,
          type: msg.type || 'mensagem',
        });

        const current = participantsMap.get(key) || {
          name: displayName,
          personId: msg.personId || mem?.id,
          member: mem,
          speechesCount: 0,
          prayersCount: 0,
          dates: [],
        };
        current.speechesCount += 1;
        current.dates.push(ata.date);
        participantsMap.set(key, current);
      });
    }

    // 2. Oração de Abertura
    if (ata.openingPrayer && ata.openingPrayer.trim()) {
      const mem = findMember(ata.openingPrayerId, ata.openingPrayer);
      const displayName = mem?.fullName || ata.openingPrayer.trim();
      const key = getPersonKey(ata.openingPrayerId, displayName);

      prayerKeys.add(key);
      allParticipantKeys.add(key);

      prayersList.push({
        id: `${ata.id}-opening-prayer`,
        ataId: ata.id,
        date: ata.date,
        person: displayName,
        personId: ata.openingPrayerId || mem?.id,
        member: mem,
        slot: 'Abertura',
      });

      const current = participantsMap.get(key) || {
        name: displayName,
        personId: ata.openingPrayerId || mem?.id,
        member: mem,
        speechesCount: 0,
        prayersCount: 0,
        dates: [],
      };
      current.prayersCount += 1;
      current.dates.push(ata.date);
      participantsMap.set(key, current);
    }

    // 3. Oração de Encerramento
    if (ata.closingPrayer && ata.closingPrayer.trim()) {
      const mem = findMember(ata.closingPrayerId, ata.closingPrayer);
      const displayName = mem?.fullName || ata.closingPrayer.trim();
      const key = getPersonKey(ata.closingPrayerId, displayName);

      prayerKeys.add(key);
      allParticipantKeys.add(key);

      prayersList.push({
        id: `${ata.id}-closing-prayer`,
        ataId: ata.id,
        date: ata.date,
        person: displayName,
        personId: ata.closingPrayerId || mem?.id,
        member: mem,
        slot: 'Encerramento',
      });

      const current = participantsMap.get(key) || {
        name: displayName,
        personId: ata.closingPrayerId || mem?.id,
        member: mem,
        speechesCount: 0,
        prayersCount: 0,
        dates: [],
      };
      current.prayersCount += 1;
      current.dates.push(ata.date);
      participantsMap.set(key, current);
    }
  });

  // Consolidar resumo dos participantes
  const participantsSummary: ParticipantSummaryItem[] = Array.from(participantsMap.values()).map(
    (item) => {
      const isYouth = isMemberYouth(item.member);
      const isNewConvert = isMemberNewConvert(item.member, item.dates[0]);
      return {
        name: item.name,
        personId: item.personId,
        member: item.member,
        organization: item.member ? getMemberAttendanceGroup(item.member) : undefined,
        speechesCount: item.speechesCount,
        prayersCount: item.prayersCount,
        totalParticipations: item.speechesCount + item.prayersCount,
        lastDate: item.dates.sort().reverse()[0] || '',
        isYouth,
        isNewConvert,
      };
    }
  );

  // Ordenar participantes por número de participações decrescente, depois por nome
  participantsSummary.sort((a, b) => {
    if (b.totalParticipations !== a.totalParticipations) {
      return b.totalParticipations - a.totalParticipations;
    }
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  // Contagem de jovens e novos conversos que participaram
  const youthAndConvertsCount = participantsSummary.filter(
    (p) => p.isYouth || p.isNewConvert
  ).length;

  // Membros elegíveis para sugestão (que NÃO participaram no período)
  const participatingMemberIds = new Set<string>();
  const participatingNames = new Set<string>();

  participantsSummary.forEach((p) => {
    if (p.personId) participatingMemberIds.add(p.personId);
    participatingNames.add(p.name.toLowerCase().trim());
  });

  const suggestedMembers: SuggestedMemberItem[] = members
    .filter((m) => {
      // Filtrar membros não elegíveis
      if (m.participatesInAttendance === false) return false;
      if (m.isFriendOfChurch) return false;
      if (m.memberStatus === 'amigo_da_igreja') return false;

      // Filtrar por grupo vinculado se aplicável
      if (assignedGroupId !== undefined && assignedGroupId !== null) {
        if (m.assignedGroupId !== assignedGroupId) return false;
      }

      // Já participou no período?
      if (participatingMemberIds.has(m.id)) return false;
      if (participatingNames.has(m.fullName.toLowerCase().trim())) return false;

      return true;
    })
    .map((m) => ({
      member: m,
      organization: getMemberAttendanceGroup(m),
      hasPhone: Boolean(m.phone && m.phone.trim().length >= 8),
    }))
    .sort((a, b) => {
      // Priorizar os que têm telefone, depois alfabético
      if (a.hasPhone !== b.hasPhone) {
        return a.hasPhone ? -1 : 1;
      }
      return a.member.fullName.localeCompare(b.member.fullName, 'pt-BR');
    });

  return {
    totalMeetings: sortedAtas.length,
    totalSpeechesCount: speakersList.length,
    uniqueSpeakersCount: speakerKeys.size,
    totalPrayersCount: prayersList.length,
    uniquePrayersCount: prayerKeys.size,
    totalParticipationsCount: speakersList.length + prayersList.length,
    uniqueParticipantsCount: allParticipantKeys.size,
    youthAndConvertsCount,
    suggestedMembersCount: suggestedMembers.length,
    speakersList,
    prayersList,
    participantsSummary,
    suggestedMembers,
  };
}

/**
 * Normaliza número do hino
 */
function parseHymnNumber(val?: number | string): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = typeof val === 'number' ? val : parseInt(String(val).replace(/\D/g, ''), 10);
  return isNaN(num) || num <= 0 ? undefined : num;
}

/**
 * Encontra informações do hino oficial pelo número ou título
 */
function findOfficialHymn(num?: number, title?: string): Hymn | undefined {
  if (num !== undefined) {
    const found = OFFICIAL_HYMNS.find((h) => h.number === num);
    if (found) return found;
  }
  if (title && title.trim()) {
    const clean = title.toLowerCase().trim();
    return OFFICIAL_HYMNS.find((h) => h.title.toLowerCase().trim() === clean);
  }
  return undefined;
}

/**
 * Calcula indicadores e histórico dos hinos cantados no período
 */
export function calculateHymnsAnalytics(
  atas: SacramentalMeetingRecord[],
  officialHymns: Hymn[] = OFFICIAL_HYMNS
): HymnsAnalytics {
  const executions: HymnExecutionItem[] = [];
  const meetingHistory: MeetingHymnsProgram[] = [];

  const hymnsFrequencyMap = new Map<
    string,
    {
      key: string;
      hymnNumber?: number;
      hymnTitle: string;
      category?: string;
      count: number;
      executions: { ataId: string; date: string; slot: string }[];
    }
  >();

  // Ordenar atas da mais recente para a mais antiga
  const sortedAtas = [...atas].sort((a, b) => b.date.localeCompare(a.date));

  sortedAtas.forEach((ata) => {
    const program: MeetingHymnsProgram = {
      ataId: ata.id,
      date: ata.date,
      isFastAndTestimony: ata.isFastAndTestimony,
    };

    const registerExecution = (
      slot: 'Abertura' | 'Sacramento' | 'Intermediário' | 'Encerramento',
      rawTitle?: string,
      rawNumber?: number | string
    ): HymnExecutionItem | undefined => {
      const num = parseHymnNumber(rawNumber);
      let title = (rawTitle || '').trim();

      if (!num && !title) return undefined;

      const official = findOfficialHymn(num, title);
      if (official) {
        if (!title) title = official.title;
      }

      const execItem: HymnExecutionItem = {
        ataId: ata.id,
        date: ata.date,
        slot,
        hymnNumber: num || official?.number,
        hymnTitle: title || (official ? official.title : `Hino Nº ${num}`),
        hymnCategory: official?.category,
      };

      executions.push(execItem);

      // Chave única para agregação: número do hino se existir, senão título normalizado
      const key = execItem.hymnNumber
        ? `num:${execItem.hymnNumber}`
        : `title:${execItem.hymnTitle.toLowerCase().trim()}`;

      const current = hymnsFrequencyMap.get(key) || {
        key,
        hymnNumber: execItem.hymnNumber,
        hymnTitle: execItem.hymnTitle,
        category: execItem.hymnCategory,
        count: 0,
        executions: [],
      };
      current.count += 1;
      current.executions.push({ ataId: ata.id, date: ata.date, slot });
      hymnsFrequencyMap.set(key, current);

      return execItem;
    };

    program.opening = registerExecution('Abertura', ata.openingHymn, ata.openingHymnNumber);
    program.sacrament = registerExecution('Sacramento', ata.sacramentHymn, ata.sacramentHymnNumber);
    program.intermediate = registerExecution('Intermediário', ata.specialHymn, ata.specialHymnNumber);
    program.closing = registerExecution('Encerramento', ata.closingHymn, ata.closingHymnNumber);

    // Adiciona à linha do tempo se houver pelo menos 1 hino registrado
    if (program.opening || program.sacrament || program.intermediate || program.closing) {
      meetingHistory.push(program);
    }
  });

  const ranking: HymnFrequencyItem[] = Array.from(hymnsFrequencyMap.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.hymnNumber && b.hymnNumber) return a.hymnNumber - b.hymnNumber;
    return a.hymnTitle.localeCompare(b.hymnTitle, 'pt-BR');
  });

  const totalExecutions = executions.length;
  const uniqueHymnsCount = hymnsFrequencyMap.size;
  const varietyRate =
    totalExecutions > 0 ? Math.round((uniqueHymnsCount / totalExecutions) * 100) : 0;

  // Hino mais cantado
  const topHymn = ranking.length > 0 ? ranking[0] : null;

  // Contagem de hinos sacramentais cantados
  const sacramentExecutionsCount = executions.filter((e) => e.slot === 'Sacramento').length;

  // Números de hinos cantados no período
  const sungNumbers = new Set<number>();
  executions.forEach((e) => {
    if (e.hymnNumber) sungNumbers.add(e.hymnNumber);
  });

  // Hinos oficiais nunca cantados neste período (sugestões para variar)
  const unsungHymns = officialHymns.filter((h) => !sungNumbers.has(h.number));

  return {
    totalExecutions,
    uniqueHymnsCount,
    varietyRate,
    topHymn,
    sacramentExecutionsCount,
    unsungHymnsCount: unsungHymns.length,
    ranking,
    meetingHistory,
    unsungHymns,
  };
}
