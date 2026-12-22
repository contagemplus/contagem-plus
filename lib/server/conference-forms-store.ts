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

function withStoreLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = storeMutationQueue.then(operation, operation);
  storeMutationQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

async function ensureStoreDir() {
  await fs.mkdir(getDataDir(), { recursive: true });
}

async function ensureUploadsDir() {
  await fs.mkdir(getUploadsDir(), { recursive: true });
}

export async function readServerConferenceFormsStore(): Promise<ServerConferenceFormsData> {
  try {
    const raw = await fs.readFile(getStoreFile(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ServerConferenceFormsData>;
    return {
      forms: Array.isArray(parsed.forms) ? parsed.forms : [],
      responses: Array.isArray(parsed.responses) ? parsed.responses : [],
    };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      return { forms: [], responses: [] };
    }
    throw err;
  }
}

async function writeServerConferenceFormsStore(data: ServerConferenceFormsData): Promise<void> {
  await ensureStoreDir();
  const storeFile = getStoreFile();
  const suffix = crypto.randomBytes(6).toString('hex');
  const tmpFile = `${storeFile}.${Date.now()}.${suffix}.tmp`;
  try {
    await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
    let lastErr: unknown;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await fs.rename(tmpFile, storeFile);
        return;
      } catch (err: unknown) {
        const code = (err as NodeJS.ErrnoException)?.code;
        lastErr = err;
        if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
      }
    }
    throw lastErr;
  } catch (err) {
    await fs.unlink(tmpFile).catch(() => undefined);
    throw err;
  }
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
  return withStoreLock(async () => {
    const store = await readServerConferenceFormsStore();
    for (const response of responses) {
      const idx = store.responses.findIndex((r) => r.id === response.id);
      if (idx >= 0) {
        store.responses[idx] = response;
      } else {
        store.responses.push(response);
      }
    }
    await writeServerConferenceFormsStore(store);
    return responses;
  });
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
