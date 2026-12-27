import crypto from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import type {
  ConferenceConfirmationForm,
  ConferenceConfirmationResponse,
  ConferenceFormDirectoryMember,
} from '@/lib/types';
import {
  isValidUploadedImageFilename,
  mimeFromImageFilename,
} from './conference-forms-security';
import {
  normalizeSearchString,
  searchByNormalizedName,
} from '@/lib/utils/member-search';

export interface ServerConferenceFormsData {
  forms: ConferenceConfirmationForm[];
  responses: ConferenceConfirmationResponse[];
}

const DEFAULT_DATA_DIR = path.join(process.cwd(), '.data');

function getDataDir(): string {
  const override = process.env.CONFERENCE_FORMS_DATA_DIR?.trim();
  return override || DEFAULT_DATA_DIR;
}

function getStoreFile(): string {
  return path.join(getDataDir(), 'conference-forms.json');
}

function getUploadsDir(): string {
  return path.join(getDataDir(), 'uploads');
}

let storeMutationQueue: Promise<void> = Promise.resolve();
let cachedStore: {
  filePath: string;
  mtimeMs: number;
  size: number;
  data: ServerConferenceFormsData;
} | null = null;
let ensuredDataDir: string | null = null;

// Group-commit com versão monotônica por storeFile:
// - Enquanto `dirtyVersion > flushedVersion`, leituras NUNCA recarregam o arquivo antigo do disco.
// - Cada waiter só resolve depois que `flushedVersion >= waiter.targetVersion` (durabilidade garantida).
interface PendingFlushState {
  inFlight: boolean;
  dirtyVersion: number;
  flushedVersion: number;
  waiters: Array<{
    targetVersion: number;
    resolve: () => void;
    reject: (err: unknown) => void;
  }>;
}
const pendingFlushes = new Map<string, PendingFlushState>();

function withStoreLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = storeMutationQueue.then(operation, operation);
  storeMutationQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

async function ensureStoreDir() {
  const dataDir = getDataDir();
  if (ensuredDataDir === dataDir) return;
  await fs.mkdir(dataDir, { recursive: true });
  ensuredDataDir = dataDir;
}

async function ensureUploadsDir() {
  await fs.mkdir(getUploadsDir(), { recursive: true });
}

export async function readServerConferenceFormsStore(): Promise<ServerConferenceFormsData> {
  const storeFile = getStoreFile();
  const pending = pendingFlushes.get(storeFile);
  if (
    cachedStore &&
    cachedStore.filePath === storeFile &&
    pending &&
    pending.dirtyVersion > pending.flushedVersion
  ) {
    return cachedStore.data;
  }

  try {
    const stat = await fs.stat(storeFile);
    if (
      cachedStore &&
      cachedStore.filePath === storeFile &&
      (cachedStore.mtimeMs === stat.mtimeMs && cachedStore.size === stat.size)
    ) {
      return cachedStore.data;
    }

    let raw = '';
    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        raw = await fs.readFile(storeFile, 'utf-8');
        lastErr = undefined;
        break;
      } catch (err: unknown) {
        const code = (err as NodeJS.ErrnoException)?.code;
        lastErr = err;
        if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)));
      }
    }
    if (lastErr) throw lastErr;

    // Se uma escrita marcou o cache como sujo enquanto líamos o disco, preserva a versão viva
    const pendingAfterRead = pendingFlushes.get(storeFile);
    if (
      cachedStore &&
      cachedStore.filePath === storeFile &&
      pendingAfterRead &&
      pendingAfterRead.dirtyVersion > pendingAfterRead.flushedVersion
    ) {
      return cachedStore.data;
    }

    const parsed = JSON.parse(raw) as Partial<ServerConferenceFormsData>;
    const data: ServerConferenceFormsData = {
      forms: Array.isArray(parsed.forms) ? parsed.forms : [],
      responses: Array.isArray(parsed.responses) ? parsed.responses : [],
    };
    cachedStore = {
      filePath: storeFile,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      data,
    };
    return data;
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      const pendingAfterErr = pendingFlushes.get(storeFile);
      if (
        cachedStore &&
        cachedStore.filePath === storeFile &&
        pendingAfterErr &&
        pendingAfterErr.dirtyVersion > pendingAfterErr.flushedVersion
      ) {
        return cachedStore.data;
      }
      const empty: ServerConferenceFormsData = { forms: [], responses: [] };
      cachedStore = {
        filePath: storeFile,
        mtimeMs: -1,
        size: 0,
        data: empty,
      };
      return empty;
    }
    throw err;
  }
}

async function writeServerConferenceFormsStore(data: ServerConferenceFormsData): Promise<void> {
  await ensureStoreDir();
  const storeFile = getStoreFile();
  const suffix = crypto.randomBytes(6).toString('hex');
  const tmpFile = `${storeFile}.${Date.now()}.${suffix}.tmp`;
  const serialized = JSON.stringify(data);
  try {
    await fs.writeFile(tmpFile, serialized, 'utf-8');
    let lastErr: unknown;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        await fs.rename(tmpFile, storeFile);
        const stat = await fs.stat(storeFile).catch(() => null);
        cachedStore = {
          filePath: storeFile,
          mtimeMs: stat ? stat.mtimeMs : Date.now(),
          size: stat ? stat.size : Buffer.byteLength(serialized, 'utf-8'),
          data,
        };
        return;
      } catch (err: unknown) {
        const code = (err as NodeJS.ErrnoException)?.code;
        lastErr = err;
        if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 15 * (attempt + 1)));
      }
    }
    throw lastErr;
  } catch (err) {
    await fs.unlink(tmpFile).catch(() => undefined);
    throw err;
  }
}

function scheduleCoalescedFlush(storeFile: string, data: ServerConferenceFormsData): Promise<void> {
  let state = pendingFlushes.get(storeFile);
  if (!state) {
    state = { inFlight: false, dirtyVersion: 0, flushedVersion: 0, waiters: [] };
    pendingFlushes.set(storeFile, state);
  }
  state.dirtyVersion += 1;
  const targetVersion = state.dirtyVersion;

  return new Promise<void>((resolve, reject) => {
    state.waiters.push({ targetVersion, resolve, reject });
    if (state.inFlight) return;
    state.inFlight = true;

    setImmediate(() => {
      const drain = async () => {
        while (state.flushedVersion < state.dirtyVersion) {
          const snapshotVersion = state.dirtyVersion;
          const latestData =
            cachedStore && cachedStore.filePath === storeFile ? cachedStore.data : data;
          try {
            await withStoreLock(() => writeServerConferenceFormsStore(latestData));
            state.flushedVersion = snapshotVersion;
            const ready = state.waiters.filter((w) => w.targetVersion <= snapshotVersion);
            state.waiters = state.waiters.filter((w) => w.targetVersion > snapshotVersion);
            for (const w of ready) w.resolve();
          } catch (err) {
            const failed = state.waiters.filter((w) => w.targetVersion <= snapshotVersion);
            state.waiters = state.waiters.filter((w) => w.targetVersion > snapshotVersion);
            state.flushedVersion = snapshotVersion;
            for (const w of failed) w.reject(err);
          }
        }
        state.inFlight = false;
        if (state.waiters.length === 0 && state.flushedVersion >= state.dirtyVersion) {
          pendingFlushes.delete(storeFile);
        }
      };
      void drain();
    });
  });
}

export async function upsertServerForm(
  form: ConferenceConfirmationForm,
  expectedStakeId?: string
): Promise<ConferenceConfirmationForm> {
  return withStoreLock(async () => {
    const store = await readServerConferenceFormsStore();
    const idx = store.forms.findIndex((f) => f.id === form.id || f.token === form.token);
    if (idx >= 0) {
      const existing = store.forms[idx];
      if (expectedStakeId && existing.stakeId && existing.stakeId !== expectedStakeId) {
        throw new Error('FORBIDDEN_STAKE_SCOPE');
      }
      // Preserva unitDirectorySnapshot existente se uma atualização parcial (ex: alternar status) não reenviou
      const merged: ConferenceConfirmationForm = {
        ...form,
        stakeId: expectedStakeId || existing.stakeId || form.stakeId,
        unitDirectorySnapshot:
          form.unitDirectorySnapshot && form.unitDirectorySnapshot.length > 0
            ? form.unitDirectorySnapshot
            : existing.unitDirectorySnapshot,
      };
      store.forms[idx] = merged;
      await writeServerConferenceFormsStore(store);
      return merged;
    }

    const toInsert: ConferenceConfirmationForm = expectedStakeId
      ? { ...form, stakeId: form.stakeId || expectedStakeId }
      : form;
    if (expectedStakeId && toInsert.stakeId && toInsert.stakeId !== expectedStakeId) {
      throw new Error('FORBIDDEN_STAKE_SCOPE');
    }

    store.forms.push(toInsert);
    await writeServerConferenceFormsStore(store);
    return toInsert;
  });
}

export async function deleteServerForm(
  formId: string,
  expectedStakeId?: string
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  return withStoreLock(async () => {
    const store = await readServerConferenceFormsStore();
    const existing = store.forms.find((f) => f.id === formId);
    if (!existing) {
      return { deleted: false };
    }
    if (expectedStakeId && existing.stakeId && existing.stakeId !== expectedStakeId) {
      return { deleted: false, forbidden: true };
    }
    store.forms = store.forms.filter((f) => f.id !== formId);
    store.responses = store.responses.filter((r) => r.formId !== formId);
    await writeServerConferenceFormsStore(store);
    return { deleted: true };
  });
}

export async function getServerFormByToken(
  token: string
): Promise<ConferenceConfirmationForm | null> {
  if (!token) return null;
  const store = await readServerConferenceFormsStore();
  return store.forms.find((f) => f.token === token) ?? null;
}

export async function listServerFormsAndResponsesByConference(conferenceId: string): Promise<{
  forms: ConferenceConfirmationForm[];
  responses: ConferenceConfirmationResponse[];
}> {
  const store = await readServerConferenceFormsStore();
  return {
    forms: store.forms.filter((f) => f.conferenceId === conferenceId),
    responses: store.responses.filter((r) => r.conferenceId === conferenceId),
  };
}

export async function addServerResponse(
  response: ConferenceConfirmationResponse
): Promise<ConferenceConfirmationResponse> {
  await addServerResponsesBatch([response]);
  return response;
}

export async function addServerResponsesBatch(
  responses: ConferenceConfirmationResponse[]
): Promise<ConferenceConfirmationResponse[]> {
  if (responses.length === 0) return [];
  const storeFile = getStoreFile();
  let store = await readServerConferenceFormsStore();
  // Se outra operação substituiu o cache durante o I/O, usa sempre a referência viva atual
  if (cachedStore && cachedStore.filePath === storeFile) {
    store = cachedStore.data;
  }
  for (const response of responses) {
    const idx = store.responses.findIndex((r) => r.id === response.id);
    if (idx >= 0) {
      store.responses[idx] = response;
    } else {
      store.responses.push(response);
    }
  }
  await scheduleCoalescedFlush(storeFile, store);
  return responses;
}

export async function deleteServerResponse(
  responseId: string,
  expectedStakeId?: string
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  return withStoreLock(async () => {
    const store = await readServerConferenceFormsStore();
    const existing = store.responses.find((r) => r.id === responseId);
    if (!existing) {
      return { deleted: false };
    }
    if (expectedStakeId && existing.stakeId && existing.stakeId !== expectedStakeId) {
      return { deleted: false, forbidden: true };
    }
    store.responses = store.responses.filter((r) => r.id !== responseId);
    await writeServerConferenceFormsStore(store);
    return { deleted: true };
  });
}

/**
 * Pesquisa restrita para autopreenchimento público:
 * exige no mínimo 3 caracteres, filtra pela unidade exata selecionada e
 * retorna apenas referência opaca + nome completo (sem IDs nem gênero).
 */
export function searchServerFormDirectory(
  form: Pick<ConferenceConfirmationForm, 'unitDirectorySnapshot'>,
  unitName: string,
  query: string,
  limit = 6
): Array<{ ref: string; fullName: string }> {
  const normalizedUnit = normalizeSearchString(unitName || '');
  const normalizedQuery = normalizeSearchString(query || '');
  if (!normalizedUnit || normalizedQuery.replace(/\s/g, '').length < 3) return [];

  const unitEntry = (form.unitDirectorySnapshot || []).find(
    (u) => normalizeSearchString(u.unitName) === normalizedUnit
  );
  if (!unitEntry || unitEntry.members.length === 0) return [];

  return searchByNormalizedName(unitEntry.members, query, limit).map((m) => ({
    ref: m.ref,
    fullName: m.fullName,
  }));
}

/**
 * Resolve internamente um membro no servidor a partir do código opaco (`ref`).
 * Usado apenas no servidor para cálculo de organização sugerida e gravação segura de `matchedMemberId`.
 */
export function resolveServerFormMemberByRef(
  form: Pick<ConferenceConfirmationForm, 'unitDirectorySnapshot'>,
  ref: string,
  unitName?: string
): ConferenceFormDirectoryMember | null {
  if (!ref || typeof ref !== 'string') return null;
  const directories = form.unitDirectorySnapshot || [];
  const normalizedUnit = unitName ? normalizeSearchString(unitName) : null;

  for (const unitDir of directories) {
    if (normalizedUnit && normalizeSearchString(unitDir.unitName) !== normalizedUnit) {
      continue;
    }
    const found = unitDir.members.find((m) => m.ref === ref);
    if (found) return found;
  }
  return null;
}

import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export const CONFERENCE_ASSETS_BUCKET = 'conference-assets';

function sanitizeStorageStakeSegment(stakeId: string): string {
  return stakeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default';
}

export async function saveUploadedImage(
  buf: Buffer,
  ext: 'jpg' | 'png' | 'webp',
  options?: { stakeId?: string; mime?: string }
): Promise<string> {
  const filename = `img_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const mime = options?.mime || mimeFromImageFilename(filename);

  if (
    isSupabaseBackendEnabled() &&
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() &&
    options?.stakeId
  ) {
    try {
      const admin = createSupabaseAdminClient();
      const objectPath = `${sanitizeStorageStakeSegment(options.stakeId)}/${filename}`;
      const { error } = await admin.storage
        .from(CONFERENCE_ASSETS_BUCKET)
        .upload(objectPath, buf, {
          contentType: mime,
          upsert: false,
          cacheControl: '31536000',
        });
      if (!error) {
        return filename;
      }
    } catch {
      // Fallback para armazenamento local em caso de falha transitória
    }
  }

  await ensureUploadsDir();
  const fullPath = path.join(getUploadsDir(), filename);
  await fs.writeFile(fullPath, buf);
  return filename;
}

export async function readUploadedImage(
  filename: string
): Promise<{ buffer: Buffer; mime: string } | null> {
  if (!isValidUploadedImageFilename(filename)) {
    return null;
  }
  const safeName = path.basename(filename);
  const fullPath = path.join(getUploadsDir(), safeName);
  try {
    const buffer = await fs.readFile(fullPath);
    return {
      buffer,
      mime: mimeFromImageFilename(safeName),
    };
  } catch {
    return null;
  }
}
