import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Member, SacramentalMeetingRecord } from '../types';
import { OFFICIAL_HYMNS } from '../data/hymns';
import { isMemberNewConvert, isMemberYouth } from '../analytics/sacramental-indicators';
import {
  SACRAMENTAL_DEMO_SEED_PREFIX,
  SACRAMENTAL_MINUTES_KEY,
  SACRAMENTAL_WELCOME_TEMPLATES_KEY,
} from '../storage/keys';
import { CORRUPTED_ATAS_BACKUP_KEY } from '../storage/validation';
import { emitStorageMutation, setMutationBusSuspended } from '../storage/mutation-bus';

const STORAGE_KEY = SACRAMENTAL_MINUTES_KEY;
const DEMO_SEED_FLAG_PREFIX = SACRAMENTAL_DEMO_SEED_PREFIX;
export const SACRAMENTAL_MINUTES_UPDATED_EVENT = 'contagem:sacramental-minutes-updated';

let cachedMinutesRaw: string | null = null;
let cachedMinutesList: SacramentalMeetingRecord[] = [];
let storageListenerAttached = false;

function dispatchStorageError(error: unknown, message: string) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('contagem_storage_error', { detail: { error, message } }));
  }
}

function ensureMinutesStorageListener() {
  if (typeof window === 'undefined' || storageListenerAttached) return;
  storageListenerAttached = true;
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      cachedMinutesRaw = null;
      cachedMinutesList = [];
      emitSacramentalMinutesUpdated();
    }
  });
}

function readAllSacramentalMinutes(): SacramentalMeetingRecord[] {
  if (typeof window === 'undefined') return [];
  ensureMinutesStorageListener();
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    cachedMinutesRaw = null;
    cachedMinutesList = [];
    return cachedMinutesList;
  }
  if (raw === cachedMinutesRaw) {
    return cachedMinutesList;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Formato inválido de atas sacramentais (esperado array).');
    }
    cachedMinutesRaw = raw;
    cachedMinutesList = parsed as SacramentalMeetingRecord[];
    return cachedMinutesList;
  } catch (err) {
    try {
      localStorage.setItem(CORRUPTED_ATAS_BACKUP_KEY, raw);
    } catch {
      // Ignora erro de quota ao preservar cópia bruta
    }
    dispatchStorageError(
      err,
      'Atas sacramentais corrompidas detectadas. Uma cópia bruta foi preservada para recuperação.'
    );
    cachedMinutesRaw = raw;
    cachedMinutesList = [];
    return cachedMinutesList;
  }
}

function emitSacramentalMinutesUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SACRAMENTAL_MINUTES_UPDATED_EVENT));
  }
}

export function formatAtaDate(
  dateStr: string,
  formatStr = "dd 'de' MMMM 'de' yyyy"
): string {
  try {
    const safeStr = dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`;
    return format(parseISO(safeStr), formatStr, { locale: ptBR });
  } catch {
    return dateStr;
  }
}

export function resolveAtaUnitDisplay(
  unit?: { id?: string; name?: string } | null,
  profile?: { unitType?: string } | null
): { unitType: 'ala' | 'ramo'; fullUnitName: string; cleanName: string } {
  const lowerName = unit?.name?.toLowerCase() || '';
  let detectedType: 'ala' | 'ramo' = 'ala';
  if (profile?.unitType === 'ramo' || (!profile?.unitType && lowerName.startsWith('ramo'))) {
    detectedType = 'ramo';
  } else if (profile?.unitType === 'ala' || (!profile?.unitType && lowerName.startsWith('ala'))) {
    detectedType = 'ala';
  }
  const resolved = SacramentalMinutesService.resolveUnitInfo(
    unit?.id || '',
    unit?.name,
    detectedType
  );
  return resolved;
}

export const SacramentalMinutesService = {
  getAll: (unitId: string, groupId?: string | null): SacramentalMeetingRecord[] => {
    if (typeof window === 'undefined') return [];
    try {
      const atas = readAllSacramentalMinutes();
      if (atas.length === 0) return [];
      return atas
        .filter(a => {
          if (a.unitId !== unitId) return false;
          if (groupId === undefined) return true;
          if (groupId === null) return !a.groupId;
          return a.groupId === groupId;
        })
        .sort((a, b) => b.date.localeCompare(a.date));
    } catch (e) {
      return [];
    }
  },

  getById: (unitId: string, id: string): SacramentalMeetingRecord | undefined => {
    return SacramentalMinutesService.getAll(unitId).find(a => a.id === id);
  },

  getByDate: (unitId: string, dateStr: string, groupId?: string | null): SacramentalMeetingRecord | undefined => {
    return SacramentalMinutesService.getAll(unitId, groupId).find(a => a.date === dateStr);
  },

  save: (
    record: SacramentalMeetingRecord,
    options?: { expectedVersion?: number; expectedUpdatedAt?: string }
  ) => {
    if (typeof window === 'undefined') return;
    try {
      const atas = [...readAllSacramentalMinutes()];
      const index = atas.findIndex(a => a.id === record.id);
      const existing = index >= 0 ? atas[index] : undefined;
      if (existing) {
        if (
          options?.expectedVersion !== undefined &&
          (existing._version ?? 0) !== options.expectedVersion
        ) {
          throw new Error(
            'CONCURRENCY_CONFLICT: Esta ata foi modificada em outra aba. Recarregue antes de salvar novamente.'
          );
        }
        if (
          options?.expectedUpdatedAt !== undefined &&
          existing.updatedAt &&
          existing.updatedAt !== options.expectedUpdatedAt
        ) {
          throw new Error(
            'CONCURRENCY_CONFLICT: Esta ata foi modificada em outra aba. Recarregue antes de salvar novamente.'
          );
        }
      }
      const recordGroupId = record.groupId || null;
      const duplicate = atas.find(
        a =>
          a.id !== record.id &&
          a.unitId === record.unitId &&
          (a.groupId || null) === recordGroupId &&
          a.date === record.date
      );
      if (duplicate) {
        throw new Error('Já existe uma ata sacramental cadastrada para este domingo.');
      }
      const savedRecord: SacramentalMeetingRecord = {
        ...record,
        _version: (existing?._version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      if (index >= 0) {
        atas[index] = savedRecord;
      } else {
        atas.push(savedRecord);
      }
      const serialized = JSON.stringify(atas);
      localStorage.setItem(STORAGE_KEY, serialized);
      cachedMinutesRaw = serialized;
      cachedMinutesList = atas;
      emitSacramentalMinutesUpdated();
      emitStorageMutation({ type: 'save_sacramental_minute', record: { ...savedRecord } });
    } catch (e) {
      if (!(e instanceof Error) || !e.message.startsWith('CONCURRENCY_CONFLICT')) {
        dispatchStorageError(e, 'Falha ao salvar ata sacramental no armazenamento local.');
      }
      console.error(e);
      throw e;
    }
  },

  delete: (id: string) => {
    if (typeof window === 'undefined') return;
    try {
      const atas = readAllSacramentalMinutes();
      if (atas.length === 0) return;
      const filtered = atas.filter(a => a.id !== id);
      const serialized = JSON.stringify(filtered);
      localStorage.setItem(STORAGE_KEY, serialized);
      cachedMinutesRaw = serialized;
      cachedMinutesList = filtered;
      emitSacramentalMinutesUpdated();
      emitStorageMutation({ type: 'delete_sacramental_minute', id });
    } catch (e) {
      dispatchStorageError(e, 'Falha ao excluir ata sacramental do armazenamento local.');
      console.error(e);
      throw e;
    }
  },

  replaceWithRemoteMinutes: (minutes: SacramentalMeetingRecord[]) => {
    if (typeof window === 'undefined') return;
    setMutationBusSuspended(true);
    try {
      const serialized = JSON.stringify(minutes);
      localStorage.setItem(STORAGE_KEY, serialized);
      cachedMinutesRaw = serialized;
      cachedMinutesList = minutes;
      emitSacramentalMinutesUpdated();
    } catch {
      // Ignora erro de quota ao cachear atas remotas
    } finally {
      setMutationBusSuspended(false);
    }
  },

  clearRemoteMinutes: () => {
    if (typeof window === 'undefined') return;
    setMutationBusSuspended(true);
    try {
      localStorage.removeItem(STORAGE_KEY);
      cachedMinutesRaw = null;
      cachedMinutesList = [];
      emitSacramentalMinutesUpdated();
    } catch {
      // Ignora erro ao limpar atas remotas no logout
    } finally {
      setMutationBusSuspended(false);
    }
  },

  formatHymnDisplay: (number?: number, title?: string): string => {
    if (number && title) {
      // Check if title already starts with the number
      if (title.trim().startsWith(number.toString())) {
        return title;
      }
      return `Nº ${number} — ${title}`;
    }
    if (title) return title;
    return '—';
  },

  getUnitMeetingTitle: (ata: { unitName?: string; unitType?: 'ala' | 'ramo'; groupName?: string; groupId?: string }): string => {
    if (ata.groupName) {
      return `Ata da Reunião Sacramental - ${ata.groupName}`;
    }
    const isBranch = ata.unitType === 'ramo' || (ata.unitName ? ata.unitName.toLowerCase().startsWith('ramo') : false);
    const cleanName = ata.unitName ? ata.unitName.replace(/^(ala|ramo)\s+/i, '').trim() : '';
    if (isBranch) {
      return cleanName ? `Ata da Reunião Sacramental do Ramo ${cleanName}` : 'Ata da Reunião Sacramental do Ramo';
    }
    return cleanName ? `Ata da Reunião Sacramental da Ala ${cleanName}` : 'Ata da Reunião Sacramental da Ala';
  },

  resolveUnitInfo: (unitId: string, unitName?: string, unitType?: 'ala' | 'ramo'): { unitType: 'ala' | 'ramo'; fullUnitName: string; cleanName: string } => {
    let type: 'ala' | 'ramo' = unitType || 'ala';
    let baseName = unitName || '';
    
    const cleanName = baseName.replace(/^(ala|ramo)\s+/i, '').trim();
    const typeLabel = type === 'ramo' ? 'Ramo' : 'Ala';
    const fullUnitName = cleanName ? `${typeLabel} ${cleanName}` : (baseName || typeLabel);
    return { unitType: type, fullUnitName, cleanName };
  },

  ensureDemoMinutesForUnit: (unitId: string, members: Member[]): boolean => {
    if (typeof window === 'undefined' || unitId !== 'u1') return false;

    const flagKey = `${DEMO_SEED_FLAG_PREFIX}${unitId}`;
    try {
      if (localStorage.getItem(flagKey) === 'true') return false;

      const raw = localStorage.getItem(STORAGE_KEY);
      const existingAtas: SacramentalMeetingRecord[] = raw ? JSON.parse(raw) : [];
      const existingDates = new Set(
        existingAtas
          .filter((a) => a.unitId === unitId && !a.groupId)
          .map((a) => a.date)
      );

      const eligibleMembers = members.filter(
        (m) =>
          m.unitId === unitId &&
          m.participatesInAttendance !== false &&
          !m.isFriendOfChurch &&
          m.memberStatus !== 'amigo_da_igreja'
      );

      const youthPool = eligibleMembers.filter(
        (m) => isMemberYouth(m) && !isMemberNewConvert(m)
      );
      const convertPool = eligibleMembers.filter((m) => isMemberNewConvert(m));
      const adultPool = eligibleMembers.filter(
        (m) => !isMemberYouth(m) && !isMemberNewConvert(m)
      );
      const maleAdults = adultPool.filter((m) => m.gender === 'M');
      const femaleAdults = adultPool.filter((m) => m.gender === 'F');

      const pickFrom = (
        pool: Member[],
        index: number,
        fallbackName: string,
        altPool: Member[] = adultPool.length > 0 ? adultPool : eligibleMembers
      ): { name: string; id?: string } => {
        if (pool.length > 0) {
          const m = pool[index % pool.length];
          return { name: m.fullName, id: m.id };
        }
        if (altPool.length > 0) {
          const m = altPool[index % altPool.length];
          return { name: m.fullName, id: m.id };
        }
        return { name: fallbackName };
      };

      const hymnByNum = (num: number) => {
        const found = OFFICIAL_HYMNS.find((h) => h.number === num);
        return {
          title: found?.title || `Hino ${num}`,
          number: num,
          id: found?.id,
        };
      };

      const bishop = pickFrom(maleAdults, 0, 'Carlos Mendes', eligibleMembers);
      const counselor1 = pickFrom(maleAdults, 1, 'Roberto Alves', eligibleMembers);
      const counselor2 = pickFrom(maleAdults, 2, 'Marcelo Lima', eligibleMembers);
      const chorister1 = pickFrom(femaleAdults, 0, 'Patrícia Costa', eligibleMembers);
      const organist1 = pickFrom(femaleAdults, 1, 'Fernanda Rocha', eligibleMembers);

      const nowIso = new Date().toISOString();

      const buildRecord = (spec: {
        id: string;
        date: string;
        isFastAndTestimony: boolean;
        presided: { name: string; id?: string };
        conducted: { name: string; id?: string };
        welcome: string;
        announcements: string;
        openingHymnNum: number;
        openingPrayer: { name: string; id?: string };
        sacramentHymnNum: number;
        specialHymnNum?: number;
        specialAfterIdx?: number;
        closingHymnNum: number;
        closingPrayer: { name: string; id?: string };
        messages: {
          id: string;
          person: { name: string; id?: string };
          type: 'mensagem' | 'testemunho';
          theme?: string;
          expectedTime?: string;
        }[];
      }): SacramentalMeetingRecord => {
        const oh = hymnByNum(spec.openingHymnNum);
        const sh = hymnByNum(spec.sacramentHymnNum);
        const sp = spec.specialHymnNum ? hymnByNum(spec.specialHymnNum) : undefined;
        const ch = hymnByNum(spec.closingHymnNum);

        return {
          id: spec.id,
          unitId: 'u1',
          unitName: 'Ala Barreiro',
          unitType: 'ala',
          date: spec.date,
          time: '10:00',
          presidedBy: spec.presided.name,
          presidedById: spec.presided.id,
          conductedBy: spec.conducted.name,
          conductedById: spec.conducted.id,
          isFastAndTestimony: spec.isFastAndTestimony,
          welcomeAndAcknowledgments: spec.welcome,
          announcements: spec.announcements,
          chorister: chorister1.name,
          choristerId: chorister1.id,
          organist: organist1.name,
          organistId: organist1.id,
          openingHymn: oh.title,
          openingHymnNumber: oh.number,
          openingHymnId: oh.id,
          openingPrayer: spec.openingPrayer.name,
          openingPrayerId: spec.openingPrayer.id,
          releases: [],
          sustainings: [],
          ordinations: [],
          welcomes: [],
          sacramentHymn: sh.title,
          sacramentHymnNumber: sh.number,
          sacramentHymnId: sh.id,
          messages: spec.messages.map((m) => ({
            id: m.id,
            person: m.person.name,
            personId: m.person.id,
            type: m.type,
            theme: m.theme || '',
            expectedTime: m.expectedTime || '',
          })),
          specialHymn: sp?.title,
          specialHymnNumber: sp?.number,
          specialHymnId: sp?.id,
          specialHymnAfterMessageIndex: spec.specialAfterIdx ?? 0,
          closingHymn: ch.title,
          closingHymnNumber: ch.number,
          closingHymnId: ch.id,
          closingPrayer: spec.closingPrayer.name,
          closingPrayerId: spec.closingPrayer.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      };

      const demoRecords: SacramentalMeetingRecord[] = [
        buildRecord({
          id: 'ata_demo_u1_2026_10_04',
          date: '2026-10-04',
          isFastAndTestimony: true,
          presided: bishop,
          conducted: bishop,
          welcome: 'Boas-vindas a todos os irmãos, jovens, visitantes e novos membros presentes neste domingo de jejum.',
          announcements: 'Conferência da Estaca no próximo domingo às 10h00.',
          openingHymnNum: 1,
          openingPrayer: pickFrom(youthPool, 0, 'Lucas Silva'),
          sacramentHymnNum: 112,
          closingHymnNum: 195,
          closingPrayer: pickFrom(adultPool, 0, 'Paulo Ferreira'),
          messages: [
            {
              id: 'demo_msg_1004_1',
              person: pickFrom(youthPool, 1, 'Beatriz Martins'),
              type: 'testemunho',
            },
            {
              id: 'demo_msg_1004_2',
              person: pickFrom(convertPool, 0, 'Mariana Souza'),
              type: 'testemunho',
            },
            {
              id: 'demo_msg_1004_3',
              person: pickFrom(adultPool, 1, 'Marcos Ribeiro'),
              type: 'testemunho',
            },
            {
              id: 'demo_msg_1004_4',
              person: pickFrom(adultPool, 2, 'Juliana Gomes'),
              type: 'testemunho',
            },
          ],
        }),
        buildRecord({
          id: 'ata_demo_u1_2026_10_18',
          date: '2026-10-18',
          isFastAndTestimony: false,
          presided: bishop,
          conducted: counselor1,
          welcome: 'Agradecemos a presença de todos os irmãos e visitantes na reunião sacramental.',
          announcements: 'Atividade conjunta dos Rapazes e Moças na sexta-feira às 19h30.',
          openingHymnNum: 9,
          openingPrayer: pickFrom(convertPool, 1, 'Rafael Duarte'),
          sacramentHymnNum: 108,
          specialHymnNum: 193,
          specialAfterIdx: 1,
          closingHymnNum: 194,
          closingPrayer: pickFrom(adultPool, 3, 'Renata Teixeira'),
          messages: [
            {
              id: 'demo_msg_1018_1',
              person: pickFrom(youthPool, 2, 'Gabriel Costa'),
              type: 'mensagem',
              theme: 'Fé em Jesus Cristo',
              expectedTime: '8',
            },
            {
              id: 'demo_msg_1018_2',
              person: pickFrom(convertPool, 2, 'Camila Nogueira'),
              type: 'mensagem',
              theme: 'A Alegria do Evangelho Restaurado',
              expectedTime: '10',
            },
            {
              id: 'demo_msg_1018_3',
              person: pickFrom(adultPool, 4, 'Eduardo Barbosa'),
              type: 'mensagem',
              theme: 'Serviço Cristão no Lar',
              expectedTime: '15',
            },
          ],
        }),
        buildRecord({
          id: 'ata_demo_u1_2026_11_01',
          date: '2026-11-01',
          isFastAndTestimony: true,
          presided: bishop,
          conducted: counselor2,
          welcome: 'Sejam bem-vindos à nossa reunião de jejum e testemunhos do mês de novembro.',
          announcements: 'Caravana da ala ao templo marcada para o terceiro sábado do mês.',
          openingHymnNum: 2,
          openingPrayer: pickFrom(youthPool, 3, 'Sofia Azevedo'),
          sacramentHymnNum: 112,
          closingHymnNum: 195,
          closingPrayer: pickFrom(convertPool, 3, 'Diego Moreira'),
          messages: [
            {
              id: 'demo_msg_1101_1',
              person: pickFrom(convertPool, 4, 'Larissa Monteiro'),
              type: 'testemunho',
            },
            {
              id: 'demo_msg_1101_2',
              person: pickFrom(youthPool, 4, 'Matheus Rocha'),
              type: 'testemunho',
            },
            {
              id: 'demo_msg_1101_3',
              person: pickFrom(adultPool, 5, 'Sandra Pires'),
              type: 'testemunho',
            },
          ],
        }),
        buildRecord({
          id: 'ata_demo_u1_2026_11_08',
          date: '2026-11-08',
          isFastAndTestimony: false,
          presided: bishop,
          conducted: bishop,
          welcome: 'Reconhecemos com alegria os irmãos recém-batizados e todos os jovens participantes hoje.',
          announcements: 'Mutirão de limpeza da capela no sábado pela manhã às 08h30.',
          openingHymnNum: 12,
          openingPrayer: pickFrom(adultPool, 6, 'Helena Moraes'),
          sacramentHymnNum: 108,
          specialHymnNum: 197,
          specialAfterIdx: 1,
          closingHymnNum: 189,
          closingPrayer: pickFrom(youthPool, 5, 'Daniel Cardoso'),
          messages: [
            {
              id: 'demo_msg_1108_1',
              person: pickFrom(youthPool, 6, 'Isabela Mendes'),
              type: 'mensagem',
              theme: 'O Poder da Oração',
              expectedTime: '8',
            },
            {
              id: 'demo_msg_1108_2',
              person: pickFrom(adultPool, 7, 'Rodrigo Farias'),
              type: 'mensagem',
              theme: 'Convênios do Templo',
              expectedTime: '12',
            },
            {
              id: 'demo_msg_1108_3',
              person: pickFrom(convertPool, 5, 'Thiago Campos'),
              type: 'mensagem',
              theme: 'Gratidão pelas Bênçãos Diárias',
              expectedTime: '12',
            },
          ],
        }),
        buildRecord({
          id: 'ata_demo_u1_2026_11_15',
          date: '2026-11-15',
          isFastAndTestimony: false,
          presided: bishop,
          conducted: counselor1,
          welcome: 'Damos as boas-vindas a todos que nos visitam neste domingo.',
          announcements: 'Reunião de conselho de ala após o segundo bloco.',
          openingHymnNum: 1,
          openingPrayer: pickFrom(convertPool, 0, 'Mariana Souza'),
          sacramentHymnNum: 111,
          closingHymnNum: 3,
          closingPrayer: pickFrom(adultPool, 8, 'Fábio Rezende'),
          messages: [
            {
              id: 'demo_msg_1115_1',
              person: pickFrom(youthPool, 7, 'Letícia Vieira'),
              type: 'mensagem',
              theme: 'Seguir o Profeta Vivo',
              expectedTime: '10',
            },
            {
              id: 'demo_msg_1115_2',
              person: pickFrom(adultPool, 9, 'Cláudia Araújo'),
              type: 'mensagem',
              theme: 'Ministração e Amor ao Próximo',
              expectedTime: '15',
            },
          ],
        }),
        buildRecord({
          id: 'ata_demo_u1_2026_11_22',
          date: '2026-11-22',
          isFastAndTestimony: false,
          presided: bishop,
          conducted: counselor2,
          welcome: 'É uma alegria estarmos reunidos novamente para renovar nossos convênios.',
          announcements: 'Devocional de Natal da estaca será divulgado na próxima semana.',
          openingHymnNum: 9,
          openingPrayer: pickFrom(youthPool, 8, 'Vitor Cunha'),
          sacramentHymnNum: 112,
          specialHymnNum: 191,
          specialAfterIdx: 1,
          closingHymnNum: 195,
          closingPrayer: pickFrom(adultPool, 10, 'Luciana Dias'),
          messages: [
            {
              id: 'demo_msg_1122_1',
              person: pickFrom(convertPool, 1, 'Rafael Duarte'),
              type: 'mensagem',
              theme: 'A Expiação de Jesus Cristo',
              expectedTime: '10',
            },
            {
              id: 'demo_msg_1122_2',
              person: pickFrom(youthPool, 9, 'Clara Nascimento'),
              type: 'mensagem',
              theme: 'Estudo Diário das Escrituras',
              expectedTime: '10',
            },
            {
              id: 'demo_msg_1122_3',
              person: pickFrom(adultPool, 11, 'André Santana'),
              type: 'mensagem',
              theme: 'Famílias Eternas',
              expectedTime: '15',
            },
          ],
        }),
      ];

      const toInsert = demoRecords.filter((rec) => !existingDates.has(rec.date));
      if (toInsert.length > 0) {
        const merged = [...existingAtas, ...toInsert];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        emitSacramentalMinutesUpdated();
      }
      localStorage.setItem(flagKey, 'true');
      return toInsert.length > 0;
    } catch (e) {
      console.error('Erro ao semear atas de demonstração:', e);
      return false;
    }
  },
};

const TEMPLATES_STORAGE_KEY = SACRAMENTAL_WELCOME_TEMPLATES_KEY;

export const WelcomeMemberTemplatesService = {
  get: (unitId: string): import('../types').WelcomeMemberTemplates => {
    const defaultTemplates: import('../types').WelcomeMemberTemplates = {
      unitId,
      maleTemplate: 'Gostaríamos de dar as boas-vindas ao irmão [Nome], que recentemente passou a fazer parte da nossa ala.',
      femaleTemplate: 'Gostaríamos de dar as boas-vindas à irmã [Nome], que recentemente passou a fazer parte da nossa ala.',
      pluralTemplate: 'Gostaríamos de dar as boas-vindas aos irmãos e irmãs [Nomes], que recentemente passaram a fazer parte da nossa ala.',
      familyTemplate: 'Gostaríamos de dar as boas-vindas à família [Nome], que recentemente passou a fazer parte da nossa ala.',
      supportTemplate: 'Estamos felizes em recebê-los. Aqueles que desejarem demonstrar apoio, manifestem-se.',

      convertMaleTemplate: 'Gostaríamos de dar as boas-vindas ao irmão [Nome], que foi recentemente batizado e confirmado membro da Igreja.',
      convertFemaleTemplate: 'Gostaríamos de dar as boas-vindas à irmã [Nome], que foi recentemente batizada e confirmada membro da Igreja.',
      convertPluralTemplate: 'Gostaríamos de dar as boas-vindas aos irmãos e irmãs [Nomes], que foram recentemente batizados e confirmados membros da Igreja.',
      convertFamilyTemplate: 'Gostaríamos de dar as boas-vindas à família [Nome], que foram recentemente batizados e confirmados membros da Igreja.',
      convertSupportTemplate: 'Estamos muito felizes em tê-los conosco. Aqueles que desejarem manifestar seu apoio e boas-vindas, favor manifestar-se.'
    };

    if (typeof window === 'undefined') return defaultTemplates;
    try {
      const data = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      if (!data) return defaultTemplates;
      const templates: unknown = JSON.parse(data);
      if (!templates || typeof templates !== 'object' || Array.isArray(templates)) {
        return defaultTemplates;
      }
      const record = (templates as Record<string, Partial<import('../types').WelcomeMemberTemplates>>)[unitId];
      return { ...defaultTemplates, ...(record || {}) };
    } catch {
      return defaultTemplates;
    }
  },

  getAllForUnits: (unitIds: ReadonlySet<string>): Record<string, import('../types').WelcomeMemberTemplates> => {
    if (typeof window === 'undefined') return {};
    try {
      const data = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      if (!data) return {};
      const parsed: unknown = JSON.parse(data);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const out: Record<string, import('../types').WelcomeMemberTemplates> = {};
      for (const [uid, tpl] of Object.entries(parsed as Record<string, import('../types').WelcomeMemberTemplates>)) {
        if (unitIds.has(uid) && tpl && typeof tpl === 'object') {
          out[uid] = tpl;
        }
      }
      return out;
    } catch {
      return {};
    }
  },

  save: (templates: import('../types').WelcomeMemberTemplates) => {
    if (typeof window === 'undefined') return;
    try {
      const data = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      let allTemplates: Record<string, import('../types').WelcomeMemberTemplates> = {};
      if (data) {
        const parsed: unknown = JSON.parse(data);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          allTemplates = parsed as Record<string, import('../types').WelcomeMemberTemplates>;
        }
      }
      allTemplates[templates.unitId] = templates;
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(allTemplates));
      emitStorageMutation({ type: 'save_welcome_templates', templates: { ...templates } });
    } catch (e) {
      dispatchStorageError(e, 'Falha ao salvar modelos de boas-vindas no armazenamento local.');
      console.error(e);
      throw e;
    }
  },

  replaceWithRemoteTemplates: (templatesByUnit: Record<string, import('../types').WelcomeMemberTemplates>) => {
    if (typeof window === 'undefined') return;
    setMutationBusSuspended(true);
    try {
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(templatesByUnit));
    } catch {
      // Ignora erro de quota ao cachear templates remotos
    } finally {
      setMutationBusSuspended(false);
    }
  },

  clearRemoteTemplates: () => {
    if (typeof window === 'undefined') return;
    setMutationBusSuspended(true);
    try {
      localStorage.removeItem(TEMPLATES_STORAGE_KEY);
    } catch {
      // Ignora erro ao limpar templates remotos no logout
    } finally {
      setMutationBusSuspended(false);
    }
  }
};
