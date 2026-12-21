import { format, startOfDay, subDays } from 'date-fns';
import { db, type DbData } from '../../../lib/storage';
import { hashPassword } from '../../../lib/services/account-management';
import type {
  Member,
  Stake,
  Unit,
  UnitFamily,
  UnitGroup,
  User,
  UserAccount,
} from '../../../lib/types';

export const SYNTHETIC_DB_KEY = 'contagem_plus_data_v3';
export const SYNTHETIC_ATAS_KEY = 'contagem_atas_sacramentais';

export interface CapturedStorageError {
  message?: string;
  error?: unknown;
}

export interface SyntheticSeedResult {
  stake: Stake;
  unit: Unit;
  group: UnitGroup;
  members: Member[];
  friend: Member;
  family: UnitFamily;
  unitUser: User;
  stakeUser: User;
  sundays: string[]; // Mais antigo -> mais recente (últimos 4 domingos passados)
}

export interface IsolatedBrowserEnv {
  store: Map<string, string>;
  capturedStorageErrors: CapturedStorageError[];
  simulateQuotaExceeded: (fail: boolean) => void;
  simulateExternalTabBump: (dbKey?: string) => number;
  simulateReload: () => void;
  seedSyntheticBase: () => SyntheticSeedResult;
  restore: () => void;
}

function getPastSundays(count: number): string[] {
  let cursor = startOfDay(new Date());
  while (cursor.getDay() !== 0) {
    cursor = subDays(cursor, 1);
  }
  // Evita o domingo corrente se hoje for domingo (para compatibilidade com getPastSundaysInRange)
  const todayIso = format(startOfDay(new Date()), 'yyyy-MM-dd');
  if (format(cursor, 'yyyy-MM-dd') === todayIso) {
    cursor = subDays(cursor, 7);
  }
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    result.push(format(subDays(cursor, i * 7), 'yyyy-MM-dd'));
  }
  return result;
}

export function createIsolatedBrowserEnv(): IsolatedBrowserEnv {
  const store = new Map<string, string>();
  const sessionStore = new Map<string, string>();
  const listeners = new Map<string, Set<EventListener>>();
  const capturedStorageErrors: CapturedStorageError[] = [];
  let quotaExceeded = false;

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDocument = (globalThis as Record<string, unknown>).document;
  const prevLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const prevSessionStorage = (globalThis as Record<string, unknown>).sessionStorage;
  const prevCustomEvent = (globalThis as Record<string, unknown>).CustomEvent;

  const mockSessionStorage: Storage = {
    get length() {
      return sessionStore.size;
    },
    clear() {
      sessionStore.clear();
    },
    getItem(key: string): string | null {
      return sessionStore.has(key) ? (sessionStore.get(key) ?? null) : null;
    },
    key(index: number): string | null {
      const keys = Array.from(sessionStore.keys());
      return keys[index] ?? null;
    },
    removeItem(key: string) {
      sessionStore.delete(key);
    },
    setItem(key: string, value: string) {
      sessionStore.set(key, String(value));
    },
  };

  const mockLocalStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number): string | null {
      const keys = Array.from(store.keys());
      return keys[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (quotaExceeded) {
        const err = new Error('QuotaExceededError: armazenamento local simulado cheio');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(key, String(value));
    },
  };

  class SyntheticCustomEvent<T = unknown> extends Event {
    detail: T;
    constructor(type: string, init?: CustomEventInit<T>) {
      super(type, init);
      this.detail = (init?.detail ?? undefined) as T;
    }
  }

  const mockWindow = {
    localStorage: mockLocalStorage,
    sessionStorage: mockSessionStorage,
    location: {
      origin: 'http://127.0.0.1:3199',
      pathname: '/',
      search: '',
    },
    URL: {
      createObjectURL: () => 'blob:synthetic-export',
      revokeObjectURL: () => {},
    },
    addEventListener(type: string, listener: EventListener) {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type)!.add(listener);
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent(event: Event): boolean {
      if (event.type === 'contagem_storage_error') {
        const custom = event as SyntheticCustomEvent<CapturedStorageError>;
        capturedStorageErrors.push(custom.detail ?? {});
      }
      const set = listeners.get(event.type);
      if (set) {
        for (const fn of set) {
          fn(event);
        }
      }
      return true;
    },
  };

  const mockDocument = {
    body: {
      appendChild: () => {},
      removeChild: () => {},
    },
    createElement: () => ({
      href: '',
      download: '',
      click: () => {},
    }),
  };

  (globalThis as Record<string, unknown>).window = mockWindow;
  (globalThis as Record<string, unknown>).document = mockDocument;
  (globalThis as Record<string, unknown>).localStorage = mockLocalStorage;
  (globalThis as Record<string, unknown>).sessionStorage = mockSessionStorage;
  (globalThis as Record<string, unknown>).CustomEvent = SyntheticCustomEvent;

  db.invalidateCache();

  const simulateQuotaExceeded = (fail: boolean) => {
    quotaExceeded = fail;
  };

  const simulateReload = () => {
    db.invalidateCache();
  };

  const simulateExternalTabBump = (dbKey = SYNTHETIC_DB_KEY): number => {
    const raw = store.get(dbKey);
    if (!raw) {
      throw new Error(`Chave ${dbKey} não encontrada no localStorage isolado.`);
    }
    const parsed = JSON.parse(raw) as DbData;
    const nextVersion = (parsed._version ?? 0) + 1;
    parsed._version = nextVersion;
    store.set(dbKey, JSON.stringify(parsed));
    return nextVersion;
  };

  const seedSyntheticBase = (): SyntheticSeedResult => {
    const nowIso = new Date().toISOString();
    const sundays = getPastSundays(4);
    const recentBaptism = format(subDays(new Date(), 45), 'yyyy-MM-dd');

    const stake: Stake = {
      id: 'stake_synth_norte',
      name: 'Estaca Sintética Norte',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const unit: Unit = {
      id: 'unit_synth_horizonte',
      name: 'Ala Horizonte',
      active: true,
      stakeId: stake.id,
    };

    const group: UnitGroup = {
      id: 'grp_synth_vale',
      name: 'Grupo Vale Sintético',
      responsibleUnitId: unit.id,
      dayOfWeek: 'Domingo',
      time: '10:00',
      location: 'Rua Fictícia, 100',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const members: Member[] = [
      {
        id: 'mem_synth_01',
        unitId: unit.id,
        fullName: 'Membro Teste Alpha',
        gender: 'M',
        birthYear: 1990,
        birthMonth: 4,
        ageRange: '31-45',
        attendanceGroup: 'Quórum de élderes',
        participatesInAttendance: true,
        memberStatus: 'membro',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'mem_synth_02',
        unitId: unit.id,
        fullName: 'Membro Teste Beta',
        gender: 'F',
        birthYear: 1992,
        birthMonth: 8,
        ageRange: '31-45',
        attendanceGroup: 'Sociedade de Socorro',
        participatesInAttendance: true,
        memberStatus: 'membro',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'mem_synth_03',
        unitId: unit.id,
        fullName: 'Membro Teste Gama',
        gender: 'M',
        birthYear: 2011,
        birthMonth: 2,
        ageRange: '12-17',
        attendanceGroup: 'Quóruns do Sacerdócio Aarônico',
        participatesInAttendance: true,
        baptismDate: recentBaptism,
        memberStatus: 'novo_membro',
        hasAaronicPriesthood: true,
        aaronicPriesthoodDate: recentBaptism,
        assignedGroupId: group.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'mem_synth_04',
        unitId: unit.id,
        fullName: 'Membro Teste Delta',
        gender: 'F',
        birthYear: 2012,
        birthMonth: 6,
        ageRange: '12-17',
        attendanceGroup: 'Moças',
        participatesInAttendance: true,
        memberStatus: 'membro',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'mem_synth_05',
        unitId: unit.id,
        fullName: 'Membro Teste Épsilon',
        gender: 'M',
        birthYear: 2017,
        birthMonth: 11,
        ageRange: '0-8',
        attendanceGroup: 'Primária',
        participatesInAttendance: true,
        memberStatus: 'membro',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];

    const friend: Member = {
      id: 'mem_synth_friend_01',
      unitId: unit.id,
      fullName: 'Visitante Teste Ômega',
      gender: 'F',
      ageRange: '18-30',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      isFriendOfChurch: true,
      memberStatus: 'amigo_da_igreja',
      friendInfo: {
        beingTaughtByMissionaries: true,
        howMet: 'Convite de família teste',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const family: UnitFamily = {
      id: 'fam_synth_01',
      unitId: unit.id,
      name: 'Família Sintética Alpha',
      leaderMemberId: members[0].id,
      members: [
        { memberId: members[0].id, role: 'pai' },
        { memberId: members[1].id, role: 'mae' },
        { memberId: members[2].id, role: 'filho' },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const unitUser: User = {
      id: 'usr_synth_unit',
      username: 'horizonte_teste',
      role: 'unidade',
      unitId: unit.id,
      stakeId: stake.id,
    };

    const stakeUser: User = {
      id: 'usr_synth_stake',
      username: 'estaca_norte_teste',
      role: 'estaca',
      stakeId: stake.id,
    };

    const accounts: UserAccount[] = [
      {
        id: 'acc_synth_unit',
        memberId: members[0].id,
        memberName: members[0].fullName,
        memberUnitId: unit.id,
        memberUnitName: unit.name,
        username: unitUser.username,
        accessArea: 'unidade',
        callingTitle: 'Bispo Teste',
        stakeId: stake.id,
        unitId: unit.id,
        passwordHash: hashPassword('senha-sintetica-123'),
        status: 'active',
        createdAt: nowIso,
        activatedAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'acc_synth_stake',
        memberId: members[1].id,
        memberName: members[1].fullName,
        memberUnitId: unit.id,
        memberUnitName: unit.name,
        username: stakeUser.username,
        accessArea: 'estaca',
        callingTitle: 'Presidente da Estaca',
        stakeId: stake.id,
        passwordHash: hashPassword('senha-sintetica-123'),
        status: 'active',
        permissions: {
          accessMode: 'geral',
          modules: { conselho: {}, gestao: {} },
          unitFullAccess: true,
        },
        createdAt: nowIso,
        activatedAt: nowIso,
        updatedAt: nowIso,
      },
    ];

    const payload: DbData = {
      users: [unitUser, stakeUser],
      stakes: [stake],
      units: [unit],
      groups: [group],
      members: [...members, friend],
      sessions: [],
      records: [],
      unitProfiles: [],
      stakeOrganizations: [],
      stakeCallings: [],
      stakeAssignments: [],
      stakeCouncilMeetings: [],
      stakeCouncilSchedules: [],
      stakeSpeakingPrograms: [],
      stakeSpeakingAssignments: [],
      stakeConferences: [],
      stakeConferenceSessions: [],
      stakeConferenceSessionSpeakers: [],
      conferenceAssignments: [],
      conferenceAttendances: [],
      stakeConferenceTransmissions: [],
      stakeConferenceContents: [],
      stakeMissionCoordinations: [],
      stakeSumoProfiles: [],
      missionaryCoordinationMeetings: [],
      missionaryCoordinationStatuses: [],
      missionaryActions: [],
      unitCallings: [],
      stakeLeadershipCallings: [],
      retroactivePermissions: [],
      userAccounts: accounts,
      userInvites: [],
      passwordResetTokens: [],
      families: [family],
      unitReorganizations: [],
      unitConferences: [],
      stakeIndicatorSettings: [],
      conferenceConfirmationForms: [],
      conferenceConfirmationResponses: [],
      _version: 1,
    };

    store.clear();
    store.set(SYNTHETIC_DB_KEY, JSON.stringify(payload));
    db.invalidateCache();

    return {
      stake,
      unit,
      group,
      members,
      friend,
      family,
      unitUser,
      stakeUser,
      sundays,
    };
  };

  const restore = () => {
    quotaExceeded = false;
    db.invalidateCache();
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDocument;
    (globalThis as Record<string, unknown>).localStorage = prevLocalStorage;
    (globalThis as Record<string, unknown>).sessionStorage = prevSessionStorage;
    (globalThis as Record<string, unknown>).CustomEvent = prevCustomEvent;
  };

  return {
    store,
    capturedStorageErrors,
    simulateQuotaExceeded,
    simulateExternalTabBump,
    simulateReload,
    seedSyntheticBase,
    restore,
  };
}
