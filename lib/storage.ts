import {
  AttendanceRecord, AttendanceSession, Member, Stake, Unit, UnitGroup, User, UnitProfile, UnitCalling,
  StakeOrganization, StakeCalling, StakeAssignment, StakeCouncilMeeting, StakeCouncilRegularSchedule, StakeSpeakingProgram, StakeSpeakingAssignment, StakeConference, StakeConferenceSession, StakeConferenceSessionSpeaker, ConferenceAssignment, ConferenceAttendance, ConferenceAttendanceEntry, StakeConferenceContent, StakeConferenceTransmissionUnit, StakeMissionCoordination, StakeSumoProfile,
  MissionaryCoordinationMeeting, MissionaryCoordinationStatus, MissionaryCoordinationAction, RetroactivePermission,
  UserAccount, UserInvite, PasswordResetToken,
  UnitFamily,
  UnitReorganization,
  UnitConference,
  StakeIndicatorSettings,
  ConferenceConfirmationForm,
  ConferenceConfirmationResponse,
} from './types';
import { seedDemoData } from './demo-data';
import {
  formatBrazilianPersonName,
  formatBrazilianFamilyName,
  formatCallingTitle,
} from './utils/name-formatting';
import { 
  seedDefaultCallingsForUnit, 
  mergeMissingOfficialUnitCallings,
  reconcileOfficialUnitCallingsFlags,
  canonicalizeUnitCallingTopicAndSubtopic,
  isSynthesizedUnitCallingTemplateId,
  ensureMembrosDoSumoGroup,
  ensureStandardLeadershipGroups,
  syncCallingToLeadership, 
  syncLeadershipToCallings,
  SyncLeadershipToCallingsOptions,
} from './services/callings';
import {
  seedDefaultStakeCallings,
  mergeMissingOfficialStakeCallings,
  reconcileOfficialStakeCallingsFlags,
} from './services/stake-leadership-callings-seed';
import { CONTAGEM_STAKE_ID } from './services/stakes';
import {
  activateGroup as activateGroupEntity,
  createOrReactivateUnitGroup,
  CreateUnitGroupInput,
  findSessionByDateInMeetingScope,
  getActiveAssignedGroup,
  getActiveGroupsForUnit,
  getGroupsForUnit,
  getLinkedGroup,
  hasActiveGroups,
  inactivateGroup as inactivateGroupEntity,
  isSessionInMeetingScope,
  sortMembersForCallList,
  unassignMembersFromGroup,
  validateMemberGroupAssignment,
  validateGroupSessionScope,
} from './services/groups';

import { normalizarTelefoneBrasil, isFakeOrPlaceholderPhone } from './utils/phone';
import { normalizeSearchString } from './utils/member-search';
import { generateId } from './utils/id';
import {
  calculateConsolidatedAttendanceForDate,
  ConsolidatedDateResult,
  getSessionNominalAttributions,
  getMemberNominalAttribution,
  NominalAttributionRecord,
  getAttendanceOverlapNotice,
  AttendanceOverlapNotice,
} from './analytics/consolidated-attendance';
import { calculateMemberStatus } from './analytics/member-status';
import { getMembersForUnitAtDate as filterMembersForUnitAtDate, getMemberUnitAtDate } from './services/unit-history';
import { DB_KEY, readStorageItem, removeStorageItem, writeStorageItem } from './storage/keys';
import { migrateDbData } from './storage/migrations';
import { hydrateUnitProfileLeadership, prepareUnitProfileForSave } from './storage/profile-sync';
import { CORRUPTED_DB_BACKUP_KEY, validateDbDataSnapshot } from './storage/validation';
import { emitStorageMutation, setMutationBusSuspended } from './storage/mutation-bus';

export { DB_KEY };

export interface DbData {
  users: User[];
  stakes: Stake[];
  units: Unit[];
  groups: UnitGroup[];
  members: Member[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  unitProfiles?: UnitProfile[];
  stakeOrganizations?: StakeOrganization[];
  stakeCallings?: StakeCalling[];
  stakeAssignments?: StakeAssignment[];
  stakeCouncilMeetings?: StakeCouncilMeeting[];
  stakeCouncilSchedules?: StakeCouncilRegularSchedule[];
  stakeSpeakingPrograms?: StakeSpeakingProgram[];
  stakeSpeakingAssignments?: StakeSpeakingAssignment[];
  stakeConferences?: StakeConference[];
  stakeConferenceSessions?: StakeConferenceSession[];
  stakeConferenceSessionSpeakers?: StakeConferenceSessionSpeaker[];
  conferenceAssignments?: ConferenceAssignment[];
  conferenceAttendances?: ConferenceAttendance[];
  conferenceAttendanceEntries?: ConferenceAttendanceEntry[];
  stakeConferenceTransmissions?: StakeConferenceTransmissionUnit[];
  stakeConferenceContents?: StakeConferenceContent[];
  stakeMissionCoordinations?: StakeMissionCoordination[];
  stakeSumoProfiles?: StakeSumoProfile[];
  missionaryCoordinationMeetings?: MissionaryCoordinationMeeting[];
  missionaryCoordinationStatuses?: MissionaryCoordinationStatus[];
  missionaryActions?: MissionaryCoordinationAction[];
  unitCallings?: UnitCalling[];
  stakeLeadershipCallings?: UnitCalling[];
  retroactivePermissions?: RetroactivePermission[];
  userAccounts?: UserAccount[];
  userInvites?: UserInvite[];
  passwordResetTokens?: PasswordResetToken[];
  families?: UnitFamily[];
  unitReorganizations?: UnitReorganization[];
  unitConferences?: UnitConference[];
  stakeIndicatorSettings?: StakeIndicatorSettings[];
  conferenceConfirmationForms?: ConferenceConfirmationForm[];
  conferenceConfirmationResponses?: ConferenceConfirmationResponse[];
  _version?: number;
  _remoteBackend?: 'supabase';
}

interface DbIndexes {
  versionRef: DbData;
  recordsBySessionId: Map<string, AttendanceRecord[]>;
  recordsByMemberId: Map<string, AttendanceRecord[]>;
  sessionsById: Map<string, AttendanceSession>;
  sessionsByUnitId: Map<string, AttendanceSession[]>;
  membersById: Map<string, Member>;
  membersByUnitId: Map<string, Member[]>;
  unitsById: Map<string, Unit>;
  groupsById: Map<string, UnitGroup>;
}

class LocalStorageDB {
  private memoryData: DbData | null = null;
  private isBrowserCached = false;
  private inTransaction = false;
  private transactionData: DbData | null = null;
  private indexes: DbIndexes | null = null;
  private listeners: Set<() => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === DB_KEY) {
          this.invalidateCache();
        }
      });
    }
  }

  private invalidateIndexes(): void {
    this.indexes = null;
  }

  private getIndexes(): DbIndexes | null {
    if (this.inTransaction) return null;
    const d = this.data;
    if (this.indexes && this.indexes.versionRef === d) {
      return this.indexes;
    }

    const recordsBySessionId = new Map<string, AttendanceRecord[]>();
    const recordsByMemberId = new Map<string, AttendanceRecord[]>();
    for (const r of d.records) {
      let sessionList = recordsBySessionId.get(r.sessionId);
      if (!sessionList) {
        sessionList = [];
        recordsBySessionId.set(r.sessionId, sessionList);
      }
      sessionList.push(r);

      let memberList = recordsByMemberId.get(r.memberId);
      if (!memberList) {
        memberList = [];
        recordsByMemberId.set(r.memberId, memberList);
      }
      memberList.push(r);
    }

    const sessionsById = new Map<string, AttendanceSession>();
    const sessionsByUnitId = new Map<string, AttendanceSession[]>();
    for (const s of d.sessions) {
      sessionsById.set(s.id, s);
      let unitSessions = sessionsByUnitId.get(s.unitId);
      if (!unitSessions) {
        unitSessions = [];
        sessionsByUnitId.set(s.unitId, unitSessions);
      }
      unitSessions.push(s);
    }
    sessionsByUnitId.forEach((list) => {
      list.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
    });

    const membersById = new Map<string, Member>();
    const membersByUnitId = new Map<string, Member[]>();
    for (const m of d.members) {
      membersById.set(m.id, m);
      let unitMembers = membersByUnitId.get(m.unitId);
      if (!unitMembers) {
        unitMembers = [];
        membersByUnitId.set(m.unitId, unitMembers);
      }
      unitMembers.push(m);
    }

    const unitsById = new Map<string, Unit>();
    for (const u of d.units) {
      unitsById.set(u.id, u);
    }

    const groupsById = new Map<string, UnitGroup>();
    for (const g of d.groups) {
      groupsById.set(g.id, g);
    }

    this.indexes = {
      versionRef: d,
      recordsBySessionId,
      recordsByMemberId,
      sessionsById,
      sessionsByUnitId,
      membersById,
      membersByUnitId,
      unitsById,
      groupsById,
    };
    return this.indexes;
  }

  invalidateCache(): void {
    this.memoryData = null;
    this.isBrowserCached = false;
    this.invalidateIndexes();
    this.notifyListeners();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(): void {
    this.notifyListeners();
  }

  public replaceWithRemoteSnapshot(snapshot: DbData): void {
    setMutationBusSuspended(true);
    try {
      const taggedSnapshot: DbData = {
        ...snapshot,
        _remoteBackend: 'supabase',
        _version: (snapshot._version ?? 0) + 1,
      };
      this.invalidateIndexes();
      this.memoryData = taggedSnapshot;
      this.isBrowserCached = true;
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(DB_KEY, JSON.stringify(taggedSnapshot));
        } catch (e) {
          console.error('Falha ao cachear snapshot remoto no localStorage:', e);
          if (typeof window.dispatchEvent === 'function') {
            window.dispatchEvent(new CustomEvent('contagem_storage_error', {
              detail: { error: e, message: 'Não foi possível salvar cache local da sessão (armazenamento cheio).' },
            }));
          }
        }
      }
      this.notifyListeners();
    } finally {
      setMutationBusSuspended(false);
    }
  }

  public clearRemoteSnapshot(): void {
    setMutationBusSuspended(true);
    try {
      this.invalidateIndexes();
      this.memoryData = null;
      this.isBrowserCached = false;
      if (typeof window !== 'undefined') {
        try {
          removeStorageItem(DB_KEY);
        } catch {
          // Ignora erro ao remover cache local durante logout
        }
      }
      this.notifyListeners();
    } finally {
      setMutationBusSuspended(false);
    }
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      try {
        listener();
      } catch (err) {
        console.error('Erro no listener do DB:', err);
      }
    });
  }

  private get data(): DbData {
    if (this.inTransaction && this.transactionData) {
      return this.transactionData;
    }

    if (typeof window === 'undefined') {
      if (!this.memoryData) {
        this.memoryData = seedDemoData();
      }
      return this.memoryData;
    }

    if (this.memoryData && this.isBrowserCached) {
      return this.memoryData;
    }

    const raw = readStorageItem(DB_KEY);
    if (!raw) {
      const initial = seedDemoData();
      writeStorageItem(DB_KEY, JSON.stringify(initial));
      this.memoryData = initial;
      this.isBrowserCached = true;
      return initial as DbData;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Formato raiz inválido em contagem_plus_data_v3.');
      }
    } catch (err) {
      try {
        writeStorageItem(CORRUPTED_DB_BACKUP_KEY, raw);
      } catch {
        // Ignora se quota estiver esgotada ao preservar cópia bruta
      }
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('contagem_storage_error', {
          detail: {
            error: err,
            message: 'Dados locais corrompidos detectados. Uma cópia bruta foi preservada para recuperação.',
          },
        }));
      }
      const fallback = seedDemoData();
      this.memoryData = fallback;
      this.isBrowserCached = true;
      return fallback as DbData;
    }
    const { data: migratedData, migrated } = migrateDbData(parsed as DbData);
    if (migrated) {
      writeStorageItem(DB_KEY, JSON.stringify(migratedData));
    }

    this.memoryData = migratedData;
    this.isBrowserCached = true;
    return migratedData;
  }

  private set data(newData: DbData | undefined) {
    this.invalidateIndexes();
    if (this.inTransaction) {
      this.transactionData = newData ?? null;
      return;
    }

    if (!newData) {
      this.memoryData = null;
      this.isBrowserCached = false;
      this.notifyListeners();
      return;
    }

    const prevMemory = this.memoryData;
    const prevVersion = prevMemory?._version ?? newData._version ?? 0;

    if (typeof window !== 'undefined') {
      try {
        const currentRaw = localStorage.getItem(DB_KEY);
        if (currentRaw) {
          const currentParsed = JSON.parse(currentRaw) as { _version?: number };
          if (
            typeof currentParsed?._version === 'number' &&
            currentParsed._version > prevVersion
          ) {
            console.warn('CONCURRENCY_CONFLICT: Operação sobrescrevendo versão local mais recente.');
          }
        }
      } catch {
        // Ignora leitura auxiliar de versão se armazenamento estiver indisponível ou corrompido
      }
    }

    newData._version = prevVersion + 1;

    this.memoryData = newData;
    if (typeof window === 'undefined') {
      this.notifyListeners();
      return;
    }
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(newData));
      this.isBrowserCached = true;
    } catch (e) {
      this.memoryData = null;
      this.isBrowserCached = false;
      console.error('Falha ao salvar no localStorage em data setter:', e);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('contagem_storage_error', { 
          detail: { error: e, message: 'Armazenamento cheio ou erro ao gravar.' } 
        }));
      }
    }
    this.notifyListeners();
  }

  private persistSilently(newData: DbData): void {
    this.invalidateIndexes();
    if (this.inTransaction) {
      this.transactionData = newData;
      return;
    }

    this.memoryData = newData;
    if (typeof window === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(newData));
      this.isBrowserCached = true;
    } catch (e) {
      console.error('Falha ao salvar no localStorage em persistSilently:', e);
    }
  }

  // --- Controle de Transação Atômica ---
  public beginTransaction(): void {
    if (this.inTransaction) {
      throw new Error('Uma transação já está em andamento.');
    }
    this.inTransaction = true;
    this.invalidateIndexes();
    // Cria um clone profundo seguro para as mutações em memória
    this.transactionData = JSON.parse(JSON.stringify(this.data));
  }

  public commitTransaction(): void {
    if (!this.inTransaction || !this.transactionData) {
      throw new Error('Nenhuma transação ativa para consolidar.');
    }
    
    // Gravação atômica de estado consolidado com Optimistic Concurrency Control (OCC)
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed._version !== undefined && parsed._version !== this.transactionData._version) {
            this.rollbackTransaction(); // Auto-rollback on conflict
            throw new Error('CONCURRENCY_CONFLICT: Os dados foram modificados em outra aba durante esta operação. A transação foi abortada para evitar corrupção de dados. Recarregue a página e tente novamente.');
          }
        }
        
        // Incrementar versão do estado
        this.transactionData._version = (this.transactionData._version || 0) + 1;
        
        localStorage.setItem(DB_KEY, JSON.stringify(this.transactionData));
      } catch (e) {
        if (e instanceof Error && e.message.includes('CONCURRENCY_CONFLICT')) {
          throw e; // Repassar erro de concorrência
        }

        this.rollbackTransaction();
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
          window.dispatchEvent(new CustomEvent('contagem_storage_error', { 
            detail: { error: e, message: 'A transação não pôde ser gravada (armazenamento cheio).' } 
          }));
        }
        throw new Error('Falha ao persistir a transação. O armazenamento pode estar cheio (QuotaExceededError). Os dados originais foram preservados.');
      }
    }
    
    this.memoryData = this.transactionData;
    this.isBrowserCached = true;
    this.inTransaction = false;
    this.transactionData = null;
    this.invalidateIndexes();
    this.notifyListeners();
  }

  public rollbackTransaction(): void {
    if (!this.inTransaction) {
      return;
    }
    this.inTransaction = false;
    this.transactionData = null;
    this.invalidateIndexes();
  }
  // -------------------------------------

  private persist(): void {
    this.invalidateIndexes();
    if (this.inTransaction) {
      // Deixa que a atualização aconteça apenas em memória; o localStorage será gravado no commitTransaction.
      return;
    }
    if (this.memoryData && typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed._version !== undefined && parsed._version !== this.memoryData._version) {
            console.warn('CONCURRENCY_CONFLICT: Operação não-transacional sobrescrevendo estado mais novo.');
          }
        }
        this.memoryData._version = (this.memoryData._version || 0) + 1;
        localStorage.setItem(DB_KEY, JSON.stringify(this.memoryData));
        this.isBrowserCached = true;
      } catch (e) {
        this.memoryData = null;
        this.isBrowserCached = false;
        console.error('Falha ao salvar no localStorage:', e);
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
          window.dispatchEvent(new CustomEvent('contagem_storage_error', { 
            detail: { error: e, message: 'Falha ao salvar dados (QuotaExceededError possivelmente)' } 
          }));
        }
      }
    } else if (!this.inTransaction) {
      this.data = this.data; // trigger setter
    }
    this.notifyListeners();
  }

  // Stakes
  getStakes(): Stake[] {
    return this.data.stakes;
  }

  getStake(id: string): Stake | undefined {
    return this.data.stakes.find(stake => stake.id === id);
  }

  saveStake(stake: Stake): void {
    const d = this.data;
    if (!stake.id.trim() || !stake.name.trim()) {
      throw new Error('A estaca precisa de identificador e nome.');
    }
    const index = d.stakes.findIndex(item => item.id === stake.id);
    if (index >= 0) d.stakes[index] = { ...stake };
    else d.stakes.push({ ...stake });
    this.data = d;
    emitStorageMutation({ type: 'save_stake', stake: { ...stake } });
  }

  // Stake Organizations (SUMO)
  getStakeOrganizations(stakeId?: string): StakeOrganization[] {
    const list = this.data.stakeOrganizations || [];
    return stakeId ? list.filter(org => org.stakeId === stakeId) : list;
  }

  getStakeOrganization(id: string): StakeOrganization | undefined {
    return (this.data.stakeOrganizations || []).find(org => org.id === id);
  }

  saveStakeOrganization(org: StakeOrganization): void {
    const d = this.data;
    if (!d.stakeOrganizations) d.stakeOrganizations = [];
    const index = d.stakeOrganizations.findIndex(item => item.id === org.id);
    if (index >= 0) d.stakeOrganizations[index] = { ...org };
    else d.stakeOrganizations.push({ ...org });
    this.data = d;
    emitStorageMutation({ type: 'save_stake_organization', org: { ...org } });
  }

  // Stake Callings (SUMO)
  getStakeCallings(stakeId?: string): StakeCalling[] {
    const list = this.data.stakeCallings || [];
    return stakeId ? list.filter(calling => calling.stakeId === stakeId) : list;
  }

  getStakeCalling(id: string): StakeCalling | undefined {
    return (this.data.stakeCallings || []).find(calling => calling.id === id);
  }

  saveStakeCalling(calling: StakeCalling): void {
    const d = this.data;
    if (!d.stakeCallings) d.stakeCallings = [];
    const index = d.stakeCallings.findIndex(item => item.id === calling.id);
    if (index >= 0) d.stakeCallings[index] = { ...calling };
    else d.stakeCallings.push({ ...calling });
    this.data = d;
    emitStorageMutation({ type: 'save_stake_calling', calling: { ...calling } });
  }

  // Stake Assignments (SUMO)
  getStakeAssignments(stakeId?: string): StakeAssignment[] {
    const list = this.data.stakeAssignments || [];
    return stakeId ? list.filter(a => a.stakeId === stakeId) : list;
  }

  getStakeAssignment(id: string): StakeAssignment | undefined {
    return (this.data.stakeAssignments || []).find(a => a.id === id);
  }

  saveStakeAssignment(assignment: StakeAssignment): void {
    const d = this.data;
    if (!d.stakeAssignments) d.stakeAssignments = [];
    const index = d.stakeAssignments.findIndex(item => item.id === assignment.id);
    if (index >= 0) d.stakeAssignments[index] = { ...assignment };
    else d.stakeAssignments.push({ ...assignment });
    this.data = d;
    emitStorageMutation({ type: 'save_stake_assignment', assignment: { ...assignment } });
  }

  
// Stake Mission Coordination (SUMO)
  getStakeMissionCoordination(id: string): StakeMissionCoordination | undefined {
    return (this.data.stakeMissionCoordinations || []).find(item => item.id === id);
  }

  getStakeMissionCoordinations(stakeId?: string): StakeMissionCoordination[] {
    const list = this.data.stakeMissionCoordinations || [];
    return stakeId ? list.filter(item => item.stakeId === stakeId) : list;
  }

  saveStakeMissionCoordination(item: StakeMissionCoordination): void {
    const d = this.data;
    if (!d.stakeMissionCoordinations) d.stakeMissionCoordinations = [];
    const index = d.stakeMissionCoordinations.findIndex(existing => existing.id === item.id);
    if (index >= 0) d.stakeMissionCoordinations[index] = { ...item };
    else d.stakeMissionCoordinations.push({ ...item });
    this.data = d;
  }

  // Missionary Coordination Meetings & Statuses (SUMO)
  getMissionaryCoordinationMeetings(stakeId?: string): MissionaryCoordinationMeeting[] {
    const list = this.data.missionaryCoordinationMeetings || [];
    return stakeId ? list.filter(m => m.stakeId === stakeId) : list;
  }

  getMissionaryCoordinationMeeting(id: string): MissionaryCoordinationMeeting | undefined {
    return (this.data.missionaryCoordinationMeetings || []).find(m => m.id === id);
  }

  saveMissionaryCoordinationMeeting(item: MissionaryCoordinationMeeting): void {
    const d = this.data;
    if (!d.missionaryCoordinationMeetings) d.missionaryCoordinationMeetings = [];
    const index = d.missionaryCoordinationMeetings.findIndex(m => m.id === item.id);
    if (index >= 0) d.missionaryCoordinationMeetings[index] = { ...item };
    else d.missionaryCoordinationMeetings.push({ ...item });
    this.data = d;
    emitStorageMutation({ type: 'save_missionary_meeting', item: { ...item } });
  }

  deleteMissionaryCoordinationMeeting(id: string): void {
    const d = this.data;
    if (!d.missionaryCoordinationMeetings) return;
    d.missionaryCoordinationMeetings = d.missionaryCoordinationMeetings.filter(m => m.id !== id);
    this.data = d;
    emitStorageMutation({ type: 'delete_missionary_meeting', id });
  }

  // Missionary Actions (Designações Perpétuas da Coordenação Missionária)
  getMissionaryActions(stakeId?: string, unitId?: string): MissionaryCoordinationAction[] {
    let list = this.data.missionaryActions || [];
    if (stakeId) list = list.filter(a => a.stakeId === stakeId);
    if (unitId) list = list.filter(a => a.unitId === unitId);
    return list;
  }

  getMissionaryAction(id: string): MissionaryCoordinationAction | undefined {
    return (this.data.missionaryActions || []).find(a => a.id === id);
  }

  saveMissionaryAction(item: MissionaryCoordinationAction): void {
    const d = this.data;
    if (!d.missionaryActions) d.missionaryActions = [];
    const index = d.missionaryActions.findIndex(a => a.id === item.id);
    if (index >= 0) d.missionaryActions[index] = { ...item };
    else d.missionaryActions.push({ ...item });
    this.data = d;
    emitStorageMutation({ type: 'save_missionary_action', item: { ...item } });
  }

  deleteMissionaryAction(id: string): void {
    const d = this.data;
    if (!d.missionaryActions) return;
    d.missionaryActions = d.missionaryActions.filter(a => a.id !== id);
    this.data = d;
    emitStorageMutation({ type: 'delete_missionary_action', id });
  }

  getMissionaryCoordinationStatuses(stakeId?: string, year?: number, month?: number): MissionaryCoordinationStatus[] {
    let list = this.data.missionaryCoordinationStatuses || [];
    if (stakeId) list = list.filter(s => s.stakeId === stakeId);
    if (year !== undefined) list = list.filter(s => s.year === year);
    if (month !== undefined) list = list.filter(s => s.month === month);
    return list;
  }

  getMissionaryCoordinationStatus(stakeId: string, unitId: string, year: number, month: number): MissionaryCoordinationStatus | undefined {
    return (this.data.missionaryCoordinationStatuses || []).find(
      s => s.stakeId === stakeId && s.unitId === unitId && s.year === year && s.month === month
    );
  }

  saveMissionaryCoordinationStatus(item: MissionaryCoordinationStatus): void {
    const d = this.data;
    if (!d.missionaryCoordinationStatuses) d.missionaryCoordinationStatuses = [];
    const index = d.missionaryCoordinationStatuses.findIndex(
      s => s.stakeId === item.stakeId && s.unitId === item.unitId && s.year === item.year && s.month === item.month
    );
    if (index >= 0) d.missionaryCoordinationStatuses[index] = { ...item };
    else d.missionaryCoordinationStatuses.push({ ...item });
    this.data = d;
    emitStorageMutation({ type: 'save_missionary_status', item: { ...item } });
  }

// Stake Council Meetings (SUMO)
  getStakeCouncilMeetings(stakeId?: string): StakeCouncilMeeting[] {
    const list = this.data.stakeCouncilMeetings || [];
    return stakeId ? list.filter(m => m.stakeId === stakeId) : list;
  }

  getStakeCouncilMeeting(id: string): StakeCouncilMeeting | undefined {
    return (this.data.stakeCouncilMeetings || []).find(m => m.id === id);
  }

  saveStakeCouncilMeeting(meeting: StakeCouncilMeeting): void {
    const d = this.data;
    if (!d.stakeCouncilMeetings) d.stakeCouncilMeetings = [];
    const index = d.stakeCouncilMeetings.findIndex(item => item.id === meeting.id);
    if (index >= 0) d.stakeCouncilMeetings[index] = { ...meeting };
    else d.stakeCouncilMeetings.push({ ...meeting });
    this.data = d;
    emitStorageMutation({ type: 'save_stake_council_meeting', meeting: { ...meeting } });
  }

  deleteStakeCouncilMeeting(id: string): void {
    const d = this.data;
    if (!d.stakeCouncilMeetings) return;
    d.stakeCouncilMeetings = d.stakeCouncilMeetings.filter(m => m.id !== id);
    this.data = d;
    emitStorageMutation({ type: 'delete_stake_council_meeting', id });
  }

  getStakeCouncilRegularSchedule(stakeId: string): StakeCouncilRegularSchedule | undefined {
    return (this.data.stakeCouncilSchedules || []).find(s => s.stakeId === stakeId);
  }

  saveStakeCouncilRegularSchedule(schedule: StakeCouncilRegularSchedule): void {
    const d = this.data;
    if (!d.stakeCouncilSchedules) d.stakeCouncilSchedules = [];
    const index = d.stakeCouncilSchedules.findIndex(item => item.stakeId === schedule.stakeId);
    if (index >= 0) d.stakeCouncilSchedules[index] = { ...schedule };
    else d.stakeCouncilSchedules.push({ ...schedule });
    this.data = d;
    emitStorageMutation({ type: 'save_stake_council_schedule', schedule: { ...schedule } });
  }


  // Stake Speaking Schedules (SUMO)
  getStakeSpeakingPrograms(stakeId?: string): StakeSpeakingProgram[] {
    const list = this.data.stakeSpeakingPrograms || [];
    return stakeId ? list.filter(item => item.stakeId === stakeId) : list;
  }

  getStakeSpeakingProgram(id: string): StakeSpeakingProgram | undefined {
    return (this.data.stakeSpeakingPrograms || []).find(item => item.id === id);
  }

  saveStakeSpeakingProgram(program: StakeSpeakingProgram): void {
    const d = this.data;
    if (!d.stakeSpeakingPrograms) d.stakeSpeakingPrograms = [];
    const index = d.stakeSpeakingPrograms.findIndex(item => item.id === program.id);
    if (index >= 0) d.stakeSpeakingPrograms[index] = { ...program };
    else d.stakeSpeakingPrograms.push({ ...program });
    this.data = d;
    emitStorageMutation({ type: 'save_stake_speaking_program', program: { ...program } });
  }

  getStakeSpeakingAssignments(programId?: string): StakeSpeakingAssignment[] {
    const list = this.data.stakeSpeakingAssignments || [];
    return programId ? list.filter(item => item.programId === programId) : list;
  }

  saveStakeSpeakingAssignment(assignment: StakeSpeakingAssignment): void {
    const d = this.data;
    if (!d.stakeSpeakingAssignments) d.stakeSpeakingAssignments = [];
    const index = d.stakeSpeakingAssignments.findIndex(item => item.id === assignment.id);
    if (index >= 0) d.stakeSpeakingAssignments[index] = { ...assignment };
    else d.stakeSpeakingAssignments.push({ ...assignment });
    this.data = d;
    emitStorageMutation({ type: 'save_stake_speaking_assignment', assignment: { ...assignment } });
  }

  deleteStakeSpeakingAssignmentsForProgram(programId: string): void {
    const d = this.data;
    if (!d.stakeSpeakingAssignments) return;
    d.stakeSpeakingAssignments = d.stakeSpeakingAssignments.filter(item => item.programId !== programId);
    this.data = d;
    emitStorageMutation({ type: 'delete_stake_speaking_assignments_for_program', programId });
  }

  // Unit Profiles
  getUnitProfile(unitId: string): UnitProfile | undefined {
    const p = this.data.unitProfiles?.find(item => item.unitId === unitId);
    if (!p) return undefined;
    return hydrateUnitProfileLeadership(p, unitId, {
      units: this.data.units,
      userAccounts: this.data.userAccounts,
      stakeSumoProfiles: this.data.stakeSumoProfiles,
      members: this.data.members,
      unitCallings: this.data.unitCallings,
    });
  }

  saveUnitProfile(profile: UnitProfile, options?: SyncLeadershipToCallingsOptions): void {
    const d = this.data;
    if (!d.unitProfiles) {
      d.unitProfiles = [];
    }
    if (profile.leadership) {
      profile.leadership = ensureMembrosDoSumoGroup(profile.leadership, profile.unitId);
    }
    const cleanProfile = prepareUnitProfileForSave(profile, d.unitProfiles);
    const index = d.unitProfiles.findIndex(p => p.unitId === cleanProfile.unitId);
    if (index >= 0) {
      d.unitProfiles[index] = cleanProfile;
    } else {
      d.unitProfiles.push(cleanProfile);
    }
    this.data = d;
    emitStorageMutation({ type: 'save_unit_profile', profile: { ...cleanProfile } });

    // Sincronização bidirecional com a lista de chamados, telefone dos membros e contas vinculadas
    if (cleanProfile.leadership) {
      const callings = this.getUnitCallings(cleanProfile.unitId);
      const previousById = new Map(callings.map(c => [c.id, c]));
      const members = this.getMembers(cleanProfile.unitId);
      const { updatedCallings, modifiedMembers } = syncLeadershipToCallings(
        cleanProfile.leadership,
        callings,
        cleanProfile.unitId,
        members,
        options
      );

      for (const m of modifiedMembers) {
        this.saveMember(m);
      }

      const latestData = this.data;
      if (latestData.userAccounts && latestData.userAccounts.length > 0) {
        let accountsModified = false;
        const now = new Date().toISOString();
        for (const group of cleanProfile.leadership) {
          for (const pos of group.positions || []) {
            if (!pos.isOpen && pos.memberId) {
              const nextPhone =
                pos.phone && !isFakeOrPlaceholderPhone(pos.phone)
                  ? normalizarTelefoneBrasil(pos.phone)
                  : undefined;
              if (!nextPhone && !options?.allowClearMemberPhone) continue;
              for (const acc of latestData.userAccounts) {
                if (acc.memberId === pos.memberId && acc.status !== 'inactive') {
                  if ((acc.phone || undefined) !== nextPhone) {
                    acc.phone = nextPhone;
                    acc.updatedAt = now;
                    accountsModified = true;
                  }
                }
              }
            }
          }
        }
        if (accountsModified) {
          this.data = latestData;
        }
      }

      if (latestData.unitCallings) {
        latestData.unitCallings = latestData.unitCallings.filter(c => c.unitId !== cleanProfile.unitId);
        latestData.unitCallings.push(...updatedCallings);
        this.data = latestData;
        for (const c of updatedCallings) {
          if (this.shouldEmitCallingListMutation(previousById.get(c.id), c)) {
            emitStorageMutation({ type: 'save_unit_calling', calling: { ...c }, scope: 'unit' });
          }
        }
      }
    }
  }

  // End Unit Profile helpers

  // Units
  getUnits(): Unit[] {
    return this.data.units;
  }
  
  getUnit(id: string): Unit | undefined {
    const idx = this.getIndexes();
    if (idx) return idx.unitsById.get(id);
    return this.data.units.find(u => u.id === id);
  }

  getUnitsByStake(stakeId: string): Unit[] {
    return this.data.units.filter(unit => unit.stakeId === stakeId);
  }

  getStakeForUnit(unitId: string): Stake | undefined {
    const stakeId = this.getUnit(unitId)?.stakeId;
    return stakeId ? this.getStake(stakeId) : undefined;
  }

  saveUnit(unit: Unit): void {
    const d = this.data;
    if (unit.stakeId && !d.stakes.some(stake => stake.id === unit.stakeId)) {
      throw new Error('A estaca vinculada à unidade não foi encontrada.');
    }
    const index = d.units.findIndex(u => u.id === unit.id);
    if (index >= 0) {
      d.units[index] = unit;
    } else {
      d.units.push(unit);
    }
    this.data = d;
    emitStorageMutation({ type: 'save_unit', unit: { ...unit } });
  }

  /** Persiste Unit e UnitProfile juntos; valida tudo antes de escrever no armazenamento. */
  saveUnitWithProfile(unit: Unit, profile: UnitProfile): void {
    const d = this.data;
    if (!unit.id.trim() || !unit.name.trim() || !unit.stakeId || !d.stakes.some(stake => stake.id === unit.stakeId)) {
      throw new Error('A unidade precisa de nome e estaca válida.');
    }
    if (profile.unitId !== unit.id || (profile.unitType !== 'ala' && profile.unitType !== 'ramo')) {
      throw new Error('O perfil deve pertencer à Ala ou ao Ramo informado.');
    }
    const cleanProfile = prepareUnitProfileForSave(profile, d.unitProfiles);
    const unitIndex = d.units.findIndex(item => item.id === unit.id);
    const profileIndex = d.unitProfiles?.findIndex(item => item.unitId === unit.id) ?? -1;
    if (unitIndex >= 0) d.units[unitIndex] = { ...unit };
    else d.units.push({ ...unit });
    if (!d.unitProfiles) d.unitProfiles = [];
    if (profileIndex >= 0) d.unitProfiles[profileIndex] = cleanProfile;
    else d.unitProfiles.push(cleanProfile);
    this.data = d;
    emitStorageMutation({ type: 'save_unit', unit: { ...unit } });
    emitStorageMutation({ type: 'save_unit_profile', profile: { ...cleanProfile } });
  }

  // Unit Callings (Chamados da Unidade)
  getUnitCallings(unitId: string): UnitCalling[] {
    const d = this.data;
    if (!d.unitCallings) {
      d.unitCallings = [];
    }
    let callings = d.unitCallings.filter(c => c.unitId === unitId);

    if (callings.length === 0) {
      const profile = this.getUnitProfile(unitId);
      const members = this.getMembers(unitId);
      const seeded = seedDefaultCallingsForUnit(unitId, profile, members);

      // Remove antigos e salva novos
      d.unitCallings = d.unitCallings.filter(c => c.unitId !== unitId);
      d.unitCallings.push(...seeded);
      this.persistSilently(d);
      callings = seeded;
    } else {
      const missingOfficial = mergeMissingOfficialUnitCallings(unitId, callings);
      let mutated = false;
      if (missingOfficial.length > 0) {
        callings = [...callings, ...missingOfficial];
        mutated = true;
      }

      // Saneia grafia canônica de tópico/subtópico oficial (ex.: "Ministrar Como o Salvador" -> "Ministrar como o Salvador")
      const canonicalized = callings.map((c) => {
        const canon = canonicalizeUnitCallingTopicAndSubtopic(c.organization, c.subtopic);
        if (canon.organization !== c.organization || (canon.subtopic || undefined) !== (c.subtopic || undefined)) {
          mutated = true;
          return { ...c, organization: canon.organization, subtopic: canon.subtopic };
        }
        return c;
      });

      // Reconcilia isCustom de chamados oficiais fixos sem afetar personalizados nem vagas extras
      const reconciled = reconcileOfficialUnitCallingsFlags(canonicalized);
      if (reconciled.changed) {
        mutated = true;
      }

      if (mutated) {
        d.unitCallings = d.unitCallings.filter(c => c.unitId !== unitId);
        d.unitCallings.push(...reconciled.callings);
        this.persistSilently(d);
        callings = reconciled.callings;
      }
    }
    return callings;
  }

  private shouldEmitCallingListMutation(
    prev: UnitCalling | undefined,
    next: UnitCalling
  ): boolean {
    if (!prev) return true;
    const normPrev = this.normalizeCallingForStorage(prev);
    const normNext = this.normalizeCallingForStorage(next);
    if (
      normPrev.organization !== normNext.organization ||
      (normPrev.subtopic || '') !== (normNext.subtopic || '') ||
      normPrev.title !== normNext.title ||
      (normPrev.memberId || '') !== (normNext.memberId || '') ||
      (normPrev.memberName || '') !== (normNext.memberName || '') ||
      (normPrev.memberUnitId || '') !== (normNext.memberUnitId || '') ||
      (normPrev.memberUnitName || '') !== (normNext.memberUnitName || '') ||
      (normPrev.dateAssigned || '') !== (normNext.dateAssigned || '') ||
      Boolean(normPrev.isCustom) !== Boolean(normNext.isCustom) ||
      Boolean(normPrev.sameAsBispo) !== Boolean(normNext.sameAsBispo) ||
      (normPrev.designation || '') !== (normNext.designation || '')
    ) {
      return true;
    }
    if ((normPrev.order ?? 0) !== (normNext.order ?? 0)) {
      return Boolean(
        normNext.memberId ||
          normNext.memberName?.trim() ||
          !isSynthesizedUnitCallingTemplateId(normNext.id)
      );
    }
    return false;
  }

  private normalizeCallingForStorage(
    calling: UnitCalling,
    scope: 'unit' | 'stake' = 'unit'
  ): UnitCalling {
    const cleanMemberName = calling.memberName
      ? formatBrazilianPersonName(calling.memberName)
      : '';
    const formattedOrg = formatCallingTitle(calling.organization);
    const formattedSub = calling.subtopic ? formatCallingTitle(calling.subtopic) : undefined;
    const canonical =
      scope === 'unit'
        ? canonicalizeUnitCallingTopicAndSubtopic(formattedOrg, formattedSub)
        : { organization: formattedOrg, subtopic: formattedSub };
    return {
      ...calling,
      organization: canonical.organization,
      subtopic: canonical.subtopic,
      title: formatCallingTitle(calling.title),
      memberName: cleanMemberName ? cleanMemberName : undefined,
    };
  }

  saveUnitCallingsList(unitId: string, callings: UnitCalling[]): void {
    const d = this.data;
    if (!d.unitCallings) {
      d.unitCallings = [];
    }
    const previousById = new Map(
      d.unitCallings.filter(c => c.unitId === unitId).map(c => [c.id, c])
    );
    const normalizedCallings = callings.map(c => this.normalizeCallingForStorage(c, 'unit'));
    const reconciledCallings = reconcileOfficialUnitCallingsFlags(normalizedCallings).callings;
    d.unitCallings = d.unitCallings.filter(c => c.unitId !== unitId);
    d.unitCallings.push(...reconciledCallings);
    this.data = d;

    // Sincroniza apenas chamados novos ou efetivamente alterados
    for (const c of reconciledCallings) {
      if (this.shouldEmitCallingListMutation(previousById.get(c.id), c)) {
        emitStorageMutation({ type: 'save_unit_calling', calling: { ...c }, scope: 'unit' });
        this.syncCallingWithProfile(c);
      }
    }
  }

  saveUnitCalling(calling: UnitCalling): void {
    const d = this.data;
    if (!d.unitCallings) {
      d.unitCallings = [];
    }
    const normalized = this.normalizeCallingForStorage(calling, 'unit');
    const index = d.unitCallings.findIndex(c => c.id === normalized.id);
    const now = new Date().toISOString();
    let updatedCalling: UnitCalling = {
      ...normalized,
      updatedAt: now,
    };
    if (index >= 0) {
      d.unitCallings[index] = updatedCalling;
      // Ao editar um registro existente, reconcilia isCustom contra vagas oficiais fixas
      const unitList = d.unitCallings.filter(c => c.unitId === updatedCalling.unitId);
      const reconciled = reconcileOfficialUnitCallingsFlags(unitList);
      if (reconciled.changed) {
        d.unitCallings = d.unitCallings.filter(c => c.unitId !== updatedCalling.unitId);
        d.unitCallings.push(...reconciled.callings);
        const found = reconciled.callings.find(c => c.id === updatedCalling.id);
        if (found) {
          updatedCalling = found;
        }
      }
    } else {
      d.unitCallings.push(updatedCalling);
    }
    this.data = d;
    emitStorageMutation({ type: 'save_unit_calling', calling: { ...updatedCalling }, scope: 'unit' });
    this.syncCallingWithProfile(updatedCalling);
  }

  deleteUnitCalling(id: string): void {
    const d = this.data;
    if (!d.unitCallings) return;
    const index = d.unitCallings.findIndex(c => c.id === id);
    if (index >= 0) {
      const removed = d.unitCallings.splice(index, 1)[0];
      this.data = d;
      emitStorageMutation({ type: 'delete_unit_calling', id });
      if (removed) {
        this.syncCallingWithProfile({ ...removed, memberId: undefined, memberName: undefined });
      }
    }
  }

  getMemberCallings(unitId: string, memberId: string, memberName?: string): UnitCalling[] {
    const callings = this.getUnitCallings(unitId);
    const normName = memberName ? memberName.trim().toLowerCase() : '';
    return callings.filter(c => {
      if (c.memberId && c.memberId === memberId) return true;
      if (normName && c.memberName && c.memberName.trim().toLowerCase() === normName) return true;
      return false;
    });
  }

  getStakeLeadershipCallings(stakeId: string = CONTAGEM_STAKE_ID): UnitCalling[] {
    const d = this.data;
    if (!d.stakeLeadershipCallings) {
      d.stakeLeadershipCallings = [];
    }
    let callings = d.stakeLeadershipCallings.filter(c => !c.unitId || c.unitId === stakeId);
    if (callings.length === 0) {
      const seeded = seedDefaultStakeCallings(stakeId);
      d.stakeLeadershipCallings.push(...seeded);
      this.persistSilently(d);
      callings = seeded;
    } else {
      const missingOfficial = mergeMissingOfficialStakeCallings(stakeId, callings);
      let mutated = false;
      if (missingOfficial.length > 0) {
        callings = [...callings, ...missingOfficial];
        mutated = true;
      }
      const reconciled = reconcileOfficialStakeCallingsFlags(callings);
      if (reconciled.changed) {
        callings = reconciled.callings;
        mutated = true;
      }
      if (mutated) {
        d.stakeLeadershipCallings = d.stakeLeadershipCallings.filter(c => c.unitId && c.unitId !== stakeId);
        d.stakeLeadershipCallings.push(...callings);
        this.persistSilently(d);
      }
    }
    return callings;
  }

  saveStakeLeadershipCallingsList(stakeId: string, callings: UnitCalling[]): void {
    const d = this.data;
    if (!d.stakeLeadershipCallings) {
      d.stakeLeadershipCallings = [];
    }
    const previousById = new Map(
      d.stakeLeadershipCallings
        .filter(c => !c.unitId || c.unitId === stakeId)
        .map(c => [c.id, c])
    );
    const normalized = callings.map(c => this.normalizeCallingForStorage(c, 'stake'));
    const reconciled = reconcileOfficialStakeCallingsFlags(normalized).callings;
    d.stakeLeadershipCallings = d.stakeLeadershipCallings.filter(c => c.unitId && c.unitId !== stakeId);
    d.stakeLeadershipCallings.push(...reconciled);
    this.data = d;
    for (const c of reconciled) {
      if (this.shouldEmitCallingListMutation(previousById.get(c.id), c)) {
        emitStorageMutation({ type: 'save_unit_calling', calling: { ...c }, scope: 'stake' });
      }
    }
  }

  saveStakeLeadershipCalling(calling: UnitCalling): void {
    const d = this.data;
    if (!d.stakeLeadershipCallings) {
      d.stakeLeadershipCallings = [];
    }
    const normalized = this.normalizeCallingForStorage(calling, 'stake');
    const index = d.stakeLeadershipCallings.findIndex(c => c.id === normalized.id);
    const now = new Date().toISOString();
    let updated: UnitCalling = {
      ...normalized,
      updatedAt: now,
    };
    if (index >= 0) {
      d.stakeLeadershipCallings[index] = updated;
      const stakeId = updated.unitId || CONTAGEM_STAKE_ID;
      const stakeList = d.stakeLeadershipCallings.filter(c => !c.unitId || c.unitId === stakeId);
      const reconciled = reconcileOfficialStakeCallingsFlags(stakeList);
      if (reconciled.changed) {
        d.stakeLeadershipCallings = d.stakeLeadershipCallings.filter(c => c.unitId && c.unitId !== stakeId);
        d.stakeLeadershipCallings.push(...reconciled.callings);
        const found = reconciled.callings.find(c => c.id === updated.id);
        if (found) {
          updated = found;
        }
      }
    } else {
      d.stakeLeadershipCallings.push(updated);
    }
    this.data = d;
    emitStorageMutation({ type: 'save_unit_calling', calling: { ...updated }, scope: 'stake' });
  }

  deleteStakeLeadershipCalling(id: string): void {
    const d = this.data;
    if (!d.stakeLeadershipCallings) return;
    const index = d.stakeLeadershipCallings.findIndex(c => c.id === id);
    if (index >= 0) {
      d.stakeLeadershipCallings.splice(index, 1);
      this.data = d;
      emitStorageMutation({ type: 'delete_unit_calling', id });
    }
  }

  private syncCallingWithProfile(calling: UnitCalling): void {
    const profile = this.getUnitProfile(calling.unitId);
    if (!profile || !profile.leadership) return;

    profile.leadership = ensureStandardLeadershipGroups(profile.leadership, calling.unitId);
    const members = this.getMembers(calling.unitId);
    let modified = syncCallingToLeadership(calling, profile.leadership, members);

    // Se o chamado ficou vago, reaplica os demais chamados preenchidos da unidade
    // para evitar limpar uma posição que ainda está ocupada por outro registro (ex.: duplicata).
    if (modified && !calling.memberName?.trim()) {
      const otherFilled = (this.data.unitCallings || []).filter(
        (c) =>
          c.unitId === calling.unitId &&
          c.id !== calling.id &&
          Boolean(c.memberName?.trim())
      );
      for (const other of otherFilled) {
        if (syncCallingToLeadership(other, profile.leadership, members)) {
          modified = true;
        }
      }
    }

    if (modified) {
      const d = this.data;
      const cleanProfile = prepareUnitProfileForSave(profile, d.unitProfiles);
      const index = (d.unitProfiles || []).findIndex(p => p.unitId === cleanProfile.unitId);
      if (index >= 0 && d.unitProfiles) {
        d.unitProfiles[index] = cleanProfile;
      } else if (d.unitProfiles) {
        d.unitProfiles.push(cleanProfile);
      }
      this.data = d;
    }
  }

  // Groups linked to units
  getGroup(id: string): UnitGroup | undefined {
    const idx = this.getIndexes();
    if (idx) {
      const found = idx.groupsById.get(id);
      return found ? { ...found } : undefined;
    }
    return getLinkedGroup(this.data.groups, id);
  }

  getStakeForGroup(groupId: string): Stake | undefined {
    const unitId = this.getGroup(groupId)?.responsibleUnitId;
    return unitId ? this.getStakeForUnit(unitId) : undefined;
  }

  getGroupsForUnit(unitId: string, includeInactive = false): UnitGroup[] {
    return getGroupsForUnit(this.data.groups, unitId, { includeInactive });
  }

  getActiveGroupsForUnit(unitId: string): UnitGroup[] {
    if (this.getUnit(unitId)?.active === false) return [];
    return getActiveGroupsForUnit(this.data.groups, unitId);
  }

  hasActiveGroups(unitId: string): boolean {
    if (this.getUnit(unitId)?.active === false) return false;
    return hasActiveGroups(this.data.groups, unitId);
  }

  saveGroup(group: UnitGroup): void {
    const d = this.data;
    const responsibleUnit = d.units.find(unit => unit.id === group.responsibleUnitId);
    if (!responsibleUnit) {
      throw new Error('A unidade responsável pelo grupo não foi encontrada.');
    }
    if (responsibleUnit.active === false && group.status === 'active') {
      throw new Error('Não é possível operar um grupo de unidade inativa.');
    }
    if (!group.id.trim() || !group.name.trim()) {
      throw new Error('O grupo precisa de identificador e nome.');
    }
    if (!group.dayOfWeek.trim() || !group.time.trim()) {
      throw new Error('O grupo precisa de dia e horário.');
    }
    const duplicateActiveName = d.groups.some(item => (
      item.id !== group.id
      && item.responsibleUnitId === group.responsibleUnitId
      && item.status === 'active'
      && normalizeSearchString(item.name) === normalizeSearchString(group.name)
    ));
    if (duplicateActiveName) {
      throw new Error('Já existe um grupo ativo com esse nome nesta unidade.');
    }

    const index = d.groups.findIndex(item => item.id === group.id);
    if (index >= 0) {
      const current = d.groups[index];
      const hasHistory = d.sessions.some(session => session.groupId === group.id);
      const hasAssignments = d.members.some(member => member.assignedGroupId === group.id);
      if ((hasHistory || hasAssignments) && current.responsibleUnitId !== group.responsibleUnitId) {
        throw new Error('A unidade responsável não pode ser alterada após o grupo possuir histórico ou designações.');
      }
      d.groups[index] = { ...group };
    } else {
      d.groups.push({ ...group });
    }
    this.data = d;
    emitStorageMutation({ type: 'save_group', group: { ...group } });
  }

  createOrReactivateGroup(
    input: CreateUnitGroupInput,
    now = new Date().toISOString()
  ): { group: UnitGroup; reactivated: boolean } {
    const responsibleUnit = this.getUnit(input.responsibleUnitId);
    if (!responsibleUnit) {
      throw new Error('A unidade responsável pelo grupo não foi encontrada.');
    }
    if (responsibleUnit.active === false) {
      throw new Error('Não é possível operar um grupo de unidade inativa.');
    }
    const id = `g_${generateId()}`;
    const result = createOrReactivateUnitGroup(this.data.groups, input, { id, now });
    this.saveGroup(result.group);
    return result;
  }

  updateGroupForUnit(
    groupId: string,
    unitId: string,
    updates: Pick<UnitGroup, 'name' | 'dayOfWeek' | 'time' | 'location'> & { onlineUrl?: string }
  ): UnitGroup {
    const group = this.getGroup(groupId);
    if (!group || group.responsibleUnitId !== unitId) {
      throw new Error('Grupo não encontrado no escopo da unidade.');
    }
    const updated: UnitGroup = {
      ...group,
      name: updates.name.trim(),
      dayOfWeek: updates.dayOfWeek.trim(),
      time: updates.time.trim(),
      location: updates.location.trim(),
      onlineUrl: updates.onlineUrl !== undefined ? (updates.onlineUrl.trim() || undefined) : group.onlineUrl,
      updatedAt: new Date().toISOString(),
    };
    this.saveGroup(updated);
    return updated;
  }

  inactivateGroupForUnit(
    groupId: string,
    unitId: string,
    inactivatedAt?: string,
    options?: { unassignMembers?: boolean }
  ): UnitGroup {
    const group = this.getGroup(groupId);
    if (!group || group.responsibleUnitId !== unitId) {
      throw new Error('Grupo não encontrado no escopo da unidade.');
    }
    const updated = this.inactivateGroup(groupId, inactivatedAt);
    if (options?.unassignMembers) {
      const d = this.data;
      d.members = unassignMembersFromGroup(d.members, groupId);
      this.data = d;
    }
    return updated;
  }

  activateGroupForUnit(groupId: string, unitId: string, activatedAt?: string): UnitGroup {
    const group = this.getGroup(groupId);
    if (!group || group.responsibleUnitId !== unitId) {
      throw new Error('Grupo não encontrado no escopo da unidade.');
    }
    return this.activateGroup(groupId, activatedAt);
  }

  inactivateGroup(groupId: string, inactivatedAt = new Date().toISOString()): UnitGroup {
    const d = this.data;
    const index = d.groups.findIndex(group => group.id === groupId);
    if (index < 0) {
      throw new Error('Grupo vinculado não encontrado.');
    }

    const updated = inactivateGroupEntity(d.groups[index], inactivatedAt);
    d.groups[index] = updated;
    this.data = d;
    return updated;
  }

  activateGroup(groupId: string, activatedAt = new Date().toISOString()): UnitGroup {
    const d = this.data;
    const index = d.groups.findIndex(group => group.id === groupId);
    if (index < 0) {
      throw new Error('Grupo vinculado não encontrado.');
    }

    if (d.units.find(unit => unit.id === d.groups[index].responsibleUnitId)?.active === false) {
      throw new Error('Não é possível operar um grupo de unidade inativa.');
    }

    const updated = activateGroupEntity(d.groups[index], activatedAt);
    d.groups[index] = updated;
    this.data = d;
    return updated;
  }

  // Members
  getMembers(unitId?: string): Member[] {
    const idx = this.getIndexes();
    const list = unitId
      ? (idx ? (idx.membersByUnitId.get(unitId) ?? []) : this.data.members.filter(m => m.unitId === unitId))
      : this.data.members;
    let needsSave = false;
    const cleaned = list.map(m => {
      if ((m.hasAaronicPriesthood || m.aaronicPriesthoodDate) && (calculateMemberStatus(m) !== 'novo_membro' || m.gender !== 'M' || m.isFriendOfChurch)) {
        needsSave = true;
        return {
          ...m,
          hasAaronicPriesthood: undefined,
          aaronicPriesthoodDate: undefined,
        };
      }
      return m;
    });

    if (needsSave && typeof window !== 'undefined') {
      const d = this.data;
      cleaned.forEach(cleanMember => {
        const idxMember = d.members.findIndex(m => m.id === cleanMember.id);
        if (idxMember >= 0) d.members[idxMember] = cleanMember;
      });
      this.persistSilently(d);
    }

    return cleaned;
  }

  getMembersForUnitAtDate(unitId: string, date: string): Member[] {
    const allMembers = this.getMembers();
    return filterMembersForUnitAtDate(allMembers, unitId, date);
  }

  getMember(id: string): Member | undefined {
    const idx = this.getIndexes();
    const member = idx ? idx.membersById.get(id) : this.data.members.find(m => m.id === id);
    if (!member) return undefined;
    if ((member.hasAaronicPriesthood || member.aaronicPriesthoodDate) && (calculateMemberStatus(member) !== 'novo_membro' || member.gender !== 'M' || member.isFriendOfChurch)) {
      const cleaned = {
        ...member,
        hasAaronicPriesthood: undefined,
        aaronicPriesthoodDate: undefined,
      };
      if (typeof window !== 'undefined') {
        const d = this.data;
        const memberIdx = d.members.findIndex(m => m.id === id);
        if (memberIdx >= 0) {
          d.members[memberIdx] = cleaned;
          this.persistSilently(d);
        }
      }
      return cleaned;
    }
    return member;
  }

  getMemberForUnit(id: string, unitId: string): Member | undefined {
    const member = this.getMember(id);
    return member?.unitId === unitId ? member : undefined;
  }

  saveMember(
    member: Member,
    options?: { skipFamilyCleanup?: boolean; missionaryFieldsOnly?: boolean }
  ): void {
    
    // Sanitização e Cópia
    const sanitized = { ...member };
    sanitized.fullName = formatBrazilianPersonName(sanitized.fullName);

    if (sanitized.friendInfo) {
      sanitized.friendInfo = {
        ...sanitized.friendInfo,
        invitedByName: sanitized.friendInfo.invitedByName
          ? formatBrazilianPersonName(sanitized.friendInfo.invitedByName)
          : undefined,
        invitedBy: sanitized.friendInfo.invitedBy
          ? formatBrazilianPersonName(sanitized.friendInfo.invitedBy)
          : undefined,
      };
    }

    // Normalizar telefone
    if (sanitized.phone) {
      sanitized.phone = normalizarTelefoneBrasil(sanitized.phone);
    }
    
    // Migração/Conversão automática: Se era Amigo da Igreja mas recebeu data de batismo, converte para membro/novo membro
    if (sanitized.isFriendOfChurch && sanitized.baptismDate && sanitized.baptismDate.trim().length > 0) {
      sanitized.isFriendOfChurch = false;
      sanitized.participatesInAttendance = true; // Por padrão, ao se tornar membro, entra na lista
    }

    if (!sanitized.isFriendOfChurch) {
      sanitized.address = undefined;
    }

    if (sanitized.assignedGroupId && !sanitized.assignedGroupId.trim()) {
      sanitized.assignedGroupId = undefined;
    }

    // Limpeza automática de Sacerdócio Aarônico se completou 1 ano de batismo ou não é elegível
    if (sanitized.hasAaronicPriesthood || sanitized.aaronicPriesthoodDate) {
      const isRecentConvert = calculateMemberStatus(sanitized) === 'novo_membro';
      if (!isRecentConvert || sanitized.gender !== 'M' || sanitized.isFriendOfChurch) {
        sanitized.hasAaronicPriesthood = undefined;
        sanitized.aaronicPriesthoodDate = undefined;
      }
    }

    const d = this.data;
    const index = d.members.findIndex(m => m.id === sanitized.id);
    const existingMember = index >= 0 ? d.members[index] : undefined;
    if (existingMember && existingMember.unitId !== sanitized.unitId) {
      sanitized.assignedGroupId = undefined;
    }
    validateMemberGroupAssignment(d.groups, sanitized, existingMember);

    // Se houve mudança de unidade (transferência individual ou direta do membro)
    const modifiedFamiliesOnTransfer: UnitFamily[] = [];
    const deletedFamilyIdsOnTransfer: Array<{ id: string; unitId: string }> = [];
    const modifiedCallingsOnTransfer: UnitCalling[] = [];
    if (existingMember && existingMember.unitId !== sanitized.unitId && !options?.skipFamilyCleanup) {
      const fromUnitId = existingMember.unitId;
      const now = new Date().toISOString();

      // 1. Remove a pessoa da composição de qualquer família na Unidade A
      if (d.families) {
        for (const fam of d.families) {
          if (fam.unitId === fromUnitId && fam.members.some(m => m.memberId === sanitized.id)) {
            fam.members = fam.members.filter(m => m.memberId !== sanitized.id);
            if (fam.leaderMemberId === sanitized.id) {
              if (fam.members.length === 1) {
                // Responsável único quando resta somente uma pessoa
                fam.leaderMemberId = fam.members[0].memberId;
              } else {
                // Não atribui arbitrariamente a liderança familiar quando houver múltiplas pessoas
                fam.leaderMemberId = '';
              }
            }
            fam.updatedAt = now;
            if (fam.members.length === 0) {
              deletedFamilyIdsOnTransfer.push({ id: fam.id, unitId: fam.unitId });
            } else {
              modifiedFamiliesOnTransfer.push({ ...fam, members: fam.members.map(m => ({ ...m })) });
            }
          }
        }
        // Remove famílias que ficaram com 0 integrantes após transferência individual
        d.families = d.families.filter(fam => fam.members.length > 0);
      }

      // 2. Desvincula chamados locais da unidade de origem deixando vaga aberta
      if (d.unitCallings) {
        for (const c of d.unitCallings) {
          if (c.unitId === fromUnitId && c.memberId === sanitized.id) {
            c.memberId = undefined;
            c.memberName = undefined;
            c.dateAssigned = undefined;
            modifiedCallingsOnTransfer.push({ ...c });
          }
        }
      }

      // 3. Desvincula posições no perfil da unidade de origem deixando vaga aberta
      if (d.unitProfiles) {
        const profile = d.unitProfiles.find(p => p.unitId === fromUnitId);
        if (profile?.leadership) {
          for (const g of profile.leadership) {
            for (const pos of g.positions) {
              if (pos.memberId === sanitized.id) {
                pos.memberId = undefined;
                pos.name = undefined;
                pos.phone = undefined;
                pos.isOpen = true;
              }
            }
          }
        }
      }

      // 4. Limpa vínculo com grupos da unidade anterior
      sanitized.assignedGroupId = undefined;
    }

    if (index >= 0) {
      d.members[index] = sanitized;
    } else {
      d.members.push(sanitized);
    }

    // Sincroniza telefone do membro com eventual conta de usuário vinculada
    if (d.userAccounts && d.userAccounts.length > 0) {
      const nextAccountPhone =
        sanitized.phone && !isFakeOrPlaceholderPhone(sanitized.phone)
          ? sanitized.phone
          : undefined;
      const now = new Date().toISOString();
      for (const acc of d.userAccounts) {
        if (acc.memberId === sanitized.id && acc.status !== 'inactive') {
          if ((acc.phone || undefined) !== nextAccountPhone) {
            acc.phone = nextAccountPhone;
            acc.updatedAt = now;
          }
        }
      }
    }

    this.data = d;
    emitStorageMutation({
      type: 'save_member',
      member: { ...sanitized },
      isNew: !existingMember,
      previousUnitId: existingMember?.unitId,
      ...(options?.missionaryFieldsOnly ? { missionaryFieldsOnly: true } : {}),
    });
    for (const fam of modifiedFamiliesOnTransfer) {
      emitStorageMutation({ type: 'save_family', family: fam });
    }
    for (const removed of deletedFamilyIdsOnTransfer) {
      emitStorageMutation({ type: 'delete_family', id: removed.id, unitId: removed.unitId });
    }
    for (const calling of modifiedCallingsOnTransfer) {
      emitStorageMutation({ type: 'save_unit_calling', calling, scope: 'unit' });
    }
  }

  saveMemberForUnit(
    member: Member,
    unitId: string,
    options?: { skipFamilyCleanup?: boolean; missionaryFieldsOnly?: boolean }
  ): void {
    if (member.unitId !== unitId) {
      throw new Error('O membro não pertence ao escopo da unidade informada.');
    }
    const existing = this.getMember(member.id);
    if (existing && existing.unitId !== unitId) {
      throw new Error('Não é permitido alterar um membro de outra unidade.');
    }
    this.saveMember(member, options);
  }

  getActiveAssignedGroup(member?: Member | { assignedGroupId?: string } | null): UnitGroup | undefined {
    return getActiveAssignedGroup(this.data.groups, member);
  }

  getMembersForCallList(unitId: string, groupId?: string | null): Member[] {
    const members = this.getMembers(unitId);
    return sortMembersForCallList(members, groupId);
  }

  // Famílias da Unidade (Hospedeiras / Administrativas)
  getFamilies(unitId: string): UnitFamily[] {
    const families = this.data.families || [];
    return families.filter(f => f.unitId === unitId);
  }

  // Famílias Visíveis na Unidade (Somente as da própria unidade, isolamento rígido)
  getVisibleFamilies(unitId: string): UnitFamily[] {
    const families = this.data.families || [];
    return families.filter(f => f.unitId === unitId);
  }

  getFamily(id: string): UnitFamily | undefined {
    return (this.data.families || []).find(f => f.id === id);
  }

  getFamilyForMember(unitId: string, memberId: string): UnitFamily | undefined {
    if (!unitId || !memberId) return undefined;
    const families = this.data.families || [];
    return families.find(f => f.unitId === unitId && f.members.some(m => m.memberId === memberId));
  }

  saveFamily(family: UnitFamily): void {
    const d = this.data;
    if (!d.families) {
      d.families = [];
    }

    const now = new Date().toISOString();
    const cleanFamily: UnitFamily = {
      ...family,
      name: formatBrazilianFamilyName(family.name || ''),
      updatedAt: now,
      createdAt: family.createdAt || now,
    };

    // Isolamento rígido de unidade: filtra integrantes que não pertençam à mesma unidade
    cleanFamily.members = cleanFamily.members.filter(m => {
      const member = this.getMember(m.memberId);
      return member?.unitId === cleanFamily.unitId;
    });

    // Desvincula membros desta família de qualquer outra família (em qualquer unidade)
    const modifiedOtherFamilies: UnitFamily[] = [];
    const deletedOtherFamilies: Array<{ id: string; unitId: string }> = [];
    const newMemberIds = new Set(cleanFamily.members.map(m => m.memberId));
    for (const otherFam of d.families) {
      if (otherFam.id !== cleanFamily.id) {
        const hasOverlap = otherFam.members.some(m => newMemberIds.has(m.memberId));
        if (hasOverlap) {
          otherFam.members = otherFam.members.filter(m => !newMemberIds.has(m.memberId));
          // Se o líder foi removido da outra família, reatribui o líder se restar apenas 1 pessoa; se restarem múltiplas pessoas, NÃO atribui arbitrariamente
          if (otherFam.leaderMemberId && newMemberIds.has(otherFam.leaderMemberId)) {
            if (otherFam.members.length === 1) {
              otherFam.leaderMemberId = otherFam.members[0].memberId;
            } else {
              otherFam.leaderMemberId = '';
            }
          }
          otherFam.updatedAt = now;
          if (otherFam.members.length === 0) {
            deletedOtherFamilies.push({ id: otherFam.id, unitId: otherFam.unitId });
          } else {
            modifiedOtherFamilies.push({ ...otherFam, members: otherFam.members.map(m => ({ ...m })) });
          }
        }
      }
    }

    // Remove famílias que ficaram com 0 integrantes após transferência
    d.families = d.families.filter(f => f.id === cleanFamily.id || f.members.length > 0);

    // Se a família possui apenas 1 pessoa, essa pessoa é automaticamente o líder
    if (cleanFamily.members.length === 1) {
      cleanFamily.leaderMemberId = cleanFamily.members[0].memberId;
    }

    // Só salva/adiciona se tiver integrantes válidos
    if (cleanFamily.members.length > 0) {
      const index = d.families.findIndex(f => f.id === cleanFamily.id);
      if (index >= 0) {
        d.families[index] = cleanFamily;
      } else {
        d.families.push(cleanFamily);
      }
    } else {
      // Se a família ficou vazia, garante que seja removida da lista
      d.families = d.families.filter(f => f.id !== cleanFamily.id);
    }

    this.persist();
    for (const fam of modifiedOtherFamilies) {
      emitStorageMutation({ type: 'save_family', family: fam });
    }
    for (const removed of deletedOtherFamilies) {
      emitStorageMutation({ type: 'delete_family', id: removed.id, unitId: removed.unitId });
    }
    if (cleanFamily.members.length > 0) {
      emitStorageMutation({
        type: 'save_family',
        family: { ...cleanFamily, members: cleanFamily.members.map(m => ({ ...m })) },
      });
    } else {
      emitStorageMutation({ type: 'delete_family', id: cleanFamily.id, unitId: cleanFamily.unitId });
    }
  }

  deleteFamily(id: string): void {
    const d = this.data;
    if (!d.families) return;
    const removed = d.families.find(f => f.id === id);
    d.families = d.families.filter(f => f.id !== id);
    this.persist();
    emitStorageMutation({ type: 'delete_family', id, unitId: removed?.unitId });
  }

  // Reorganizações de Unidade
  getUnitReorganizations(stakeId?: string): UnitReorganization[] {
    const list = this.data.unitReorganizations || [];
    if (stakeId) {
      return list.filter(r => r.stakeId === stakeId);
    }
    return [...list];
  }

  getUnitReorganization(id: string): UnitReorganization | undefined {
    return (this.data.unitReorganizations || []).find(r => r.id === id);
  }

  getActiveReorganizationDraft(stakeId?: string): UnitReorganization | undefined {
    const list = this.getUnitReorganizations(stakeId);
    return list.find(r => r.status === 'draft');
  }

  saveUnitReorganization(reorganization: UnitReorganization): void {
    const d = this.data;
    if (!d.unitReorganizations) {
      d.unitReorganizations = [];
    }
    const now = new Date().toISOString();
    const clean: UnitReorganization = {
      ...reorganization,
      updatedAt: now,
      createdAt: reorganization.createdAt || now,
    };
    const index = d.unitReorganizations.findIndex(r => r.id === clean.id);
    if (index >= 0) {
      d.unitReorganizations[index] = clean;
    } else {
      d.unitReorganizations.push(clean);
    }
    this.persist();
  }

  deleteUnitReorganizationDraft(id: string): void {
    const d = this.data;
    if (!d.unitReorganizations) return;
    d.unitReorganizations = d.unitReorganizations.filter(r => !(r.id === id && r.status === 'draft'));
    this.persist();
  }

  // Sessions
  getSessions(unitId: string): AttendanceSession[] {
    const idx = this.getIndexes();
    if (idx) {
      return (idx.sessionsByUnitId.get(unitId) ?? []).filter(session =>
        isSessionInMeetingScope(session, unitId)
      );
    }
    return this.data.sessions
      .filter(session => isSessionInMeetingScope(session, unitId))
      .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
  }

  getGroupSessions(groupId: string): AttendanceSession[] {
    const group = this.getGroup(groupId);
    if (!group) return [];
    const idx = this.getIndexes();
    if (idx) {
      return (idx.sessionsByUnitId.get(group.responsibleUnitId) ?? []).filter(session =>
        isSessionInMeetingScope(session, group.responsibleUnitId, groupId)
      );
    }
    return this.data.sessions
      .filter(session => isSessionInMeetingScope(session, group.responsibleUnitId, groupId))
      .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
  }

  getAllSessionsForUnit(unitId: string): AttendanceSession[] {
    const idx = this.getIndexes();
    if (idx) {
      return [...(idx.sessionsByUnitId.get(unitId) ?? [])];
    }
    return this.data.sessions
      .filter(session => session.unitId === unitId)
      .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
  }
  
  getAllSessions(): AttendanceSession[] {
    return [...this.data.sessions].sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
  }

  getSession(id: string): AttendanceSession | undefined {
    const idx = this.getIndexes();
    if (idx) return idx.sessionsById.get(id);
    return this.data.sessions.find(s => s.id === id);
  }

  getSessionForUnit(id: string, unitId: string): AttendanceSession | undefined {
    const session = this.getSession(id);
    return session?.unitId === unitId ? session : undefined;
  }
  
  getSessionByDate(unitId: string, date: string, groupId?: string): AttendanceSession | undefined {
    return findSessionByDateInMeetingScope(this.data.sessions, unitId, date, groupId);
  }

  saveSession(
    session: AttendanceSession,
    records: AttendanceRecord[],
    options?: { retroactivePermissionId?: string }
  ): void {
    // 1. Enforce that only Sundays can be saved
    if (!session.sessionDate) {
      throw new Error('Data da sessão inválida.');
    }
    const [y, m, d] = session.sessionDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    if (dateObj.getDay() !== 0) {
      throw new Error('Somente domingos podem ser salvos como frequência da reunião sacramental.');
    }

    const dState = this.data;

    // A frequência principal e cada grupo formam escopos diferentes. Isso
    // permite reuniões na mesma unidade e data sem sobrescrita entre elas.
    const existingByScope = findSessionByDateInMeetingScope(
      dState.sessions,
      session.unitId,
      session.sessionDate,
      session.groupId
    );
    const existingById = dState.sessions.find(item => item.id === session.id);
    if (existingById && !isSessionInMeetingScope(existingById, session.unitId, session.groupId)) {
      throw new Error('O escopo de uma frequência existente não pode ser alterado.');
    }

    const isHistoricalCorrection = Boolean(existingByScope);
    const unit = dState.units.find(item => item.id === session.unitId);
    if (unit?.active === false && !isHistoricalCorrection) {
      throw new Error('Não é possível criar frequência para uma unidade inativa.');
    }
    validateGroupSessionScope(dState.groups, session, {
      allowInactive: isHistoricalCorrection,
    });
    
    // 2. Check if a session already exists for the same unit and date
    const existingIndex = existingByScope
      ? dState.sessions.findIndex(item => item.id === existingByScope.id)
      : -1;

    let targetSessionId = session.id;
    let savedSession: AttendanceSession;

    if (existingIndex >= 0) {
      // Existing session for this unit + date -> update in place
      targetSessionId = dState.sessions[existingIndex].id;
      savedSession = {
        ...session,
        id: targetSessionId,
        _version: session._version ?? dState.sessions[existingIndex]._version,
        createdAt: dState.sessions[existingIndex].createdAt || session.createdAt,
        updatedAt: new Date().toISOString()
      };
      dState.sessions[existingIndex] = savedSession;
    } else {
      savedSession = session;
      const sIndex = dState.sessions.findIndex(s => s.id === session.id);
      if (sIndex >= 0) {
        dState.sessions[sIndex] = session;
      } else {
        dState.sessions.push(session);
      }
    }

    // 3. Replace records for this session cleanly
    dState.records = dState.records.filter(
      r => r.sessionId !== targetSessionId && r.sessionId !== session.id
    );
    const mappedRecords = records.map(r => ({
      ...r,
      id: r.id && r.id.startsWith(`r_${targetSessionId}_`) ? r.id : `r_${targetSessionId}_${r.memberId}`,
      sessionId: targetSessionId
    }));
    dState.records.push(...mappedRecords);

    this.data = dState;
    emitStorageMutation({
      type: 'save_session',
      session: { ...savedSession },
      records: mappedRecords.map(r => ({ ...r })),
      ...(options?.retroactivePermissionId
        ? { retroactivePermissionId: options.retroactivePermissionId }
        : {}),
    });
  }

  saveSessionForUnit(
    session: AttendanceSession,
    records: AttendanceRecord[],
    unitId: string,
    options?: { retroactivePermissionId?: string }
  ): void {
    if (session.unitId !== unitId) {
      throw new Error('A frequência não pertence ao escopo da unidade informada.');
    }
    const existing = this.getSession(session.id);
    if (existing && existing.unitId !== unitId) {
      throw new Error('Não é permitido alterar uma frequência de outra unidade.');
    }
    const foreignMember = records.find(record => {
      const member = this.getMember(record.memberId);
      if (!member) return false;
      if (member.unitId === unitId) return false;
      return getMemberUnitAtDate(member, session.sessionDate) !== unitId;
    });
    if (foreignMember) {
      throw new Error('A frequência contém uma pessoa vinculada a outra unidade.');
    }
    this.saveSession(session, records, options);
  }

  public updateSessionRemoteVersion(
    unitId: string,
    sessionDate: string,
    groupId: string | undefined,
    serverVersion: number
  ): void {
    if (!Number.isFinite(serverVersion) || serverVersion < 1) return;
    setMutationBusSuspended(true);
    try {
      const d = this.data;
      const target = findSessionByDateInMeetingScope(d.sessions, unitId, sessionDate, groupId);
      if (!target) return;
      target._version = serverVersion;
      this.persistSilently(d);
    } finally {
      setMutationBusSuspended(false);
    }
  }

  deleteSession(id: string): void {
    const dState = this.data;
    const removed = dState.sessions.find(s => s.id === id);
    dState.sessions = dState.sessions.filter(s => s.id !== id);
    dState.records = dState.records.filter(r => r.sessionId !== id);
    this.data = dState;
    emitStorageMutation({
      type: 'delete_session',
      id,
      unitId: removed?.unitId,
      sessionDate: removed?.sessionDate,
      groupId: removed?.groupId,
    });
  }

  deleteSessionForUnit(id: string, unitId: string): void {
    const session = this.getSession(id);
    if (!session || session.unitId !== unitId) {
      throw new Error('A frequência não pertence ao escopo da unidade informada.');
    }
    this.deleteSession(id);
  }

  // Records
  getRecordsForSession(sessionId: string): AttendanceRecord[] {
    const idx = this.getIndexes();
    if (idx) {
      return [...(idx.recordsBySessionId.get(sessionId) ?? [])];
    }
    return this.data.records.filter(r => r.sessionId === sessionId);
  }
  
  getRecordsForMember(memberId: string): AttendanceRecord[] {
    const idx = this.getIndexes();
    if (idx) {
      return [...(idx.recordsByMemberId.get(memberId) ?? [])];
    }
    return this.data.records.filter(r => r.memberId === memberId);
  }

  // Consolidated Attendance
  getConsolidatedAttendanceForDate(unitId: string, date: string): ConsolidatedDateResult {
    return calculateConsolidatedAttendanceForDate({
      date,
      unitId,
      sessions: this.getAllSessionsForUnit(unitId),
      records: this.data.records,
      members: this.getMembersForUnitAtDate(unitId, date),
      groups: this.getGroupsForUnit(unitId, true),
    });
  }

  // Nominal Attribution Layer
  getSessionNominalAttributions(sessionId: string): NominalAttributionRecord[] {
    const session = this.getSession(sessionId);
    if (!session) return [];
    return getSessionNominalAttributions(
      sessionId,
      session.unitId,
      this.getAllSessionsForUnit(session.unitId),
      this.data.records,
      this.getMembersForUnitAtDate(session.unitId, session.sessionDate),
      this.getGroupsForUnit(session.unitId, true)
    );
  }

  getMemberNominalAttribution(memberId: string, sessionId: string): NominalAttributionRecord | undefined {
    const session = this.getSession(sessionId);
    if (!session) return undefined;
    return getMemberNominalAttribution(
      memberId,
      sessionId,
      session.unitId,
      this.getAllSessionsForUnit(session.unitId),
      this.data.records,
      this.getMembersForUnitAtDate(session.unitId, session.sessionDate),
      this.getGroupsForUnit(session.unitId, true)
    );
  }

  // Attendance Overlap Notice
  getAttendanceOverlapNotice(
    currentSession: AttendanceSession,
    presentMemberIds: readonly string[] | ReadonlySet<string>
  ): AttendanceOverlapNotice {
    const unit = this.getUnit(currentSession.unitId);
    return getAttendanceOverlapNotice({
      unitId: currentSession.unitId,
      date: currentSession.sessionDate,
      currentSession,
      presentMemberIds,
      sessions: this.getAllSessionsForUnit(currentSession.unitId),
      records: this.data.records,
      members: this.getMembersForUnitAtDate(currentSession.unitId, currentSession.sessionDate),
      groups: this.getGroupsForUnit(currentSession.unitId, false),
      unitName: unit?.name,
    });
  }


  // Stake Conferences (administrative SUMO)
  getStakeConferences(stakeId: string): StakeConference[] {
    return (this.data.stakeConferences || []).filter(c => c.stakeId === stakeId);
  }

  getStakeConferenceById(id: string): StakeConference | undefined {
    return (this.data.stakeConferences || []).find(c => c.id === id);
  }

  saveStakeConference(conference: StakeConference): void {
    this.data.stakeConferences = this.data.stakeConferences || [];
    const index = this.data.stakeConferences.findIndex(c => c.id === conference.id);
    if (index >= 0) this.data.stakeConferences[index] = conference;
    else this.data.stakeConferences.push(conference);
    this.persist();
    emitStorageMutation({ type: 'save_stake_conference', conference: { ...conference } });
  }


  getStakeConferenceContent(conferenceId: string): StakeConferenceContent | undefined {
    return (this.data.stakeConferenceContents || []).find(c => c.conferenceId === conferenceId);
  }

  saveStakeConferenceContent(content: StakeConferenceContent): void {
    this.data.stakeConferenceContents = this.data.stakeConferenceContents || [];
    const index = this.data.stakeConferenceContents.findIndex(c => c.id === content.id);
    if (index >= 0) this.data.stakeConferenceContents[index] = content;
    else this.data.stakeConferenceContents.push(content);
    this.persist();
  }

  getStakeConferenceSessions(conferenceId: string): StakeConferenceSession[] {
    return (this.data.stakeConferenceSessions || []).filter(s => s.conferenceId === conferenceId);
  }

  saveStakeConferenceSession(session: StakeConferenceSession): void {
    this.data.stakeConferenceSessions = this.data.stakeConferenceSessions || [];
    const index = this.data.stakeConferenceSessions.findIndex(s => s.id === session.id);
    if (index >= 0) this.data.stakeConferenceSessions[index] = session;
    else this.data.stakeConferenceSessions.push(session);
    this.persist();
    emitStorageMutation({ type: 'save_stake_conference_session', session: { ...session } });
  }

  getStakeConferenceSessionSpeakers(sessionId?: string): StakeConferenceSessionSpeaker[] {
    const list = this.data.stakeConferenceSessionSpeakers || [];
    return sessionId ? list.filter(s => s.sessionId === sessionId) : list;
  }

  saveStakeConferenceSessionSpeaker(speaker: StakeConferenceSessionSpeaker): void {
    this.data.stakeConferenceSessionSpeakers = this.data.stakeConferenceSessionSpeakers || [];
    const index = this.data.stakeConferenceSessionSpeakers.findIndex(s => s.id === speaker.id);
    if (index >= 0) this.data.stakeConferenceSessionSpeakers[index] = speaker;
    else this.data.stakeConferenceSessionSpeakers.push(speaker);
    this.persist();
  }

  getConferenceAssignments(conferenceId: string): ConferenceAssignment[] {
    return (this.data.conferenceAssignments || []).filter(a => a.conferenceId === conferenceId);
  }

  saveConferenceAssignment(assignment: ConferenceAssignment): void {
    this.data.conferenceAssignments = this.data.conferenceAssignments || [];
    const index = this.data.conferenceAssignments.findIndex(a => a.id === assignment.id);
    if (index >= 0) this.data.conferenceAssignments[index] = assignment;
    else this.data.conferenceAssignments.push(assignment);
    this.persist();
    emitStorageMutation({ type: 'save_conference_assignment', assignment: { ...assignment } });
  }

  getConferenceAttendances(conferenceId: string): ConferenceAttendance[] {
    return (this.data.conferenceAttendances || []).filter(a => a.conferenceId === conferenceId);
  }

  saveConferenceAttendance(attendance: ConferenceAttendance): void {
    this.data.conferenceAttendances = this.data.conferenceAttendances || [];
    const index = this.data.conferenceAttendances.findIndex(a => a.id === attendance.id);
    if (index >= 0) this.data.conferenceAttendances[index] = attendance;
    else this.data.conferenceAttendances.push(attendance);
    this.persist();
    emitStorageMutation({ type: 'save_conference_attendance', attendance: { ...attendance } });
  }

  getConferenceAttendanceEntries(conferenceId: string, sessionId?: string): ConferenceAttendanceEntry[] {
    const list = (this.data.conferenceAttendanceEntries || []).filter(
      (e) => e.conferenceId === conferenceId
    );
    return sessionId ? list.filter((e) => e.sessionId === sessionId) : list;
  }

  saveConferenceAttendanceEntries(entries: ConferenceAttendanceEntry[]): ConferenceAttendanceEntry[] {
    if (entries.length === 0) return [];
    this.data.conferenceAttendanceEntries = this.data.conferenceAttendanceEntries || [];
    const existingKeys = new Set(
      this.data.conferenceAttendanceEntries.map((e) => e.clientOperationId)
    );
    const inserted: ConferenceAttendanceEntry[] = [];
    for (const entry of entries) {
      if (!entry.clientOperationId || existingKeys.has(entry.clientOperationId)) {
        continue;
      }
      existingKeys.add(entry.clientOperationId);
      this.data.conferenceAttendanceEntries.push({ ...entry });
      inserted.push({ ...entry });
    }
    if (inserted.length > 0) {
      this.persist();
    }
    return inserted;
  }

  replaceConferenceSnapshot(input: {
    conference?: StakeConference;
    sessions?: StakeConferenceSession[];
    attendances?: ConferenceAttendance[];
    entries?: ConferenceAttendanceEntry[];
    transmissions?: StakeConferenceTransmissionUnit[];
    units?: Unit[];
    conferenceId: string;
  }): void {
    setMutationBusSuspended(true);
    try {
      if (input.units && input.units.length > 0) {
        const unitMap = new Map(this.data.units.map((u) => [u.id, u]));
        for (const unit of input.units) {
          unitMap.set(unit.id, unit);
        }
        this.data.units = Array.from(unitMap.values());
      }

      if (input.conference) {
        this.data.stakeConferences = this.data.stakeConferences || [];
        const idx = this.data.stakeConferences.findIndex((c) => c.id === input.conference!.id);
        if (idx >= 0) this.data.stakeConferences[idx] = input.conference;
        else this.data.stakeConferences.push(input.conference);
      }

      if (input.sessions) {
        const others = (this.data.stakeConferenceSessions || []).filter(
          (s) => s.conferenceId !== input.conferenceId
        );
        this.data.stakeConferenceSessions = [...others, ...input.sessions];
      }

      if (input.attendances) {
        const others = (this.data.conferenceAttendances || []).filter(
          (a) => a.conferenceId !== input.conferenceId
        );
        this.data.conferenceAttendances = [...others, ...input.attendances];
      }

      if (input.entries) {
        const others = (this.data.conferenceAttendanceEntries || []).filter(
          (e) => e.conferenceId !== input.conferenceId
        );
        this.data.conferenceAttendanceEntries = [...others, ...input.entries];
      }

      if (input.transmissions) {
        const others = (this.data.stakeConferenceTransmissions || []).filter(
          (t) => t.conferenceId !== input.conferenceId
        );
        this.data.stakeConferenceTransmissions = [...others, ...input.transmissions];
      }

      this.persist();
    } finally {
      setMutationBusSuspended(false);
    }
  }

  getStakeConferenceTransmissions(conferenceId: string): StakeConferenceTransmissionUnit[] {
    return (this.data.stakeConferenceTransmissions || []).filter(t => t.conferenceId === conferenceId);
  }

  saveStakeConferenceTransmission(item: StakeConferenceTransmissionUnit): void {
    this.data.stakeConferenceTransmissions = this.data.stakeConferenceTransmissions || [];
    const index = this.data.stakeConferenceTransmissions.findIndex(t => t.id === item.id);
    if (index >= 0) this.data.stakeConferenceTransmissions[index] = item;
    else this.data.stakeConferenceTransmissions.push(item);
    this.persist();
    const list = this.getStakeConferenceTransmissions(item.conferenceId).map((t) => ({ ...t }));
    emitStorageMutation({
      type: 'save_stake_conference_transmission',
      conferenceId: item.conferenceId,
      transmissions: list,
    });
  }

  deleteStakeConference(id: string): void {
    this.data.stakeConferences = (this.data.stakeConferences || []).filter(c => c.id !== id);
    this.data.conferenceConfirmationForms = (this.data.conferenceConfirmationForms || []).filter(f => f.conferenceId !== id);
    this.data.conferenceConfirmationResponses = (this.data.conferenceConfirmationResponses || []).filter(r => r.conferenceId !== id);
    this.persist();
    emitStorageMutation({ type: 'delete_stake_conference', id });
  }

  // Formulários de Confirmação de Presença em Conferência
  getConferenceConfirmationForms(conferenceId?: string): ConferenceConfirmationForm[] {
    const list = this.data.conferenceConfirmationForms || [];
    return conferenceId ? list.filter(f => f.conferenceId === conferenceId) : list;
  }

  getConferenceConfirmationFormByToken(token: string): ConferenceConfirmationForm | undefined {
    if (!token) return undefined;
    return (this.data.conferenceConfirmationForms || []).find(f => f.token === token);
  }

  saveConferenceConfirmationForm(form: ConferenceConfirmationForm): void {
    this.data.conferenceConfirmationForms = this.data.conferenceConfirmationForms || [];
    const { unitDirectorySnapshot: _omitDirectory, ...storable } = form;
    void _omitDirectory;
    const idx = this.data.conferenceConfirmationForms.findIndex(f => f.id === storable.id);
    if (idx >= 0) {
      this.data.conferenceConfirmationForms[idx] = { ...storable };
    } else {
      this.data.conferenceConfirmationForms.push({ ...storable });
    }
    this.persist();
  }

  deleteConferenceConfirmationForm(formId: string): void {
    this.data.conferenceConfirmationForms = (this.data.conferenceConfirmationForms || []).filter(f => f.id !== formId);
    this.data.conferenceConfirmationResponses = (this.data.conferenceConfirmationResponses || []).filter(r => r.formId !== formId);
    this.persist();
  }

  getConferenceConfirmationResponses(conferenceId?: string, formId?: string): ConferenceConfirmationResponse[] {
    let list = this.data.conferenceConfirmationResponses || [];
    if (conferenceId) list = list.filter(r => r.conferenceId === conferenceId);
    if (formId) list = list.filter(r => r.formId === formId);
    return list;
  }

  saveConferenceConfirmationResponse(response: ConferenceConfirmationResponse): void {
    this.data.conferenceConfirmationResponses = this.data.conferenceConfirmationResponses || [];
    const idx = this.data.conferenceConfirmationResponses.findIndex(r => r.id === response.id);
    if (idx >= 0) {
      this.data.conferenceConfirmationResponses[idx] = { ...response };
    } else {
      this.data.conferenceConfirmationResponses.push({ ...response });
    }
    this.persist();
  }

  deleteConferenceConfirmationResponse(responseId: string): void {
    this.data.conferenceConfirmationResponses = (this.data.conferenceConfirmationResponses || []).filter(r => r.id !== responseId);
    this.persist();
  }

  getStakeConferenceSession(sessionId: string): StakeConferenceSession | undefined {
    return (this.data.stakeConferenceSessions || []).find(s => s.id === sessionId);
  }

  deleteStakeConferenceSession(sessionId: string): void {
    this.data.stakeConferenceSessions = (this.data.stakeConferenceSessions || []).filter(s => s.id !== sessionId);
    this.data.stakeConferenceSessionSpeakers = (this.data.stakeConferenceSessionSpeakers || []).filter(s => s.sessionId !== sessionId);
    this.persist();
    emitStorageMutation({ type: 'delete_stake_conference_session', sessionId });
  }

  deleteConferenceAssignment(assignmentId: string): void {
    this.data.conferenceAssignments = (this.data.conferenceAssignments || []).filter(a => a.id !== assignmentId);
    this.persist();
    emitStorageMutation({ type: 'delete_conference_assignment', assignmentId });
  }

  deleteStakeConferenceTransmission(id: string): void {
    this.data.stakeConferenceTransmissions = (this.data.stakeConferenceTransmissions || []).filter(t => t.id !== id);
    this.persist();
  }

  // Users (Demo Auth)
  getUser(username: string): User | undefined {
    const list = this.data.users || [];
    const normalizedInput = username.trim().toLowerCase();
    let user = list.find(u => 
      u.username.toLowerCase() === normalizedInput || 
      (u.role === 'unidade' && u.unitId?.toLowerCase() === normalizedInput)
    );
    if (!user) {
      const userAccount = this.getUserAccountByUsername(normalizedInput);
      if (userAccount) {
        user = {
          id: userAccount.id,
          username: userAccount.username,
          role: userAccount.accessArea,
          unitId: userAccount.unitId,
          stakeId: userAccount.stakeId,
        };
        this.saveUser(user);
        return user;
      }

      if (normalizedInput === 'barreiro' || normalizedInput.includes('barreiro')) {
        user = { id: 'usr1', username: 'barreiro', role: 'unidade', unitId: 'u1' };
        this.saveUser(user);
      } else if (normalizedInput === 'estaca' || normalizedInput.includes('contagem')) {
        user = { id: 'usr_estaca', username: 'estaca', role: 'estaca', stakeId: CONTAGEM_STAKE_ID };
        this.saveUser(user);
      } else {
        const units = this.getUnits();
        const unit = units.find(u => 
          u.id.toLowerCase() === normalizedInput || 
          u.name.toLowerCase() === normalizedInput ||
          u.name.toLowerCase().replace('ala ', '').replace('ramo ', '') === normalizedInput ||
          normalizedInput.includes(u.name.toLowerCase().replace('ala ', '').replace('ramo ', ''))
        );
        if (unit) {
          user = { id: `usr_${unit.id}`, username: unit.id, role: 'unidade', unitId: unit.id };
          this.saveUser(user);
        } else if (normalizedInput.length > 0) {
          user = { id: `usr_${generateId().slice(0, 6)}`, username: username.trim(), role: 'unidade', unitId: 'u1' };
          this.saveUser(user);
        }
      }
    }
    return user;
  }

  getUsers(): User[] {
    return this.data.users || [];
  }

  saveUser(user: User): void {
    const d = this.data;
    d.users = d.users || [];
    const index = d.users.findIndex(u => u.username === user.username);
    if (index >= 0) d.users[index] = { ...user };
    else d.users.push({ ...user });
    this.data = d;
  }

  getRawData(): DbData {
    return this.data;
  }

  restoreRawData(newData: DbData): void {
    const validation = validateDbDataSnapshot(newData);
    if (!validation.valid) {
      throw new Error(`Dados de restauração inválidos: ${validation.errors.join('; ')}`);
    }
    const clone = JSON.parse(JSON.stringify(newData)) as DbData;
    const { data: migratedData } = migrateDbData(clone);
    this.data = migratedData;
  }

  readRawSnapshot(): string | null {
    try {
      return readStorageItem(DB_KEY);
    } catch {
      return null;
    }
  }

  syncIfExternalChanged(lastRaw: string | null): { changed: boolean; nextRaw: string | null } {
    try {
      const currentRaw = readStorageItem(DB_KEY);
      if (currentRaw !== lastRaw) {
        this.invalidateCache();
        return { changed: true, nextRaw: currentRaw };
      }
      return { changed: false, nextRaw: lastRaw };
    } catch {
      return { changed: false, nextRaw: lastRaw };
    }
  }
  
  // Utils
  resetDemoData(): void {
    if (typeof window !== 'undefined') {
      removeStorageItem(DB_KEY);
    }
    this.memoryData = null;
    this.isBrowserCached = false;
    this.invalidateIndexes();
    this.data = seedDemoData();
  }

  // Perfis de atuação do Sumo Conselho
  getStakeSumoProfiles(stakeId?: string): StakeSumoProfile[] {
    const list = this.data.stakeSumoProfiles || [];
    return stakeId ? list.filter(p => p.stakeId === stakeId) : list;
  }

  getStakeSumoProfile(id: string): StakeSumoProfile | undefined {
    return (this.data.stakeSumoProfiles || []).find(p => p.id === id);
  }

  saveStakeSumoProfile(profile: StakeSumoProfile): void {
    const d = this.data;
    if (!d.stakeSumoProfiles) d.stakeSumoProfiles = [];
    const index = d.stakeSumoProfiles.findIndex(p => p.id === profile.id);
    if (index >= 0) d.stakeSumoProfiles[index] = profile;
    else d.stakeSumoProfiles.push(profile);
    this.persist();
    emitStorageMutation({ type: 'save_stake_sumo_profile', profile: { ...profile } });
  }

  // Permissões e Liberações de Frequência Retroativa
  getRetroactivePermissions(unitId?: string): RetroactivePermission[] {
    const list = this.data.retroactivePermissions || [];
    return unitId ? list.filter(p => p.unitId === unitId) : list;
  }

  getRetroactivePermissionByToken(token: string): RetroactivePermission | undefined {
    return (this.data.retroactivePermissions || []).find(p => p.token === token);
  }

  saveRetroactivePermission(permission: RetroactivePermission): void {
    const d = this.data;
    if (!d.retroactivePermissions) d.retroactivePermissions = [];
    const index = d.retroactivePermissions.findIndex(p => p.id === permission.id || p.token === permission.token);
    if (index >= 0) d.retroactivePermissions[index] = permission;
    else d.retroactivePermissions.push(permission);
    this.persist();
  }

  markRetroactivePermissionUsed(token: string): RetroactivePermission | undefined {
    const perm = this.getRetroactivePermissionByToken(token);
    if (perm) {
      perm.status = 'used';
      perm.usedAt = new Date().toISOString();
      this.saveRetroactivePermission(perm);
      return perm;
    }
    return undefined;
  }

  markRetroactivePermissionUsedById(id: string): RetroactivePermission | undefined {
    const perm = (this.data.retroactivePermissions || []).find((p) => p.id === id);
    if (perm) {
      perm.status = 'used';
      perm.usedAt = new Date().toISOString();
      this.saveRetroactivePermission(perm);
      return perm;
    }
    return undefined;
  }

  // Gerenciamento de Contas e Convites
  getUserAccounts(): UserAccount[] {
    return this.data.userAccounts || [];
  }

  getUserAccount(id: string): UserAccount | undefined {
    return (this.data.userAccounts || []).find(a => a.id === id);
  }

  getUserAccountByUsername(username: string): UserAccount | undefined {
    const clean = username.trim().toLowerCase();
    return (this.data.userAccounts || []).find(a => a.username.trim().toLowerCase() === clean);
  }

  getUserAccountByMemberId(memberId: string): UserAccount | undefined {
    return (this.data.userAccounts || []).find(a => a.memberId === memberId && a.status === 'active');
  }

  saveUserAccount(account: UserAccount): void {
    const d = this.data;
    if (!d.userAccounts) d.userAccounts = [];
    const normalizedAccount: UserAccount = {
      ...account,
      memberName: formatBrazilianPersonName(account.memberName),
      callingTitle: formatCallingTitle(account.callingTitle),
      highCouncilDetails: account.highCouncilDetails
        ? {
            ...account.highCouncilDetails,
            responsibleCounselorName:
              account.highCouncilDetails.responsibleCounselorName &&
              account.highCouncilDetails.responsibleCounselorName !== 'Não registrado'
                ? formatBrazilianPersonName(account.highCouncilDetails.responsibleCounselorName)
                : account.highCouncilDetails.responsibleCounselorName,
          }
        : undefined,
    };
    const index = d.userAccounts.findIndex(a => a.id === normalizedAccount.id);
    if (index >= 0) d.userAccounts[index] = normalizedAccount;
    else d.userAccounts.push(normalizedAccount);
    this.persist();
  }

  getUserInvites(): UserInvite[] {
    return this.data.userInvites || [];
  }

  getUserInvite(token: string): UserInvite | undefined {
    return (this.data.userInvites || []).find(i => i.token === token);
  }

  getUserInviteById(id: string): UserInvite | undefined {
    return (this.data.userInvites || []).find(i => i.id === id);
  }

  saveUserInvite(invite: UserInvite): void {
    const d = this.data;
    if (!d.userInvites) d.userInvites = [];
    const normalizedInvite: UserInvite = {
      ...invite,
      memberName: formatBrazilianPersonName(invite.memberName),
    };
    const index = d.userInvites.findIndex(i => i.id === normalizedInvite.id || i.token === normalizedInvite.token);
    if (index >= 0) d.userInvites[index] = normalizedInvite;
    else d.userInvites.push(normalizedInvite);
    this.persist();
  }

  deleteUserInvite(idOrToken: string): void {
    if (!this.data.userInvites) return;
    this.data.userInvites = this.data.userInvites.filter(
      i => i.id !== idOrToken && i.token !== idOrToken
    );
    this.persist();
  }

  deleteUserAccount(id: string): void {
    if (!this.data.userAccounts) return;
    this.data.userAccounts = this.data.userAccounts.filter(a => a.id !== id);
    this.persist();
  }

  // Tokens de Redefinição de Senha
  getPasswordResetTokens(): PasswordResetToken[] {
    return this.data.passwordResetTokens || [];
  }

  getPasswordResetToken(token: string): PasswordResetToken | undefined {
    return (this.data.passwordResetTokens || []).find(t => t.token === token);
  }

  savePasswordResetToken(resetToken: PasswordResetToken): void {
    const d = this.data;
    if (!d.passwordResetTokens) d.passwordResetTokens = [];
    const index = d.passwordResetTokens.findIndex(t => t.id === resetToken.id || t.token === resetToken.token);
    if (index >= 0) d.passwordResetTokens[index] = resetToken;
    else d.passwordResetTokens.push(resetToken);
    this.persist();
  }

  // --- Conferências das Unidades (Alas e Ramos) ---
  getUnitConferences(stakeId?: string): UnitConference[] {
    const list = this.data.unitConferences || [];
    if (!stakeId) return list;
    return list.filter(c => c.stakeId === stakeId);
  }

  getUnitConference(id: string): UnitConference | undefined {
    return (this.data.unitConferences || []).find(c => c.id === id);
  }

  saveUnitConference(conference: UnitConference): void {
    const d = this.data;
    if (!d.unitConferences) d.unitConferences = [];
    const now = new Date().toISOString();
    const saved: UnitConference = {
      ...conference,
      createdAt: conference.createdAt || now,
      updatedAt: now,
    };
    const index = d.unitConferences.findIndex(c => c.id === conference.id);
    if (index >= 0) {
      d.unitConferences[index] = saved;
    } else {
      d.unitConferences.push(saved);
    }
    this.persist();
    emitStorageMutation({ type: 'save_unit_conference', conference: { ...saved } });
  }

  deleteUnitConference(id: string): void {
    if (!this.data.unitConferences) return;
    this.data.unitConferences = this.data.unitConferences.filter(c => c.id !== id);
    this.persist();
    emitStorageMutation({ type: 'delete_unit_conference', id });
  }

  // --- Configurações de Indicadores e Sistema da Estaca ---
  getStakeIndicatorSettings(stakeId: string): StakeIndicatorSettings | undefined {
    return (this.data.stakeIndicatorSettings || []).find(s => s.stakeId === stakeId);
  }

  saveStakeIndicatorSettings(settings: StakeIndicatorSettings): void {
    const d = this.data;
    if (!d.stakeIndicatorSettings) d.stakeIndicatorSettings = [];
    const index = d.stakeIndicatorSettings.findIndex(s => s.stakeId === settings.stakeId);
    const updated: StakeIndicatorSettings = {
      ...settings,
      updatedAt: new Date().toISOString(),
    };
    if (index >= 0) {
      d.stakeIndicatorSettings[index] = updated;
    } else {
      d.stakeIndicatorSettings.push(updated);
    }
    this.persist();
    emitStorageMutation({ type: 'save_stake_indicator_settings', settings: { ...updated } });
  }

}

export const db = new LocalStorageDB();
