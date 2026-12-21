export const ATTENDANCE_DRAFT_PREFIX = 'contagem_plus_attendance_draft_v1:';
export const ATTENDANCE_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

export interface AttendanceDraftPayload {
  date: string;
  visitors: number;
  numericCount: number;
  onlineCount: number;
  attendanceMap: Record<string, boolean>;
  justifyingAbsence: boolean;
  textoJustificativa: string;
  addingObservation: boolean;
  textoObservacao: string;
}

export interface AttendanceDraftSnapshot extends AttendanceDraftPayload {
  version: 1;
  savedAt: number;
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function buildAttendanceDraftKey(
  unitId: string,
  sessionId: string | null,
  groupId?: string
): string {
  const safeUnit = encodeURIComponent(unitId.trim());
  if (sessionId && sessionId.trim()) {
    return `${ATTENDANCE_DRAFT_PREFIX}${safeUnit}:edit:${encodeURIComponent(sessionId.trim())}`;
  }
  const safeGroup = groupId && groupId.trim() ? encodeURIComponent(groupId.trim()) : 'main';
  return `${ATTENDANCE_DRAFT_PREFIX}${safeUnit}:new:${safeGroup}`;
}

function isValidDraftSnapshot(value: unknown): value is AttendanceDraftSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.version !== 1) return false;
  if (typeof candidate.savedAt !== 'number' || !Number.isFinite(candidate.savedAt)) return false;
  if (typeof candidate.date !== 'string') return false;
  if (typeof candidate.visitors !== 'number' || !Number.isFinite(candidate.visitors) || candidate.visitors < 0) return false;
  if (typeof candidate.numericCount !== 'number' || !Number.isFinite(candidate.numericCount) || candidate.numericCount < 0) return false;
  if (typeof candidate.onlineCount !== 'number' || !Number.isFinite(candidate.onlineCount) || candidate.onlineCount < 0) return false;
  if (!candidate.attendanceMap || typeof candidate.attendanceMap !== 'object' || Array.isArray(candidate.attendanceMap)) return false;
  for (const v of Object.values(candidate.attendanceMap as Record<string, unknown>)) {
    if (typeof v !== 'boolean') return false;
  }
  if (typeof candidate.justifyingAbsence !== 'boolean') return false;
  if (typeof candidate.textoJustificativa !== 'string') return false;
  if (typeof candidate.addingObservation !== 'boolean') return false;
  if (typeof candidate.textoObservacao !== 'string') return false;
  return true;
}

export function saveAttendanceDraft(
  key: string,
  draft: AttendanceDraftPayload,
  now: number = Date.now()
): boolean {
  const storage = getStorage();
  if (!storage || !key.startsWith(ATTENDANCE_DRAFT_PREFIX)) return false;

  const snapshot: AttendanceDraftSnapshot = {
    version: 1,
    savedAt: now,
    date: draft.date,
    visitors: Math.max(0, Math.floor(draft.visitors || 0)),
    numericCount: Math.max(0, Math.floor(draft.numericCount || 0)),
    onlineCount: Math.max(0, Math.floor(draft.onlineCount || 0)),
    attendanceMap: draft.attendanceMap,
    justifyingAbsence: Boolean(draft.justifyingAbsence),
    textoJustificativa: draft.textoJustificativa,
    addingObservation: Boolean(draft.addingObservation),
    textoObservacao: draft.textoObservacao,
  };

  try {
    storage.setItem(key, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function loadAttendanceDraft(
  key: string,
  now: number = Date.now()
): AttendanceDraftSnapshot | null {
  const storage = getStorage();
  if (!storage || !key.startsWith(ATTENDANCE_DRAFT_PREFIX)) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidDraftSnapshot(parsed)) {
      storage.removeItem(key);
      return null;
    }
    if (now - parsed.savedAt > ATTENDANCE_DRAFT_TTL_MS || parsed.savedAt > now + 60_000) {
      storage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      // Ignorar falha de remoção
    }
    return null;
  }
}

export function clearAttendanceDraft(key: string): void {
  const storage = getStorage();
  if (!storage || !key.startsWith(ATTENDANCE_DRAFT_PREFIX)) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignorar falha de remoção
  }
}

export function purgeExpiredAttendanceDrafts(now: number = Date.now()): number {
  const storage = getStorage();
  if (!storage) return 0;

  const keysToInspect: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(ATTENDANCE_DRAFT_PREFIX)) {
        keysToInspect.push(k);
      }
    }
  } catch {
    return 0;
  }

  let removed = 0;
  for (const key of keysToInspect) {
    const valid = loadAttendanceDraft(key, now);
    if (!valid) {
      removed++;
    }
  }
  return removed;
}
