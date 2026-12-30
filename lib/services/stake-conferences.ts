import { db } from '../storage';
import {
  emitStorageMutation,
  setMutationBusSuspended,
} from '../storage/mutation-bus';
import { isSupabaseBackendEnabled } from '../supabase/config';
import { Policies } from '../auth/permissions';
import {
  StakeConference,
  StakeConferenceSession,
  StakeConferenceStatus,
  StakeConferenceContent,
  StakeConferenceSessionSpeaker,
  StakeConferenceSessionHymn,
  StakeConferenceTransmissionUnit,
  ConferenceAssignment,
  ConferenceAttendance,
  ConferenceAttendanceEntry,
  ConferenceSessionContributorSummary,
  RecordConferenceAttendanceBatchInput,
  RecordConferenceAttendanceBatchResult,
  AttendanceSession,
  User,
} from '../types';
import { getCouncilPotentialAttendees } from './stake-council';
import {
  canAccessStakeModuleCard,
  canEditStakeModuleCard,
} from './account-permissions';
import { CONTAGEM_STAKE_ID } from './stakes';
import { isStakeConferenceSession } from '../analytics/core';
import { formatLocalDate } from '../utils/local-date';

export type CreateConferenceAssignmentInput = Omit<ConferenceAssignment, 'id' | 'createdAt' | 'updatedAt'>;
export type CreateConferenceAttendanceInput = Omit<ConferenceAttendance, 'id' | 'createdAt' | 'updatedAt'>;

function generateId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const CONFERENCE_VISITORS_UNIT_ID = '__conference_visitors__';

export const CONFERENCE_SECTOR_PRESETS = [
  'Corredor Esquerdo',
  'Corredor Direito',
  'Galeria',
  'Salão Cultural',
  'Transmissão',
] as const;

export interface StickerColorOption {
  name: string;
  hex: string;
  onHex: string;
  bgClass: string;
}

export const DEFAULT_UNIT_STICKER_COLORS: StickerColorOption[] = [
  { name: 'Azul', hex: '#2563eb', onHex: '#ffffff', bgClass: 'bg-blue-50 text-blue-900 border-blue-200' },
  { name: 'Vermelho', hex: '#dc2626', onHex: '#ffffff', bgClass: 'bg-red-50 text-red-900 border-red-200' },
  { name: 'Verde', hex: '#16a34a', onHex: '#ffffff', bgClass: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { name: 'Amarelo', hex: '#eab308', onHex: '#0f172a', bgClass: 'bg-amber-50 text-amber-950 border-amber-200' },
  { name: 'Roxo', hex: '#9333ea', onHex: '#ffffff', bgClass: 'bg-purple-50 text-purple-900 border-purple-200' },
  { name: 'Laranja', hex: '#ea580c', onHex: '#ffffff', bgClass: 'bg-orange-50 text-orange-900 border-orange-200' },
  { name: 'Rosa', hex: '#db2777', onHex: '#ffffff', bgClass: 'bg-pink-50 text-pink-900 border-pink-200' },
  { name: 'Ciano', hex: '#0891b2', onHex: '#ffffff', bgClass: 'bg-cyan-50 text-cyan-900 border-cyan-200' },
  { name: 'Preto', hex: '#0f172a', onHex: '#ffffff', bgClass: 'bg-neutral-100 text-neutral-950 border-neutral-400 font-bold' },
  { name: 'Branco', hex: '#f8fafc', onHex: '#0f172a', bgClass: 'bg-white text-neutral-900 border-neutral-300 shadow-2xs' },
  { name: 'Marrom', hex: '#78350f', onHex: '#ffffff', bgClass: 'bg-amber-50 text-amber-950 border-amber-900/30' },
  { name: 'Cinza', hex: '#64748b', onHex: '#ffffff', bgClass: 'bg-slate-100 text-slate-800 border-slate-300' },
  { name: 'Azul claro', hex: '#38bdf8', onHex: '#0f172a', bgClass: 'bg-sky-50 text-sky-900 border-sky-300' },
  { name: 'Lilás', hex: '#c084fc', onHex: '#0f172a', bgClass: 'bg-purple-50 text-purple-900 border-purple-300' },
  { name: 'Dourado', hex: '#d97706', onHex: '#ffffff', bgClass: 'bg-amber-100 text-amber-900 border-amber-300' },
  { name: 'Prata', hex: '#94a3b8', onHex: '#0f172a', bgClass: 'bg-zinc-100 text-zinc-800 border-zinc-300' },
];

/**
 * Identifica cores de adesivos atribuídas a mais de uma unidade na mesma conferência.
 */
export function findDuplicateUnitColors(
  unitColors: Record<string, string>,
  units: Array<{ id: string; name: string }>
): Array<{ color: string; unitNames: string[] }> {
  const byColor = new Map<string, string[]>();
  for (const u of units) {
    const color = (unitColors[u.id] || '').trim();
    if (!color) continue;
    const key = color.toLowerCase();
    const list = byColor.get(key) || [];
    list.push(u.name);
    byColor.set(key, list);
  }

  const duplicates: Array<{ color: string; unitNames: string[] }> = [];
  for (const unitNames of byColor.values()) {
    if (unitNames.length > 1) {
      const firstUnit = units.find((u) => u.name === unitNames[0]);
      const displayColor = firstUnit ? unitColors[firstUnit.id] : '';
      duplicates.push({ color: displayColor, unitNames });
    }
  }
  return duplicates;
}

export const STANDARD_CONFERENCE_RESPONSIBILITIES = [
  'Registro de frequência',
  'Organização das cadeiras',
  'Recepção e orientação dos participantes',
  'Limpeza e organização dos espaços',
  'Estacionamento e segurança',
  'Disponibilização de água e copos',
  'Acompanhamento das unidades que assistirão por transmissão',
];

/**
 * Retorna as conferências canônicas do ano (Maio e Novembro).
 * Se alguma ainda não foi cadastrada no banco, retorna um objeto com isPlanned: false.
 */
export function getYearlyConferences(stakeId: string, year: number) {
  const allConferences = db.getStakeConferences(stakeId);
  
  // Maio (mês 5 / primeiro semestre)
  const mayConf = allConferences.find(
    (c) => c.year === year && (c.month === 5 || c.semester === 'first')
  );

  // Novembro (mês 11 / segundo semestre)
  const novConf = allConferences.find(
    (c) => c.year === year && (c.month === 11 || c.semester === 'second')
  );

  return {
    may: mayConf
      ? { ...mayConf, isPlanned: true }
      : {
          id: `virtual_may_${year}`,
          stakeId,
          title: `Conferência da Estaca — Maio de ${year}`,
          year,
          month: 5,
          semester: 'first' as const,
          status: 'draft' as StakeConferenceStatus,
          isPlanned: false,
          createdAt: '',
          updatedAt: '',
        },
    november: novConf
      ? { ...novConf, isPlanned: true }
      : {
          id: `virtual_nov_${year}`,
          stakeId,
          title: `Conferência da Estaca — Novembro de ${year}`,
          year,
          month: 11,
          semester: 'second' as const,
          status: 'draft' as StakeConferenceStatus,
          isPlanned: false,
          createdAt: '',
          updatedAt: '',
        },
  };
}

export function getStakeConferenceOverview(stakeId: string) {
  const conferences = db.getStakeConferences(stakeId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const upcoming = conferences.filter((c) => c.status === 'scheduled' || c.status === 'draft');
  return {
    nextConference: upcoming.sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0],
    upcomingConferences: upcoming,
    history: conferences.filter((c) => c.status === 'completed'),
    canceled: conferences.filter((c) => c.status === 'canceled'),
    metrics: { total: conferences.length },
  };
}

export function getStakeConferenceDetail(conferenceId: string) {
  const conference = db.getStakeConferenceById(conferenceId);
  const rawSessions = db.getStakeConferenceSessions(conferenceId);
  
  // Normalização automática caso haja sessão legada com o título antigo
  const sessions = rawSessions.map((s) => {
    if (s.type === 'opening_event' && s.title === 'Musical dos Jovens e Atividade de Abertura') {
      const updated = { ...s, title: 'Atividade de Abertura' };
      try {
        db.saveStakeConferenceSession(updated);
      } catch {
        // Fallback silencioso
      }
      return updated;
    }
    return s;
  }).sort((a, b) => {
    return `${a.date} ${a.startTime || ''}`.localeCompare(`${b.date} ${b.startTime || ''}`);
  });
  const assignments = db.getConferenceAssignments(conferenceId);
  const attendances = db.getConferenceAttendances(conferenceId);
  const entries = db.getConferenceAttendanceEntries(conferenceId);
  const transmissions = db.getStakeConferenceTransmissions(conferenceId);

  return {
    conference,
    sessions,
    assignments,
    attendances,
    entries,
    transmissions,
  };
}

export function createStakeConference(stakeId: string, input: Partial<StakeConference>) {
  const now = new Date().toISOString();
  const year = input.year || new Date().getFullYear();
  const month = input.month || 11;
  const monthName = month === 5 ? 'Maio' : 'Novembro';

  // Cores padrão para as unidades ativas da estaca
  const activeUnits = db.getUnitsByStake(stakeId).filter((u) => u.active !== false);
  const unitColors: Record<string, string> = { ...input.unitColors };
  activeUnits.forEach((u, idx) => {
    if (!unitColors[u.id]) {
      const colorOption = DEFAULT_UNIT_STICKER_COLORS[idx % DEFAULT_UNIT_STICKER_COLORS.length];
      unitColors[u.id] = colorOption.name;
    }
  });

  const conference: StakeConference = {
    id: input.id && !input.id.startsWith('virtual_') ? input.id : generateId('conference'),
    stakeId,
    title: input.title || `Conferência da Estaca — ${monthName} de ${year}`,
    year,
    month,
    semester: month === 5 ? 'first' : 'second',
    status: input.status || 'scheduled',
    theme: input.theme || '',
    scripture: input.scripture || '',
    presidingAuthority: input.presidingAuthority || '',
    presidingAuthorityRole: input.presidingAuthorityRole || '',
    unitColors,
    isPlanned: true,
    createdAt: now,
    updatedAt: now,
  };

  db.saveStakeConference(conference);
  return conference;
}

export function updateStakeConference(conference: StakeConference) {
  const updated = {
    ...conference,
    isPlanned: true,
    updatedAt: new Date().toISOString(),
  };
  db.saveStakeConference(updated);
  return updated;
}

export function deleteStakeConference(conferenceId: string) {
  db.deleteStakeConference(conferenceId);
}

// ==========================================
// SESSÕES DA CONFERÊNCIA
// ==========================================

export function createStakeConferenceSession(conferenceId: string, input: Partial<StakeConferenceSession>) {
  const now = new Date().toISOString();
  const session: StakeConferenceSession = {
    id: generateId('conf_session'),
    conferenceId,
    type: input.type || 'general_session',
    title: input.title || 'Sessão da Conferência',
    date: input.date || formatLocalDate(new Date()),
    startTime: input.startTime || '10:00',
    location: input.location || 'Sede da Estaca',
    onlineUrl: input.onlineUrl || '',
    presidingAuthority: input.presidingAuthority || '',
    presidingAuthorityRole: input.presidingAuthorityRole || '',
    conductingLeader: input.conductingLeader || '',
    conductingLeaderRole: input.conductingLeaderRole || '',
    theme: input.theme || '',
    scripture: input.scripture || '',
    description: input.description || '',
    activityTheme: input.activityTheme || '',
    responsibleOrganizations: input.responsibleOrganizations || [],
    minuteNotes: input.minuteNotes || '',
    hymns: input.hymns || [],
    createdAt: now,
    updatedAt: now,
  };
  db.saveStakeConferenceSession(session);
  return session;
}

export function updateStakeConferenceSession(session: StakeConferenceSession) {
  const updated: StakeConferenceSession = {
    ...session,
    updatedAt: new Date().toISOString(),
  };
  db.saveStakeConferenceSession(updated);
  return updated;
}

export function deleteStakeConferenceSession(sessionId: string) {
  db.deleteStakeConferenceSession(sessionId);
}

// ==========================================
// ORADORES DAS SESSÕES
// ==========================================

export function getStakeConferenceSessionSpeakers(sessionId: string) {
  return db
    .getStakeConferenceSessionSpeakers(sessionId)
    .filter((s) => !s.removed)
    .sort((a, b) => a.order - b.order);
}

export function addStakeConferenceSessionSpeaker(sessionId: string, input: Partial<StakeConferenceSessionSpeaker>) {
  const now = new Date().toISOString();
  const currentSpeakers = getStakeConferenceSessionSpeakers(sessionId);
  const speaker: StakeConferenceSessionSpeaker = {
    id: generateId('conf_speaker'),
    sessionId,
    name: input.name || 'Orador',
    role: input.role || '',
    memberId: input.memberId || '',
    topic: input.topic || '',
    order: input.order ?? currentSpeakers.length + 1,
    createdAt: now,
    updatedAt: now,
  };
  db.saveStakeConferenceSessionSpeaker(speaker);
  return speaker;
}

export function updateStakeConferenceSessionSpeaker(speaker: StakeConferenceSessionSpeaker) {
  const updated = { ...speaker, updatedAt: new Date().toISOString() };
  db.saveStakeConferenceSessionSpeaker(updated);
  return updated;
}

export function removeStakeConferenceSessionSpeaker(speakerId: string) {
  const speaker = db.getStakeConferenceSessionSpeakers().find((item) => item.id === speakerId);
  if (!speaker) return null;
  const updated: StakeConferenceSessionSpeaker = { ...speaker, updatedAt: new Date().toISOString(), removed: true };
  db.saveStakeConferenceSessionSpeaker(updated);
  return updated;
}

// ==========================================
// RESPONSABILIDADES DO SUMO CONSELHO
// ==========================================

export function getConferenceAssignments(conferenceId: string) {
  return db.getConferenceAssignments(conferenceId);
}

export function saveConferenceAssignment(assignment: Partial<ConferenceAssignment> & { conferenceId: string; type: string }): ConferenceAssignment {
  const now = new Date().toISOString();
  const item: ConferenceAssignment = {
    id: assignment.id || generateId('conf_assign'),
    conferenceId: assignment.conferenceId,
    type: assignment.type,
    leaderId: assignment.leaderId,
    leaderIds: assignment.leaderIds || (assignment.leaderId ? [assignment.leaderId] : []),
    leaderName: assignment.leaderName,
    leaderNames: assignment.leaderNames || (assignment.leaderName ? [assignment.leaderName] : []),
    unitId: assignment.unitId,
    notes: assignment.notes || '',
    createdAt: assignment.createdAt || now,
    updatedAt: now,
  };
  db.saveConferenceAssignment(item);
  return item;
}

export function deleteConferenceAssignment(assignmentId: string) {
  db.deleteConferenceAssignment(assignmentId);
}

// ==========================================
// UNIDADES POR TRANSMISSÃO
// ==========================================

export function getStakeConferenceTransmissions(conferenceId: string) {
  return db.getStakeConferenceTransmissions(conferenceId);
}

export function saveStakeConferenceTransmission(item: Partial<StakeConferenceTransmissionUnit> & { conferenceId: string; unitId: string }): StakeConferenceTransmissionUnit {
  const now = new Date().toISOString();
  const existing = db.getStakeConferenceTransmissions(item.conferenceId).find((t) => t.unitId === item.unitId);
  const nextLeaderId =
    'responsibleLeaderId' in item
      ? item.responsibleLeaderId || undefined
      : existing?.responsibleLeaderId;
  const nextLeaderName =
    'responsibleLeaderName' in item
      ? item.responsibleLeaderName || undefined
      : existing?.responsibleLeaderName;

  const transmission: StakeConferenceTransmissionUnit = {
    id: existing?.id || item.id || generateId('conf_trans'),
    conferenceId: item.conferenceId,
    sessionId: item.sessionId ?? existing?.sessionId ?? '',
    unitId: item.unitId,
    isTransmission: item.isTransmission ?? existing?.isTransmission ?? true,
    responsibleLeaderId: nextLeaderId,
    responsibleLeaderName: nextLeaderName,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  db.saveStakeConferenceTransmission(transmission);
  return transmission;
}

export function deleteStakeConferenceTransmission(id: string) {
  db.deleteStakeConferenceTransmission(id);
}

// ==========================================
// FREQUÊNCIA DA CONFERÊNCIA E INTEGRAÇÃO DOMINICAL
// ==========================================

export function getStakeConferenceAttendanceOverview(conferenceId: string) {
  const conference = db.getStakeConferenceById(conferenceId);
  const sessions = db.getStakeConferenceSessions(conferenceId);
  const attendances = db.getConferenceAttendances(conferenceId);
  const transmissions = db.getStakeConferenceTransmissions(conferenceId);

  const bySession = sessions.map((session) => {
    const sessionAttendances = attendances.filter((item) => item.sessionId === session.id);
    const total = sessionAttendances.reduce((sum, item) => sum + (item.quantity || 0), 0);
    return {
      session,
      attendances: sessionAttendances,
      total,
      unitsCount: sessionAttendances.filter(
        (a) => a.unitId !== CONFERENCE_VISITORS_UNIT_ID && (a.quantity || 0) > 0
      ).length,
    };
  });

  const total = attendances.reduce((sum, item) => sum + (item.quantity || 0), 0);

  return {
    conference,
    sessions: bySession,
    attendances,
    transmissions,
    total,
    unitsCount: new Set(
      attendances
        .filter((item) => item.unitId !== CONFERENCE_VISITORS_UNIT_ID && (item.quantity || 0) > 0)
        .map((item) => item.unitId)
    ).size,
  };
}

export function saveStakeConferenceAttendance(input: {
  conferenceId: string;
  sessionId: string;
  unitId: string;
  quantity: number;
}) {
  const existing = db
    .getConferenceAttendances(input.conferenceId)
    .find((item) => item.unitId === input.unitId && item.sessionId === input.sessionId);

  const now = new Date().toISOString();

  const attendance: ConferenceAttendance = existing
    ? { ...existing, quantity: Math.max(0, input.quantity), updatedAt: now }
    : {
        id: generateId('conf_att'),
        conferenceId: input.conferenceId,
        sessionId: input.sessionId,
        unitId: input.unitId,
        quantity: Math.max(0, input.quantity),
        createdAt: now,
        updatedAt: now,
      };

  db.saveConferenceAttendance(attendance);
  return attendance;
}

/**
 * Consolida quem/quais setores já enviaram contagens na sessão,
 * ajudando os líderes a evitar contar o mesmo corredor duas vezes.
 */
export function summarizeConferenceSessionContributions(
  entries: ConferenceAttendanceEntry[]
): ConferenceSessionContributorSummary[] {
  const byKey = new Map<string, ConferenceSessionContributorSummary>();

  for (const entry of entries) {
    const name = (entry.recordedByName || 'Líder da Estaca').trim() || 'Líder da Estaca';
    const sector = (entry.sectorLabel || '').trim() || undefined;
    const key = `${name.toLowerCase()}::${(sector || '').toLowerCase()}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.totalAdded += entry.delta;
      existing.entryCount += 1;
      if (entry.createdAt > existing.lastCreatedAt) {
        existing.lastCreatedAt = entry.createdAt;
      }
    } else {
      byKey.set(key, {
        key,
        recordedByName: name,
        sectorLabel: sector,
        totalAdded: entry.delta,
        entryCount: 1,
        lastCreatedAt: entry.createdAt,
      });
    }
  }

  return Array.from(byKey.values()).sort((a, b) =>
    b.lastCreatedAt.localeCompare(a.lastCreatedAt)
  );
}

/**
 * REGISTRO AUDITÁVEL E IDEMPOTENTE EM LOTE:
 * - Cria entradas individuais imutáveis (`ConferenceAttendanceEntry`) com `clientOperationId` único.
 * - Soma deltas de forma aditiva sem jamais sobrescrever ou apagar contagens de outros líderes.
 * - Em modo Supabase: emite um único evento `record_conference_attendance_batch` para a RPC
 *   atômica server-side (e atualiza localmente o cache dominical sem gerar corrida OCC).
 * - Em modo local: executa `syncSundayConferenceAttendance` diretamente.
 */
export function recordStakeConferenceAttendanceBatch(
  input: RecordConferenceAttendanceBatchInput
): RecordConferenceAttendanceBatchResult {
  const now = new Date().toISOString();
  const batchOperationId = input.batchOperationId?.trim() || generateUuidV4();
  const recordedByName = (input.recordedByName || '').trim() || 'Líder da Estaca';
  const sectorLabel = (input.sectorLabel || '').trim().slice(0, 80) || undefined;
  const conference = db.getStakeConferenceById(input.conferenceId);

  const normalizedItems = Array.isArray(input.deltas)
    ? input.deltas
    : Object.entries(input.deltas).map(([unitId, delta]) => ({
        unitId,
        delta,
        clientOperationId: undefined,
      }));

  const existingEntries = db.getConferenceAttendanceEntries(input.conferenceId, input.sessionId);
  const existingOpIds = new Set(existingEntries.map((e) => e.clientOperationId));
  const currentAttendances = db
    .getConferenceAttendances(input.conferenceId)
    .filter((item) => item.sessionId === input.sessionId);

  const runningTotals = new Map<string, number>();
  for (const att of currentAttendances) {
    runningTotals.set(att.unitId, Math.max(0, att.quantity || 0));
  }

  const newEntries: ConferenceAttendanceEntry[] = [];
  const rpcEntries: Array<{ clientOperationId: string; unitId: string; delta: number }> = [];
  let replayedCount = 0;

  for (const item of normalizedItems) {
    const rawDelta = Math.trunc(Number(item.delta || 0));
    if (!Number.isFinite(rawDelta) || rawDelta === 0) continue;

    const unitId = item.unitId;
    if (!unitId) continue;

    const clientOperationId = item.clientOperationId?.trim() || generateUuidV4();
    if (existingOpIds.has(clientOperationId)) {
      replayedCount += 1;
      continue;
    }

    const currentQty = runningTotals.get(unitId) || 0;
    const effectiveDelta = rawDelta < 0 ? Math.max(rawDelta, -currentQty) : rawDelta;
    if (effectiveDelta === 0) continue;

    existingOpIds.add(clientOperationId);
    runningTotals.set(unitId, Math.max(0, currentQty + effectiveDelta));

    const entry: ConferenceAttendanceEntry = {
      id: generateId('conf_entry'),
      stakeId: conference?.stakeId,
      conferenceId: input.conferenceId,
      sessionId: input.sessionId,
      unitId,
      isVisitors: unitId === CONFERENCE_VISITORS_UNIT_ID,
      recordedByUserId: input.recordedByUserId,
      recordedByName,
      sectorLabel,
      delta: effectiveDelta,
      clientOperationId,
      batchOperationId,
      createdAt: now,
      updatedAt: now,
    };

    newEntries.push(entry);
    rpcEntries.push({
      clientOperationId,
      unitId,
      delta: effectiveDelta,
    });
  }

  const totals: Record<string, number> = {};
  let sundaySyncedUnits = 0;
  const supabaseMode = isSupabaseBackendEnabled();

  if (newEntries.length > 0) {
    setMutationBusSuspended(true);
    try {
      db.saveConferenceAttendanceEntries(newEntries);

      for (const entry of newEntries) {
        const unitId = entry.unitId;
        const nextQty = runningTotals.get(unitId) || 0;
        const existing = db
          .getConferenceAttendances(input.conferenceId)
          .find((item) => item.unitId === unitId && item.sessionId === input.sessionId);

        const attendance: ConferenceAttendance = existing
          ? {
              ...existing,
              quantity: nextQty,
              recordedBy: recordedByName,
              recordedAt: now,
              updatedAt: now,
            }
          : {
              id: generateId('conf_att'),
              conferenceId: input.conferenceId,
              sessionId: input.sessionId,
              unitId,
              quantity: nextQty,
              recordedBy: recordedByName,
              recordedAt: now,
              createdAt: now,
              updatedAt: now,
            };

        db.saveConferenceAttendance(attendance);
        totals[unitId] = nextQty;
      }

      if (supabaseMode) {
        // Atualização otimista local da Sessão Geral de domingo sem emitir save_session (evita corrida OCC)
        try {
          const syncLocal = syncSundayConferenceAttendance(input.conferenceId, input.sessionId);
          if (syncLocal.synced) {
            sundaySyncedUnits = syncLocal.count;
          }
        } catch {
          // A RPC server-side garantirá a sincronização atômica
        }
      }
    } finally {
      setMutationBusSuspended(false);
    }

    emitStorageMutation({
      type: 'record_conference_attendance_batch',
      conferenceId: input.conferenceId,
      sessionId: input.sessionId,
      batchOperationId,
      recordedByName,
      sectorLabel,
      entries: rpcEntries,
    });

    if (!supabaseMode) {
      try {
        const syncLocal = syncSundayConferenceAttendance(input.conferenceId, input.sessionId);
        if (syncLocal.synced) {
          sundaySyncedUnits = syncLocal.count;
        }
      } catch {
        // Ignora caso sessão ainda não seja elegível para sincronização dominical
      }
    }
  }

  const queuedOffline =
    supabaseMode &&
    newEntries.length > 0 &&
    typeof navigator !== 'undefined' &&
    navigator.onLine === false;

  return {
    batchOperationId,
    totals,
    entries: newEntries,
    insertedCount: newEntries.length,
    replayedCount,
    queuedOffline,
    sundaySyncedUnits,
  };
}

/**
 * APLICA MODIFICAÇÕES (DELTAS) DE FORMA COLABORATIVA:
 * Mantém compatibilidade delegando ao fluxo auditável e idempotente em lote.
 */
export function applyStakeConferenceAttendanceDeltas(input: {
  conferenceId: string;
  sessionId: string;
  deltas: Record<string, number>;
  recordedByName?: string;
  recordedByUserId?: string;
  sectorLabel?: string;
}): Record<string, number> {
  return recordStakeConferenceAttendanceBatch(input).totals;
}

/**
 * Re-sincroniza a frequência dominical no servidor (modo Supabase) via RPC atômica,
 * ou localmente no modo demonstração/local.
 */
export async function resyncSundayConferenceAttendanceServer(
  conferenceId: string,
  sessionId: string,
  options?: {
    stakeId?: string;
    rpcClient?: {
      rpc: (
        fn: string,
        args: Record<string, unknown>
      ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
    };
  }
): Promise<{ synced: boolean; count: number; reason?: string; sessionDate?: string }> {
  if (!isSupabaseBackendEnabled() || !options?.rpcClient) {
    return syncSundayConferenceAttendance(conferenceId, sessionId);
  }

  const conference = db.getStakeConferenceById(conferenceId);
  const stakeId = options.stakeId || conference?.stakeId;
  if (!stakeId) {
    return { synced: false, count: 0, reason: 'Estaca não encontrada para sincronização.' };
  }

  const { data, error } = await options.rpcClient.rpc('resync_conference_sunday_attendance', {
    p_stake_id: stakeId,
    p_conference_id: conferenceId,
    p_session_id: sessionId,
  });

  if (error) {
    throw new Error(error.message || 'Não foi possível re-sincronizar as unidades no servidor.');
  }

  const payload = (data && typeof data === 'object' ? data : {}) as {
    synced?: boolean;
    synced_units?: number;
    reason?: string;
    session_date?: string;
  };

  if (payload.synced) {
    setMutationBusSuspended(true);
    try {
      syncSundayConferenceAttendance(conferenceId, sessionId);
    } catch {
      // Cache local já será atualizado na próxima hidratação
    } finally {
      setMutationBusSuspended(false);
    }
  }

  return {
    synced: Boolean(payload.synced),
    count: Number(payload.synced_units || 0),
    reason: payload.reason,
    sessionDate: payload.session_date,
  };
}

/**
 * SINCRONIZAÇÃO SEGURA DA SESSÃO GERAL COM A FREQUÊNCIA DAS UNIDADES:
 * 
 * Regra:
 * - A sessão geral da conferência é integrada ao histórico dominical de cada unidade.
 * - Ao salvar ou atualizar a contagem, o sistema registra na frequência da unidade correspondente:
 *   - Data da conferência (session.date).
 *   - Quantidade de participantes daquela unidade.
 *   - Identificação "Conferência da Estaca" em notes.
 * - Funciona tanto para quem esteve na sede quanto para quem assistiu por transmissão.
 * - Idempotente: atualiza o registro correspondente sem duplicar o domingo.
 * - Pode ser salvo ou editado a qualquer momento, independente se hoje é domingo ou não.
 */
export function syncSundayConferenceAttendance(conferenceId: string, sessionId: string) {
  const conference = db.getStakeConferenceById(conferenceId);
  const session = db.getStakeConferenceSession(sessionId);

  if (!conference || !session) {
    throw new Error('Conferência ou sessão não encontrada para sincronização.');
  }

  // Verifica se a sessão é a geral ou cai em domingo
  let isSunday = false;
  try {
    const [y, m, d] = session.date.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    isSunday = dateObj.getDay() === 0;
  } catch {
    // Fallback
  }

  // Permite salvar e sincronizar apenas para a Sessão Geral quando a data cai em domingo
  if (session.type !== 'general_session') {
    return {
      synced: false,
      reason: 'A sincronização com o histórico dominical é realizada para a Sessão Geral da conferência.',
      count: 0,
    };
  }

  if (!isSunday) {
    return {
      synced: false,
      reason: 'A data da Sessão Geral precisa cair em um domingo para sincronizar com a frequência dominical das unidades.',
      count: 0,
    };
  }

  const attendances = db
    .getConferenceAttendances(conferenceId)
    .filter((a) => a.sessionId === sessionId && a.unitId !== CONFERENCE_VISITORS_UNIT_ID);
  const transmissions = db.getStakeConferenceTransmissions(conferenceId);
  const transmissionMap = new Map<string, boolean>();
  transmissions.forEach((t) => transmissionMap.set(t.unitId, t.isTransmission));

  let syncedUnitsCount = 0;
  const now = new Date().toISOString();

  for (const att of attendances) {
    const unitId = att.unitId;
    const quantity = att.quantity || 0;

    // Busca sessão já existente para esta unidade nesta data de domingo
    const existingSession = db.getSessionByDate(unitId, session.date);
    const isTransmission = transmissionMap.get(unitId) ?? false;
    const hasExistingConferenceSession = Boolean(
      existingSession && isStakeConferenceSession(existingSession)
    );

    if (quantity <= 0 && !hasExistingConferenceSession) {
      continue;
    }

    const conferenceNotes = existingSession?.notes?.includes('Conferência da Estaca')
      ? existingSession.notes
      : existingSession?.notes
      ? `${existingSession.notes} · Conferência da Estaca`
      : `Frequência sincronizada da Conferência da Estaca (${session.title})`;

    if (existingSession) {
      if (quantity <= 0) {
        const clearedSession: AttendanceSession = {
          ...existingSession,
          numericCount: 0,
          onlineCount: 0,
          visitorsCount: 0,
          noSacrament: false,
          isStakeConference: true,
          status: 'not_recorded',
          justificationReason: undefined,
          rosterSnapshot: undefined,
          callListCountAtMeeting: undefined,
          notes: conferenceNotes,
          updatedAt: now,
        };
        db.saveSession(clearedSession, []);
      } else {
        // Atualiza in-place limpando flags de "Sem reunião" e lista nominal antiga
        const updatedSession: AttendanceSession = {
          ...existingSession,
          numericCount: isTransmission ? 0 : quantity,
          onlineCount: isTransmission ? quantity : 0,
          visitorsCount: 0,
          noSacrament: false,
          isStakeConference: true,
          status: 'completed',
          justificationReason: undefined,
          rosterSnapshot: undefined,
          callListCountAtMeeting: undefined,
          notes: conferenceNotes,
          updatedAt: now,
        };

        db.saveSession(updatedSession, []);
      }
      syncedUnitsCount++;
    } else {
      // Cria novo registro dominical exclusivo para esta unidade
      const newSession: AttendanceSession = {
        id: `s_conf_${conferenceId}_${unitId}`,
        unitId,
        sessionDate: session.date,
        visitorsCount: 0,
        numericCount: isTransmission ? 0 : quantity,
        onlineCount: isTransmission ? quantity : 0,
        noSacrament: false,
        isStakeConference: true,
        status: 'completed',
        notes: `Frequência sincronizada da Conferência da Estaca (${session.title})`,
        createdAt: now,
        updatedAt: now,
      };

      db.saveSession(newSession, []);
      syncedUnitsCount++;
    }
  }

  return {
    synced: true,
    count: syncedUnitsCount,
    sessionDate: session.date,
  };
}

/**
 * Calcula as datas canônicas (Sexta, Sábado e Domingo) do 3º fim de semana do mês
 * informado para a Conferência da Estaca.
 */
export function getDefaultConferenceWeekendDates(
  year: number,
  month: number
): { fridayDate: string; saturdayDate: string; sundayDate: string } {
  const firstDayWeekday = new Date(year, month - 1, 1, 12, 0, 0).getDay();
  const firstSundayDay = 1 + ((7 - firstDayWeekday) % 7);
  const sundayDay = firstSundayDay + 14;
  const saturdayDay = sundayDay - 1;
  const fridayDay = sundayDay - 2;
  const mm = String(month).padStart(2, '0');
  const pad = (d: number) => String(d).padStart(2, '0');
  return {
    fridayDate: `${year}-${mm}-${pad(fridayDay)}`,
    saturdayDate: `${year}-${mm}-${pad(saturdayDay)}`,
    sundayDate: `${year}-${mm}-${pad(sundayDay)}`,
  };
}

/**
 * Criação assistida com as sessões recomendadas pelo Manual Geral (29.3.1).
 */
export function createConferenceWithStandardSessions(stakeId: string, input: Partial<StakeConference>) {
  const conf = createStakeConference(stakeId, input);
  const year = conf.year;
  const month = conf.month || 11;

  const { fridayDate, saturdayDate, sundayDate } = getDefaultConferenceWeekendDates(year, month);

  // 1. Sexta: Atividade de Abertura
  createStakeConferenceSession(conf.id, {
    type: 'opening_event',
    title: 'Atividade de Abertura',
    date: fridayDate,
    startTime: '19:30',
    location: 'Capela da Sede da Estaca',
    theme: conf.theme || 'Prosseguir com Firmeza em Cristo',
    activityTheme: 'Noite de Louvor e Testemunho dos Jovens',
    responsibleOrganizations: ['Rapazes', 'Moças', 'Jovens Adultos'],
    description: 'Apresentação musical e momento de integração dos jovens e famílias da estaca.',
  });

  // 2. Sábado à tarde: Sessão de Liderança do Sacerdócio / Conselhos
  createStakeConferenceSession(conf.id, {
    type: 'leadership_session',
    title: 'Sessão de Treinamento da Liderança',
    date: saturdayDate,
    startTime: '16:00',
    location: 'Capela da Sede da Estaca',
    presidingAuthority: conf.presidingAuthority,
    presidingAuthorityRole: conf.presidingAuthorityRole,
    description: 'Instrução para membros dos conselhos das alas, ramos e estaca.',
  });

  // 3. Sábado à noite: Sessão para Adultos
  createStakeConferenceSession(conf.id, {
    type: 'adult_session',
    title: 'Sessão para Adultos',
    date: saturdayDate,
    startTime: '19:00',
    location: 'Capela da Sede da Estaca',
    presidingAuthority: conf.presidingAuthority,
    presidingAuthorityRole: conf.presidingAuthorityRole,
    description: 'Sessão destinada a todos os membros adultos e jovens adultos da estaca.',
  });

  // 4. Domingo de manhã: Sessão Geral
  createStakeConferenceSession(conf.id, {
    type: 'general_session',
    title: 'Sessão Geral',
    date: sundayDate,
    startTime: '10:00',
    location: 'Capela da Sede da Estaca',
    presidingAuthority: conf.presidingAuthority,
    presidingAuthorityRole: conf.presidingAuthorityRole,
    theme: conf.theme,
    scripture: conf.scripture,
    description: 'Sessão geral para todos os membros, pesquisadores e visitantes.',
  });

  // Cria responsabilidades padrão
  STANDARD_CONFERENCE_RESPONSIBILITIES.forEach((resp) => {
    saveConferenceAssignment({
      conferenceId: conf.id,
      type: resp,
      notes: '',
    });
  });

  // Cria unidades de transmissão pré-mapeadas com as unidades ativas
  const units = db.getUnitsByStake(stakeId).filter((u) => u.active !== false);
  units.forEach((u) => {
    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: u.id,
      isTransmission: false, // por padrão presencial, líder pode alternar para transmissão
    });
  });

  return conf;
}

/**
 * Indica se o usuário pode planejar, editar ou configurar Conferências da Estaca
 * (Presidência / Secretariado por padrão; Sumo Conselho apenas visualização salvo liberação explícita).
 */
export function canManageStakeConference(
  user: User | null | undefined,
  stakeId?: string
): boolean {
  if (!user || !Policies.canManageConferences(user)) return false;
  const effectiveStakeId = stakeId || user.stakeId || CONTAGEM_STAKE_ID;
  return canEditStakeModuleCard(user, 'conselho', 'conferencias', effectiveStakeId);
}

/**
 * Indica se o usuário pode acessar a página de frequência das sessões da conferência
 * e lançar contagens de participantes (liberado para Presidência e Sumo Conselho).
 */
export function canRecordStakeConferenceAttendance(
  user: User | null | undefined,
  stakeId?: string
): boolean {
  if (!user || user.role !== 'estaca') return false;
  const effectiveStakeId = stakeId || user.stakeId || CONTAGEM_STAKE_ID;
  return canAccessStakeModuleCard(
    user,
    'conselho',
    'conferencias',
    effectiveStakeId
  );
}

export function getStakeConferenceProgramPreview(conferenceId: string) {
  const detail = getStakeConferenceDetail(conferenceId);
  return {
    conference: detail.conference,
    sessions: detail.sessions.map((session) => ({
      ...session,
      speakers: getStakeConferenceSessionSpeakers(session.id),
    })),
  };
}

export function getPublishedStakeConferencePreview(stakeId: string) {
  const allConferences = db.getStakeConferences(stakeId);
  const planned = allConferences
    .filter((c) => c.status === 'scheduled' || c.status === 'draft')
    .sort((a, b) => {
      const ay = `${a.year}-${String(a.month || 11).padStart(2, '0')}`;
      const by = `${b.year}-${String(b.month || 11).padStart(2, '0')}`;
      return ay.localeCompare(by);
    });

  if (!planned.length) {
    return null;
  }

  return getStakeConferenceProgramPreview(planned[0].id);
}

/**
 * Formata a escala completa de Responsabilidades e Transmissão para compartilhamento rápido (WhatsApp).
 */
export function formatConferenceResponsibilitiesShareText(input: {
  conferenceTitle: string;
  assignments: ConferenceAssignment[];
  units: Array<{ id: string; name: string }>;
  transmissions: StakeConferenceTransmissionUnit[];
}): string {
  const { conferenceTitle, assignments, units, transmissions } = input;
  const transmissionMap = new Map(transmissions.map((t) => [t.unitId, t]));
  const sortedUnits = [...units].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const transmissionUnits = sortedUnits.filter((u) => transmissionMap.get(u.id)?.isTransmission);
  const inPersonUnits = sortedUnits.filter((u) => !transmissionMap.get(u.id)?.isTransmission);

  const lines: string[] = [
    `*${conferenceTitle} — Responsabilidades e Designações*`,
    '',
    '*Designações do Sumo Conselho*',
  ];

  if (assignments.length === 0) {
    lines.push('• Nenhuma responsabilidade configurada.');
  } else {
    for (const assignment of assignments) {
      const leaders =
        assignment.leaderNames && assignment.leaderNames.length > 0
          ? assignment.leaderNames
          : assignment.leaderName
          ? [assignment.leaderName]
          : [];
      const leadersText = leaders.length > 0 ? leaders.join(', ') : 'Em aberto';
      lines.push(`• *${assignment.type}:* ${leadersText}`);
      if (assignment.notes?.trim()) {
        lines.push(`  _${assignment.notes.trim()}_`);
      }
    }
  }

  lines.push('');
  lines.push('*Sessão Geral — Transmissão nas Capelas*');
  if (transmissionUnits.length === 0) {
    lines.push('• Todas as unidades participarão presencialmente na Sede.');
  } else {
    for (const unit of transmissionUnits) {
      const info = transmissionMap.get(unit.id);
      const leader = info?.responsibleLeaderName?.trim() || 'Não designado';
      lines.push(`• ${unit.name} — Responsável: ${leader}`);
    }
  }

  if (inPersonUnits.length > 0) {
    lines.push('');
    lines.push(
      `*Presencial na Sede (${inPersonUnits.length}):* ${inPersonUnits
        .map((u) => u.name)
        .join(', ')}`
    );
  }

  return lines.join('\n');
}

export const CONFERENCE_AUTHORITY_ROLE_OPTIONS = [
  'Presidente da Estaca',
  'Conselheiro da Presidência da Estaca',
  'Setenta de Área',
  'Autoridade Geral',
  'Líder Designado',
] as const;

export interface StakeConferenceSessionSummaryMeta {
  hymnsCount: number;
  speakersCount: number;
  hasMinuteData: boolean;
}

/**
 * Consolida metadados reais da ata de uma sessão (incluindo campos canônicos
 * de hinos, orações, oradores, apoios e notas livres).
 */
export function getStakeConferenceSessionSummaryMeta(
  session: StakeConferenceSession
): StakeConferenceSessionSummaryMeta {
  const canonicalHymnsCount = [
    session.openingHymnTitle,
    session.intermediateHymnTitle,
    session.closingHymnTitle,
  ].filter((t) => Boolean(t && t.trim())).length;

  const legacyHymnsCount = session.hymns?.length || 0;
  const hymnsCount = canonicalHymnsCount > 0 ? canonicalHymnsCount : legacyHymnsCount;
  const speakersCount = session.speakersList?.length || 0;

  const hasMinuteData = Boolean(
    canonicalHymnsCount > 0 ||
      legacyHymnsCount > 0 ||
      speakersCount > 0 ||
      session.openingPrayer?.trim() ||
      session.closingPrayer?.trim() ||
      session.welcomeAndAnnouncements?.trim() ||
      session.minuteNotes?.trim() ||
      session.activityTheme?.trim() ||
      (session.melchizedekOrdinations && session.melchizedekOrdinations.length > 0) ||
      (session.stakeReleases && session.stakeReleases.length > 0) ||
      (session.stakeSustainings && session.stakeSustainings.length > 0)
  );

  return {
    hymnsCount,
    speakersCount,
    hasMinuteData,
  };
}

function formatSessionDateForShare(dateIso?: string): string {
  if (!dateIso) return '';
  const parts = dateIso.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateIso;
}

/**
 * Formata a programação/ata resumida da sessão para compartilhamento via WhatsApp.
 */
export function formatConferenceSessionShareText(input: {
  conferenceTitle: string;
  session: StakeConferenceSession;
  totalAttendance?: number;
}): string {
  const { conferenceTitle, session, totalAttendance = 0 } = input;
  const dateText = formatSessionDateForShare(session.date);
  const lines: string[] = [
    `*${conferenceTitle}*`,
    `*${session.title}*`,
    `${dateText}${session.startTime ? ` · ${session.startTime}` : ''} · ${session.location || 'Sede da Estaca'}`,
  ];

  if (session.onlineUrl?.trim()) {
    lines.push(`Transmissão: ${session.onlineUrl.trim()}`);
  }

  lines.push('');

  if (session.presidingAuthority?.trim()) {
    lines.push(
      `• *Presidindo:* ${session.presidingAuthority.trim()}${
        session.presidingAuthorityRole ? ` (${session.presidingAuthorityRole})` : ''
      }`
    );
  }
  if (session.conductingLeader?.trim()) {
    lines.push(
      `• *Dirigindo:* ${session.conductingLeader.trim()}${
        session.conductingLeaderRole ? ` (${session.conductingLeaderRole})` : ''
      }`
    );
  }
  if (session.theme?.trim()) {
    lines.push(`• *Tema:* "${session.theme.trim()}"${session.scripture?.trim() ? ` (${session.scripture.trim()})` : ''}`);
  } else if (session.scripture?.trim()) {
    lines.push(`• *Escritura:* ${session.scripture.trim()}`);
  }

  if (session.type === 'opening_event') {
    if (session.activityTheme?.trim()) {
      lines.push(`• *Tema da Atividade:* ${session.activityTheme.trim()}`);
    }
    if (session.responsibleOrganizations && session.responsibleOrganizations.length > 0) {
      lines.push(`• *Organizações:* ${session.responsibleOrganizations.join(', ')}`);
    }
    if (session.description?.trim()) {
      lines.push(`• *Descrição:* ${session.description.trim()}`);
    }
  }

  if (session.chorister?.trim() || session.organist?.trim() || session.signLanguageInterpreter?.trim()) {
    lines.push('');
    lines.push('*Música e Acessibilidade*');
    if (session.chorister?.trim()) lines.push(`• Regente: ${session.chorister.trim()}`);
    if (session.organist?.trim()) lines.push(`• Pianista/Organista: ${session.organist.trim()}`);
    if (session.signLanguageInterpreter?.trim()) {
      lines.push(`• Intérprete (LIBRAS): ${session.signLanguageInterpreter.trim()}`);
    }
  }

  const openingHymn = session.openingHymnTitle?.trim()
    ? `${session.openingHymnNumber ? `Nº ${session.openingHymnNumber} — ` : ''}${session.openingHymnTitle.trim()}`
    : '';
  const intermediateHymn = session.intermediateHymnTitle?.trim()
    ? `${session.intermediateHymnNumber ? `Nº ${session.intermediateHymnNumber} — ` : ''}${session.intermediateHymnTitle.trim()}`
    : '';
  const closingHymn = session.closingHymnTitle?.trim()
    ? `${session.closingHymnNumber ? `Nº ${session.closingHymnNumber} — ` : ''}${session.closingHymnTitle.trim()}`
    : '';

  if (openingHymn || session.openingPrayer?.trim()) {
    lines.push('');
    lines.push('*Abertura*');
    if (openingHymn) lines.push(`• Hino de Abertura: ${openingHymn}`);
    if (session.openingPrayer?.trim()) lines.push(`• Primeira Oração: ${session.openingPrayer.trim()}`);
  }

  const speakers = session.speakersList || [];
  if (speakers.length > 0 || intermediateHymn) {
    lines.push('');
    lines.push('*Mensagens e Música Intermediária*');
    const firstBlock = speakers.filter((s) => s.block === 'first' || !s.block);
    const secondBlock = speakers.filter((s) => s.block === 'second');

    firstBlock.forEach((spk, idx) => {
      lines.push(
        `${idx + 1}. *${spk.name}*${spk.role ? ` (${spk.role})` : ''}${spk.topic ? ` — "${spk.topic}"` : ''}${spk.expectedTime ? ` [${spk.expectedTime}]` : ''}`
      );
    });

    if (intermediateHymn) {
      const perfLabel =
        session.intermediateHymnType === 'choir'
          ? session.intermediatePerformer?.trim() || 'Coral da Estaca'
          : session.intermediateHymnType === 'special'
          ? session.intermediatePerformer?.trim() || 'Música Especial'
          : 'Congregação';
      lines.push(`• *Hino Intermediário (${perfLabel}):* ${intermediateHymn}`);
    }

    secondBlock.forEach((spk, idx) => {
      lines.push(
        `${firstBlock.length + idx + 1}. *${spk.name}*${spk.role ? ` (${spk.role})` : ''}${spk.topic ? ` — "${spk.topic}"` : ''}${spk.expectedTime ? ` [${spk.expectedTime}]` : ''}`
      );
    });
  }

  if (closingHymn || session.closingPrayer?.trim()) {
    lines.push('');
    lines.push('*Encerramento*');
    if (closingHymn) lines.push(`• Último Hino: ${closingHymn}`);
    if (session.closingPrayer?.trim()) lines.push(`• Última Oração: ${session.closingPrayer.trim()}`);
  }

  if (totalAttendance > 0) {
    lines.push('');
    lines.push(`*Frequência registrada:* ${totalAttendance} participantes`);
  }

  return lines.join('\n');
}
