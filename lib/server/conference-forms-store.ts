import crypto from 'crypto';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import type {
  ConferenceConfirmationForm,
  ConferenceConfirmationFormField,
  ConferenceConfirmationResponse,
  ConferenceFormDirectoryMember,
  ConferenceFormSessionSnapshot,
  ConferenceFormUnitDirectory,
} from '@/lib/types';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import {
  isValidUploadedImageFilename,
  mimeFromImageFilename,
} from './conference-forms-security';
import {
  normalizeSearchString,
  searchByNormalizedName,
} from '@/lib/utils/member-search';
import { getEffectiveConferenceFormStatus } from '@/lib/services/conference-confirmation-forms';

export interface ServerConferenceFormsData {
  forms: ConferenceConfirmationForm[];
  responses: ConferenceConfirmationResponse[];
}

export const FORM_SELECT_COLUMNS =
  'id, stake_id, conference_id, legacy_id, token, title, status, public_config, sessions_snapshot, unit_directory_snapshot, created_at, updated_at';
export const RESPONSE_SELECT_COLUMNS =
  'id, stake_id, form_id, conference_id, matched_member_id, member_name, unit_name, organization, birth_date, selected_session_ids, answers, submitted_at';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface SupabaseFormRow {
  id: string;
  stake_id: string;
  conference_id: string;
  legacy_id: string | null;
  token: string;
  title: string;
  status: 'open' | 'closed' | 'expired';
  public_config: Record<string, unknown> | null;
  sessions_snapshot: ConferenceFormSessionSnapshot[] | null;
  unit_directory_snapshot: ConferenceFormUnitDirectory[] | null;
  created_at: string;
  updated_at: string;
}

export interface SupabaseResponseRow {
  id: string;
  stake_id: string;
  form_id: string;
  conference_id: string;
  matched_member_id: string | null;
  member_name: string;
  unit_name: string;
  organization: string | null;
  birth_date: string | null;
  selected_session_ids: string[] | null;
  answers: Record<string, string | string[]> | null;
  submitted_at: string;
}

export interface ConferenceDbErrorLike {
  code?: string;
  message?: string;
}

export interface ConferenceDbQueryLike {
  select(columns: string): ConferenceDbQueryLike &
    PromiseLike<{ data?: unknown[] | null; error?: ConferenceDbErrorLike | null }>;
  upsert(
    values: Record<string, unknown> | Array<Record<string, unknown>>,
    options?: { onConflict?: string }
  ): ConferenceDbQueryLike &
    PromiseLike<{ data?: unknown[] | null; error?: ConferenceDbErrorLike | null }>;
  insert(
    values: Record<string, unknown> | Array<Record<string, unknown>>
  ): ConferenceDbQueryLike &
    PromiseLike<{ data?: unknown[] | null; error?: ConferenceDbErrorLike | null }>;
  delete(): ConferenceDbQueryLike;
  eq(column: string, value: string): ConferenceDbQueryLike &
    PromiseLike<{ data?: unknown[] | null; error?: ConferenceDbErrorLike | null }>;
  maybeSingle(): Promise<{
    data?: Record<string, unknown> | null;
    error?: ConferenceDbErrorLike | null;
  }>;
  single(): Promise<{
    data?: Record<string, unknown> | null;
    error?: ConferenceDbErrorLike | null;
  }>;
}

export interface ConferenceSupabaseClientLike {
  from(table: string): ConferenceDbQueryLike;
}

export interface ConferenceFormsStoreDeps {
  supabaseClient?: ConferenceSupabaseClientLike;
  useSupabase?: boolean;
}

function isUuid(value: string | undefined | null): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

function isReadOnlyFsError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  const code = (error as { code?: unknown }).code;
  return code === 'EROFS' || code === 'EACCES';
}

function resolveSupabaseConferenceClient(
  deps?: ConferenceFormsStoreDeps
): ConferenceSupabaseClientLike | null {
  if (deps?.supabaseClient) return deps.supabaseClient;
  const enabled =
    deps?.useSupabase ??
    (isSupabaseBackendEnabled() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()));
  if (!enabled) return null;
  return createSupabaseAdminClient() as unknown as ConferenceSupabaseClientLike;
}

export function mapFormToSupabaseRow(
  form: ConferenceConfirmationForm
): Omit<SupabaseFormRow, 'id'> & { id?: string } {
  const publicConfig: Record<string, unknown> = {
    stakeName: form.stakeName || '',
    conferenceTitle: form.conferenceTitle || '',
    description: form.description,
    locationAddress: form.locationAddress,
    locationMapsUrl: form.locationMapsUrl,
    headerImageUrl: form.headerImageUrl,
    headerOgImageUrl: form.headerOgImageUrl,
    headerImagePosition: form.headerImagePosition,
    headerImageFit: form.headerImageFit,
    themeColor: form.themeColor,
    themeBackgroundTone: form.themeBackgroundTone,
    sessionIds: form.sessionIds || [],
    transmissionUnitNames: form.transmissionUnitNames,
    fields: form.fields || [],
    confirmationMessage: form.confirmationMessage,
  };

  const row: Omit<SupabaseFormRow, 'id'> & { id?: string } = {
    stake_id: form.stakeId,
    conference_id: form.conferenceId,
    legacy_id: isUuid(form.id) ? null : form.id,
    token: form.token,
    title: form.title,
    status: form.status === 'closed' ? 'closed' : 'open',
    public_config: publicConfig,
    sessions_snapshot: form.sessionsSnapshot || [],
    unit_directory_snapshot: form.unitDirectorySnapshot || [],
    created_at: form.createdAt || new Date().toISOString(),
    updated_at: form.updatedAt || new Date().toISOString(),
  };

  if (isUuid(form.id)) {
    row.id = form.id;
  }
  return row;
}

export function mapSupabaseRowToForm(row: SupabaseFormRow): ConferenceConfirmationForm {
  const cfg = (row.public_config || {}) as Record<string, unknown>;
  return {
    id: row.legacy_id || row.id,
    token: row.token,
    stakeId: row.stake_id,
    stakeName: typeof cfg.stakeName === 'string' ? cfg.stakeName : '',
    conferenceId: row.conference_id,
    conferenceTitle: typeof cfg.conferenceTitle === 'string' ? cfg.conferenceTitle : '',
    title: row.title,
    description: typeof cfg.description === 'string' ? cfg.description : undefined,
    locationAddress: typeof cfg.locationAddress === 'string' ? cfg.locationAddress : undefined,
    locationMapsUrl: typeof cfg.locationMapsUrl === 'string' ? cfg.locationMapsUrl : undefined,
    headerImageUrl: typeof cfg.headerImageUrl === 'string' ? cfg.headerImageUrl : undefined,
    headerOgImageUrl: typeof cfg.headerOgImageUrl === 'string' ? cfg.headerOgImageUrl : undefined,
    headerImagePosition:
      typeof cfg.headerImagePosition === 'number' ? cfg.headerImagePosition : undefined,
    headerImageFit:
      cfg.headerImageFit === 'cover' || cfg.headerImageFit === 'contain'
        ? cfg.headerImageFit
        : undefined,
    themeColor: typeof cfg.themeColor === 'string' ? cfg.themeColor : undefined,
    themeBackgroundTone:
      cfg.themeBackgroundTone === 'soft' ||
      cfg.themeBackgroundTone === 'medium' ||
      cfg.themeBackgroundTone === 'tinted' ||
      cfg.themeBackgroundTone === 'neutral'
        ? cfg.themeBackgroundTone
        : undefined,
    sessionIds: Array.isArray(cfg.sessionIds) ? (cfg.sessionIds as string[]) : [],
    sessionsSnapshot: Array.isArray(row.sessions_snapshot) ? row.sessions_snapshot : [],
    transmissionUnitNames: Array.isArray(cfg.transmissionUnitNames)
      ? (cfg.transmissionUnitNames as string[])
      : undefined,
    fields: Array.isArray(cfg.fields) ? (cfg.fields as ConferenceConfirmationFormField[]) : [],
    unitDirectorySnapshot: Array.isArray(row.unit_directory_snapshot)
      ? row.unit_directory_snapshot
      : undefined,
    status: row.status === 'closed' || row.status === 'expired' ? 'closed' : 'open',
    confirmationMessage:
      typeof cfg.confirmationMessage === 'string' ? cfg.confirmationMessage : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapResponseToSupabaseRow(
  response: ConferenceConfirmationResponse,
  formUuid: string
): Omit<SupabaseResponseRow, 'id'> & { id?: string } {
  const row: Omit<SupabaseResponseRow, 'id'> & { id?: string } = {
    stake_id: response.stakeId,
    form_id: formUuid,
    conference_id: response.conferenceId,
    matched_member_id: isUuid(response.matchedMemberId) ? response.matchedMemberId : null,
    member_name: response.memberName,
    unit_name: response.unitName || '',
    organization: response.organization ?? null,
    birth_date:
      typeof response.birthDateIso === 'string' && ISO_DATE_RE.test(response.birthDateIso)
        ? response.birthDateIso
        : null,
    selected_session_ids: response.selectedSessionIds || [],
    answers: response.answers || {},
    submitted_at: response.submittedAt || new Date().toISOString(),
  };

  if (isUuid(response.id)) {
    row.id = response.id;
  }
  return row;
}

export function mapSupabaseRowToResponse(
  row: SupabaseResponseRow,
  formToken: string
): ConferenceConfirmationResponse {
  return {
    id: row.id,
    formId: row.form_id,
    formToken,
    conferenceId: row.conference_id,
    stakeId: row.stake_id,
    matchedMemberId: row.matched_member_id ?? undefined,
    memberName: row.member_name,
    unitName: row.unit_name,
    organization: row.organization ?? undefined,
    birthDateIso: row.birth_date ?? undefined,
    selectedSessionIds: Array.isArray(row.selected_session_ids) ? row.selected_session_ids : [],
    answers: row.answers || {},
    submittedAt: row.submitted_at,
  };
}

const DEFAULT_DATA_DIR = path.join(process.cwd(), '.data');
const FALLBACK_TMP_DATA_DIR = path.join(os.tmpdir(), 'contagem-plus');
let activeFallbackTmpDir: string | null = null;

function getDataDir(): string {
  const override = process.env.CONFERENCE_FORMS_DATA_DIR?.trim();
  if (override) return override;
  return activeFallbackTmpDir || DEFAULT_DATA_DIR;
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
  try {
    await fs.mkdir(dataDir, { recursive: true });
    ensuredDataDir = dataDir;
  } catch (err) {
    if (dataDir === DEFAULT_DATA_DIR && isReadOnlyFsError(err)) {
      activeFallbackTmpDir = FALLBACK_TMP_DATA_DIR;
      await fs.mkdir(FALLBACK_TMP_DATA_DIR, { recursive: true });
      ensuredDataDir = FALLBACK_TMP_DATA_DIR;
      return;
    }
    throw err;
  }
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
  expectedStakeId?: string,
  deps?: ConferenceFormsStoreDeps
): Promise<ConferenceConfirmationForm> {
  const sb = resolveSupabaseConferenceClient(deps);
  if (sb && isUuid(form.stakeId) && isUuid(form.conferenceId)) {
    const existingRes = await sb
      .from('conference_confirmation_forms')
      .select(FORM_SELECT_COLUMNS)
      .eq('token', form.token)
      .maybeSingle();

    if (existingRes.error) {
      throw new Error('Falha ao consultar formulário existente no banco.');
    }

    const existing = existingRes.data as unknown as SupabaseFormRow | null;
    if (existing && expectedStakeId && existing.stake_id && existing.stake_id !== expectedStakeId) {
      throw new Error('FORBIDDEN_STAKE_SCOPE');
    }

    const merged: ConferenceConfirmationForm = existing
      ? {
          ...form,
          stakeId: expectedStakeId || existing.stake_id || form.stakeId,
          unitDirectorySnapshot:
            form.unitDirectorySnapshot && form.unitDirectorySnapshot.length > 0
              ? form.unitDirectorySnapshot
              : existing.unit_directory_snapshot || undefined,
        }
      : {
          ...form,
          stakeId: form.stakeId || expectedStakeId || '',
        };

    if (expectedStakeId && merged.stakeId && merged.stakeId !== expectedStakeId) {
      throw new Error('FORBIDDEN_STAKE_SCOPE');
    }

    if (getEffectiveConferenceFormStatus(merged) !== 'open') {
      merged.unitDirectorySnapshot = [];
    }

    const payload = mapFormToSupabaseRow(merged);
    const savedRes = await sb
      .from('conference_confirmation_forms')
      .upsert(payload, { onConflict: 'token' })
      .select(FORM_SELECT_COLUMNS)
      .single();

    if (savedRes.error || !savedRes.data) {
      throw new Error('Falha ao persistir formulário no banco.');
    }
    return mapSupabaseRowToForm(savedRes.data as unknown as SupabaseFormRow);
  }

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
      if (getEffectiveConferenceFormStatus(merged) !== 'open') {
        merged.unitDirectorySnapshot = [];
      }
      store.forms[idx] = merged;
      await writeServerConferenceFormsStore(store);
      return merged;
    }

    const toInsert: ConferenceConfirmationForm = expectedStakeId
      ? { ...form, stakeId: form.stakeId || expectedStakeId }
      : { ...form };
    if (expectedStakeId && toInsert.stakeId && toInsert.stakeId !== expectedStakeId) {
      throw new Error('FORBIDDEN_STAKE_SCOPE');
    }
    if (getEffectiveConferenceFormStatus(toInsert) !== 'open') {
      toInsert.unitDirectorySnapshot = [];
    }

    store.forms.push(toInsert);
    await writeServerConferenceFormsStore(store);
    return toInsert;
  });
}

export async function deleteServerForm(
  formId: string,
  expectedStakeId?: string,
  deps?: ConferenceFormsStoreDeps
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  const sb = resolveSupabaseConferenceClient(deps);
  if (sb) {
    const lookupCol = isUuid(formId) ? 'id' : 'legacy_id';
    const existingRes = await sb
      .from('conference_confirmation_forms')
      .select('id, stake_id')
      .eq(lookupCol, formId)
      .maybeSingle();

    if (existingRes.error) {
      throw new Error('Falha ao consultar formulário para exclusão.');
    }
    const existing = existingRes.data as { id?: string; stake_id?: string } | null;
    if (!existing?.id) {
      return { deleted: false };
    }
    if (expectedStakeId && existing.stake_id && existing.stake_id !== expectedStakeId) {
      return { deleted: false, forbidden: true };
    }

    const delRes = await sb
      .from('conference_confirmation_forms')
      .delete()
      .eq('id', existing.id);
    if (delRes.error) {
      throw new Error('Falha ao excluir formulário no banco.');
    }
    return { deleted: true };
  }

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
  token: string,
  deps?: ConferenceFormsStoreDeps
): Promise<ConferenceConfirmationForm | null> {
  if (!token) return null;
  const sb = resolveSupabaseConferenceClient(deps);
  if (sb) {
    const res = await sb
      .from('conference_confirmation_forms')
      .select(FORM_SELECT_COLUMNS)
      .eq('token', token)
      .maybeSingle();
    if (res.error) {
      throw new Error('Falha ao buscar formulário no banco.');
    }
    return res.data ? mapSupabaseRowToForm(res.data as unknown as SupabaseFormRow) : null;
  }

  const store = await readServerConferenceFormsStore();
  return store.forms.find((f) => f.token === token) ?? null;
}

export async function listServerFormsAndResponsesByConference(
  conferenceId: string,
  deps?: ConferenceFormsStoreDeps
): Promise<{
  forms: ConferenceConfirmationForm[];
  responses: ConferenceConfirmationResponse[];
}> {
  const sb = resolveSupabaseConferenceClient(deps);
  if (sb && isUuid(conferenceId)) {
    const [formsRes, responsesRes] = await Promise.all([
      sb
        .from('conference_confirmation_forms')
        .select(FORM_SELECT_COLUMNS)
        .eq('conference_id', conferenceId),
      sb
        .from('conference_confirmation_responses')
        .select(RESPONSE_SELECT_COLUMNS)
        .eq('conference_id', conferenceId),
    ]);

    if (formsRes.error || responsesRes.error) {
      throw new Error('Falha ao listar formulários e respostas no banco.');
    }

    const rawForms = (formsRes.data || []) as unknown as SupabaseFormRow[];
    const tokenByFormId = new Map<string, string>();
    for (const f of rawForms) {
      tokenByFormId.set(f.id, f.token);
    }
    const rawResponses = (responsesRes.data || []) as unknown as SupabaseResponseRow[];
    return {
      forms: rawForms.map(mapSupabaseRowToForm),
      responses: rawResponses.map((r) =>
        mapSupabaseRowToResponse(r, tokenByFormId.get(r.form_id) || '')
      ),
    };
  }

  const store = await readServerConferenceFormsStore();
  return {
    forms: store.forms.filter((f) => f.conferenceId === conferenceId),
    responses: store.responses.filter((r) => r.conferenceId === conferenceId),
  };
}

export async function addServerResponse(
  response: ConferenceConfirmationResponse,
  deps?: ConferenceFormsStoreDeps
): Promise<ConferenceConfirmationResponse> {
  await addServerResponsesBatch([response], deps);
  return response;
}

export async function addServerResponsesBatch(
  responses: ConferenceConfirmationResponse[],
  deps?: ConferenceFormsStoreDeps
): Promise<ConferenceConfirmationResponse[]> {
  if (responses.length === 0) return [];
  const sb = resolveSupabaseConferenceClient(deps);
  if (sb && responses.every((r) => isUuid(r.stakeId) && isUuid(r.conferenceId))) {
    const formUuidByToken = new Map<string, string>();
    const rows: Array<Record<string, unknown>> = [];

    for (const resp of responses) {
      let formUuid = isUuid(resp.formId) ? resp.formId : formUuidByToken.get(resp.formToken);
      if (!formUuid) {
        const lookup = await sb
          .from('conference_confirmation_forms')
          .select('id')
          .eq('token', resp.formToken)
          .maybeSingle();
        if (lookup.error || !lookup.data || typeof lookup.data.id !== 'string') {
          throw new Error('Formulário vinculado não encontrado no banco.');
        }
        formUuid = lookup.data.id;
        formUuidByToken.set(resp.formToken, formUuid);
      }
      rows.push(mapResponseToSupabaseRow(resp, formUuid));
    }

    const insertRes = await sb.from('conference_confirmation_responses').insert(rows);
    if (insertRes.error) {
      throw new Error('Falha ao persistir respostas de confirmação no banco.');
    }
    return responses;
  }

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
  expectedStakeId?: string,
  deps?: ConferenceFormsStoreDeps
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  const sb = resolveSupabaseConferenceClient(deps);
  if (sb && isUuid(responseId)) {
    const existingRes = await sb
      .from('conference_confirmation_responses')
      .select('id, stake_id')
      .eq('id', responseId)
      .maybeSingle();

    if (existingRes.error) {
      throw new Error('Falha ao consultar resposta para exclusão.');
    }
    const existing = existingRes.data as { id?: string; stake_id?: string } | null;
    if (!existing?.id) {
      return { deleted: false };
    }
    if (expectedStakeId && existing.stake_id && existing.stake_id !== expectedStakeId) {
      return { deleted: false, forbidden: true };
    }

    const delRes = await sb
      .from('conference_confirmation_responses')
      .delete()
      .eq('id', existing.id);
    if (delRes.error) {
      throw new Error('Falha ao excluir resposta no banco.');
    }
    return { deleted: true };
  }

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
  filename: string,
  options?: { stakeId?: string }
): Promise<{ buffer: Buffer; mime: string } | null> {
  if (!isValidUploadedImageFilename(filename)) {
    return null;
  }
  const safeName = path.basename(filename);

  if (
    isSupabaseBackendEnabled() &&
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() &&
    options?.stakeId
  ) {
    try {
      const admin = createSupabaseAdminClient();
      const objectPath = `${sanitizeStorageStakeSegment(options.stakeId)}/${safeName}`;
      const { data, error } = await admin.storage
        .from(CONFERENCE_ASSETS_BUCKET)
        .download(objectPath);
      if (!error && data) {
        const arrayBuffer = await data.arrayBuffer();
        return {
          buffer: Buffer.from(arrayBuffer),
          mime: mimeFromImageFilename(safeName),
        };
      }
    } catch {
      // Fallback para leitura em disco local
    }
  }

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
