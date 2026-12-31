import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  analyzeCallingsImport,
  parseCallingsSpreadsheetBuffer,
  type CallingImportApplyItem,
  type CallingsImportAnalysis,
  type CallingsImportScope,
  type ParsedCallingsSpreadsheet,
} from '@/lib/migration/spreadsheet-callings';
import {
  isCrossSiteRequest,
  resolveServerCardAccess,
  resolveServerSession,
  type AuthGuardDeps,
  type VerifiedServerSession,
} from '@/lib/server/auth-guard';
import { writeServerAuditLog } from '@/lib/server/audit-log';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { isContentLengthExceeded } from '@/lib/server/request-limits';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { toSupabaseUuid } from '@/lib/supabase/remote-sync-bridge';
import {
  mergeMissingOfficialUnitCallings,
  reconcileOfficialUnitCallingsFlags,
} from '@/lib/services/callings';
import {
  mergeMissingOfficialStakeCallings,
  reconcileOfficialStakeCallingsFlags,
} from '@/lib/services/stake-leadership-callings-seed';
import { formatBrazilianPersonName, formatCallingTitle } from '@/lib/utils/name-formatting';
import type { Member, Unit, UnitCalling, UserAccount } from '@/lib/types';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

const MAX_FORM_CONTENT_LENGTH = Math.ceil(2.5 * 1024 * 1024);
const MAX_JSON_CONTENT_LENGTH = Math.ceil(1.5 * 1024 * 1024);
const MAX_APPLY_ITEMS = 1500;
const UPSERT_BATCH_SIZE = 200;
const PAGE_SIZE = 500;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface CallingsImportApplyOutcome {
  scope: CallingsImportScope;
  unitId?: string;
  unitName?: string;
  updatedCount: number;
  createdCount: number;
}

export interface CallingsSpreadsheetPreviewData {
  analysis: CallingsImportAnalysis;
  existingCallings: UnitCalling[];
  members: Array<{ id: string; fullName: string; unitId: string; unitName: string; gender?: 'M' | 'F' }>;
  units: Array<{ id: string; name: string }>;
}

export interface CallingsSpreadsheetImportDeps extends AuthGuardDeps {
  rateLimitChecker?: typeof checkDistributedRateLimit;
  loadPreviewContext?: (params: {
    session: VerifiedServerSession;
    scope: CallingsImportScope;
    unitId?: string;
  }) => Promise<
    | {
        ok: true;
        data: {
          unitName?: string;
          units: Unit[];
          members: Member[];
          existingCallings: UnitCalling[];
          stakeAccounts: UserAccount[];
        };
      }
    | { ok: false; status: number; error: string }
  >;
  persistApplyToSupabase?: (params: {
    session: VerifiedServerSession;
    scope: CallingsImportScope;
    unitId?: string;
    items: CallingImportApplyItem[];
  }) => Promise<
    | { ok: true; data: CallingsImportApplyOutcome }
    | { ok: false; status: number; error: string }
  >;
  writeAuditLog?: (entry: {
    stakeId: string;
    unitId: string | null;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
  }) => Promise<void>;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function assertStakeGeneralAuth(
  request: NextRequest,
  deps?: CallingsSpreadsheetImportDeps
): Promise<
  | { ok: true; session: VerifiedServerSession | null; useSupabase: boolean }
  | { ok: false; response: NextResponse }
> {
  const useSupabase = deps?.useSupabase ?? isSupabaseBackendEnabled();
  if (!useSupabase) {
    return { ok: true, session: null, useSupabase: false };
  }

  const resolved = await resolveServerSession(request, deps);
  if (!resolved.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: resolved.error },
        { status: resolved.status, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const { session } = resolved;
  if (
    session.role !== 'estaca' ||
    session.accessMode !== 'geral' ||
    !resolveServerCardAccess(session, 'gestao', 'base_dados_backup', 'alterar')
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            'Apenas líderes da Estaca com acesso geral podem importar planilhas de chamados.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { ok: true, session, useSupabase: true };
}

async function fetchAllPaginated<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<{ ok: true; rows: T[] } | { ok: false; error: unknown }> {
  const rows: T[] = [];
  let offset = 0;
  while (offset < 20000) {
    const { data, error } = await fetchPage(offset, offset + PAGE_SIZE - 1);
    if (error) return { ok: false, error };
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }
  return { ok: true, rows };
}

async function defaultLoadPreviewContext(params: {
  session: VerifiedServerSession;
  scope: CallingsImportScope;
  unitId?: string;
}): Promise<
  | {
      ok: true;
      data: {
        unitName?: string;
        units: Unit[];
        members: Member[];
        existingCallings: UnitCalling[];
        stakeAccounts: UserAccount[];
      };
    }
  | { ok: false; status: number; error: string }
> {
  const { session, scope, unitId } = params;
  const supabase = await createSupabaseServerClient();

  const { data: unitRows, error: unitsErr } = await supabase
    .from('units')
    .select('id, stake_id, name, active')
    .eq('stake_id', session.stakeId);

  if (unitsErr) {
    return { ok: false, status: 500, error: 'Erro ao consultar as unidades da estaca.' };
  }

  const units: Unit[] = (unitRows || []).map((u) => ({
    id: String(u.id),
    stakeId: String(u.stake_id),
    name: String(u.name),
    active: u.active !== false,
  }));

  let unitName: string | undefined;
  if (scope === 'unit') {
    const target = units.find((u) => u.id === unitId && u.active !== false);
    if (!target) {
      return {
        ok: false,
        status: 404,
        error: 'Unidade selecionada não encontrada no escopo da sua estaca.',
      };
    }
    unitName = target.name;
  }

  const membersRes = await fetchAllPaginated<{
    id: string;
    unit_id: string;
    full_name: string;
    gender: 'M' | 'F';
  }>((from, to) => {
    let q = supabase
      .from('members')
      .select('id, unit_id, full_name, gender')
      .eq('stake_id', session.stakeId)
      .is('archived_at', null)
      .order('id', { ascending: true })
      .range(from, to);
    if (scope === 'unit' && unitId) {
      q = q.eq('unit_id', unitId);
    }
    return q;
  });

  if (!membersRes.ok) {
    return { ok: false, status: 500, error: 'Erro ao consultar os membros cadastrados.' };
  }

  const members: Member[] = membersRes.rows.map((m) => ({
    id: String(m.id),
    unitId: String(m.unit_id),
    fullName: String(m.full_name),
    gender: m.gender === 'F' ? 'F' : 'M',
    participatesInAttendance: true,
    createdAt: '',
    updatedAt: '',
  }));

  const callingsRes = await fetchAllPaginated<{
    id: string;
    stake_id: string;
    unit_id: string | null;
    member_id: string | null;
    scope: 'unit' | 'stake';
    organization: string;
    subtopic: string | null;
    title: string;
    member_name: string | null;
    member_unit_id: string | null;
    member_unit_name: string | null;
    date_assigned: string | null;
    display_order: number | null;
    is_custom: boolean | null;
    same_as_bispo: boolean | null;
    designation: string | null;
    created_at: string;
    updated_at: string;
  }>((from, to) => {
    let q = supabase
      .from('unit_callings')
      .select(
        'id, stake_id, unit_id, member_id, scope, organization, subtopic, title, member_name, member_unit_id, member_unit_name, date_assigned, display_order, is_custom, same_as_bispo, designation, created_at, updated_at'
      )
      .eq('stake_id', session.stakeId)
      .eq('scope', scope)
      .is('archived_at', null)
      .order('id', { ascending: true })
      .range(from, to);
    if (scope === 'unit' && unitId) {
      q = q.eq('unit_id', unitId);
    }
    return q;
  });

  if (!callingsRes.ok) {
    return { ok: false, status: 500, error: 'Erro ao consultar os chamados cadastrados.' };
  }

  let existingCallings: UnitCalling[] = callingsRes.rows.map((row) => ({
    id: String(row.id),
    unitId: row.scope === 'unit' ? String(row.unit_id || '') : String(row.stake_id),
    organization: String(row.organization),
    subtopic: row.subtopic || undefined,
    title: String(row.title),
    memberId: row.member_id || undefined,
    memberName: row.member_name || undefined,
    memberUnitId: row.member_unit_id || undefined,
    memberUnitName: row.member_unit_name || undefined,
    dateAssigned: row.date_assigned ? String(row.date_assigned).slice(0, 10) : undefined,
    order: row.display_order ?? undefined,
    isCustom: Boolean(row.is_custom),
    sameAsBispo: Boolean(row.same_as_bispo),
    designation: row.designation || undefined,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  }));

  if (scope === 'unit' && unitId) {
    const missing = mergeMissingOfficialUnitCallings(unitId, existingCallings);
    existingCallings = reconcileOfficialUnitCallingsFlags([...existingCallings, ...missing]).callings;
  } else {
    const missing = mergeMissingOfficialStakeCallings(session.stakeId, existingCallings);
    existingCallings = reconcileOfficialStakeCallingsFlags([...existingCallings, ...missing]).callings;
  }

  const stakeAccounts: UserAccount[] = [];
  if (scope === 'stake') {
    const { data: profileRows } = await supabase
      .from('user_profiles')
      .select('id, stake_id, member_id, username, role, calling_title, status, is_system_admin')
      .eq('stake_id', session.stakeId)
      .eq('role', 'estaca')
      .eq('is_system_admin', false);

    const membersById = new Map(members.map((m) => [m.id, m]));
    for (const p of profileRows || []) {
      const m = p.member_id ? membersById.get(String(p.member_id)) : undefined;
      stakeAccounts.push({
        id: String(p.id),
        stakeId: String(p.stake_id),
        memberId: String(p.member_id || ''),
        memberName: m?.fullName || String(p.username || ''),
        memberUnitId: m?.unitId || '',
        memberUnitName: '',
        username: String(p.username || ''),
        accessArea: 'estaca',
        callingTitle: String(p.calling_title || ''),
        status: p.status === 'inactive' ? 'inactive' : p.status === 'pending' ? 'pending' : 'active',
        createdAt: '',
        updatedAt: '',
      });
    }
  }

  return {
    ok: true,
    data: {
      unitName,
      units,
      members,
      existingCallings,
      stakeAccounts,
    },
  };
}

async function defaultPersistApplyToSupabase(params: {
  session: VerifiedServerSession;
  scope: CallingsImportScope;
  unitId?: string;
  items: CallingImportApplyItem[];
}): Promise<
  | { ok: true; data: CallingsImportApplyOutcome }
  | { ok: false; status: number; error: string }
> {
  const { session, scope, unitId, items } = params;
  const supabase = await createSupabaseServerClient();

  let unitName: string | undefined;
  if (scope === 'unit') {
    if (!unitId || !UUID_REGEX.test(unitId)) {
      return { ok: false, status: 400, error: 'Unidade inválida para importação.' };
    }
    const { data: unitRow, error: unitErr } = await supabase
      .from('units')
      .select('id, name')
      .eq('id', unitId)
      .eq('stake_id', session.stakeId)
      .maybeSingle();

    if (unitErr) {
      return { ok: false, status: 500, error: 'Erro ao validar a unidade selecionada.' };
    }
    if (!unitRow) {
      return { ok: false, status: 404, error: 'Unidade não encontrada no escopo da sua estaca.' };
    }
    unitName = String(unitRow.name);
  }

  // Valida que todos os memberIds enviados pertencem à mesma estaca
  const memberIds = Array.from(
    new Set(items.map((i) => i.memberId).filter((id): id is string => Boolean(id)))
  );
  const validMemberIds = new Set<string>();
  for (const batch of chunkArray(memberIds, UPSERT_BATCH_SIZE)) {
    const uuidBatch = batch.filter((id) => UUID_REGEX.test(id));
    if (uuidBatch.length === 0) continue;
    const { data: rows, error: memErr } = await supabase
      .from('members')
      .select('id')
      .eq('stake_id', session.stakeId)
      .in('id', uuidBatch);
    if (memErr) {
      return { ok: false, status: 500, error: 'Erro ao validar os membros vinculados.' };
    }
    for (const r of rows || []) {
      validMemberIds.add(String(r.id));
    }
  }

  let updatedCount = 0;
  let createdCount = 0;

  const upsertRows: Array<Record<string, unknown>> = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const cleanMemberName = item.memberName ? formatBrazilianPersonName(item.memberName) : null;
    const safeMemberId =
      cleanMemberName && item.memberId && validMemberIds.has(item.memberId)
        ? item.memberId
        : null;
    const safeMemberUnitId =
      cleanMemberName && item.memberUnitId && UUID_REGEX.test(item.memberUnitId)
        ? item.memberUnitId
        : null;
    const safeDate =
      cleanMemberName && item.dateAssigned && ISO_DATE_REGEX.test(item.dateAssigned)
        ? item.dateAssigned
        : null;

    if (item.mode === 'update_existing' && item.targetCallingId) {
      const targetUuid = UUID_REGEX.test(item.targetCallingId)
        ? item.targetCallingId
        : toSupabaseUuid(item.targetCallingId);

      upsertRows.push({
        id: targetUuid,
        stake_id: session.stakeId,
        unit_id: scope === 'unit' ? unitId! : null,
        scope,
        organization: formatCallingTitle(item.organization),
        subtopic: item.subtopic ? formatCallingTitle(item.subtopic) : null,
        title: formatCallingTitle(item.title),
        member_id: safeMemberId,
        member_name: cleanMemberName,
        member_unit_id: safeMemberUnitId,
        member_unit_name: cleanMemberName ? item.memberUnitName || null : null,
        date_assigned: safeDate,
        designation: item.designation ? item.designation.trim().slice(0, 160) : null,
        is_custom: Boolean(item.isCustom),
        same_as_bispo: Boolean(item.sameAsBispo),
      });
      updatedCount++;
    } else {
      upsertRows.push({
        id: crypto.randomUUID(),
        stake_id: session.stakeId,
        unit_id: scope === 'unit' ? unitId! : null,
        scope,
        organization: formatCallingTitle(item.organization),
        subtopic: item.subtopic ? formatCallingTitle(item.subtopic) : null,
        title: formatCallingTitle(item.title),
        member_id: safeMemberId,
        member_name: cleanMemberName,
        member_unit_id: safeMemberUnitId,
        member_unit_name: cleanMemberName ? item.memberUnitName || null : null,
        date_assigned: safeDate,
        display_order: 500 + i,
        designation: item.designation ? item.designation.trim().slice(0, 160) : null,
        is_custom: true,
        same_as_bispo: false,
      });
      createdCount++;
    }
  }

  for (const batch of chunkArray(upsertRows, UPSERT_BATCH_SIZE)) {
    const { error: upsertErr } = await supabase
      .from('unit_callings')
      .upsert(batch, { onConflict: 'id' });
    if (upsertErr) {
      return {
        ok: false,
        status: 500,
        error: 'Não foi possível salvar os chamados importados no banco de dados.',
      };
    }
  }

  return {
    ok: true,
    data: {
      scope,
      unitId: scope === 'unit' ? unitId : undefined,
      unitName,
      updatedCount,
      createdCount,
    },
  };
}

function validateApplyPayload(raw: unknown):
  | {
      ok: true;
      scope: CallingsImportScope;
      unitId?: string;
      items: CallingImportApplyItem[];
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Corpo da requisição inválido.' };
  }
  const body = raw as Record<string, unknown>;
  const scope: CallingsImportScope | null =
    body.scope === 'stake' ? 'stake' : body.scope === 'unit' ? 'unit' : null;
  if (!scope) {
    return { ok: false, error: 'Escopo inválido (esperado "unit" ou "stake").' };
  }
  const unitId = typeof body.unitId === 'string' && body.unitId.trim() ? body.unitId.trim() : undefined;
  if (scope === 'unit' && !unitId) {
    return { ok: false, error: 'Informe a unidade de destino para importar chamados de ala/ramo.' };
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return { ok: false, error: 'Nenhum chamado selecionado para importação.' };
  }
  if (body.items.length > MAX_APPLY_ITEMS) {
    return { ok: false, error: `Limite máximo de ${MAX_APPLY_ITEMS} chamados por importação.` };
  }

  const sanitized: CallingImportApplyItem[] = [];
  for (const rawItem of body.items) {
    if (!rawItem || typeof rawItem !== 'object') {
      return { ok: false, error: 'Item de importação inválido.' };
    }
    const item = rawItem as Record<string, unknown>;
    const mode = item.mode === 'update_existing' ? 'update_existing' : item.mode === 'create_new' ? 'create_new' : null;
    if (!mode) {
      return { ok: false, error: 'Modo de gravação inválido em um dos itens.' };
    }
    const organization = typeof item.organization === 'string' ? item.organization.trim().slice(0, 140) : '';
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 180) : '';
    if (!organization || !title) {
      return { ok: false, error: 'Todos os chamados precisam de tópico e título.' };
    }
    const subtopic = typeof item.subtopic === 'string' && item.subtopic.trim()
      ? item.subtopic.trim().slice(0, 140)
      : undefined;
    const dateAssigned = typeof item.dateAssigned === 'string' && ISO_DATE_REGEX.test(item.dateAssigned.trim())
      ? item.dateAssigned.trim()
      : null;

    sanitized.push({
      mode,
      targetCallingId: typeof item.targetCallingId === 'string' && item.targetCallingId.trim()
        ? item.targetCallingId.trim()
        : undefined,
      organization,
      subtopic,
      title,
      memberId: typeof item.memberId === 'string' && item.memberId.trim()
        ? item.memberId.trim()
        : undefined,
      memberName: typeof item.memberName === 'string' && item.memberName.trim()
        ? item.memberName.trim().slice(0, 160)
        : undefined,
      memberUnitId: typeof item.memberUnitId === 'string' && item.memberUnitId.trim()
        ? item.memberUnitId.trim()
        : undefined,
      memberUnitName: typeof item.memberUnitName === 'string' && item.memberUnitName.trim()
        ? item.memberUnitName.trim().slice(0, 140)
        : undefined,
      dateAssigned,
      designation: typeof item.designation === 'string' && item.designation.trim()
        ? item.designation.trim().slice(0, 160)
        : undefined,
      isCustom: mode === 'create_new' ? true : Boolean(item.isCustom),
      sameAsBispo: Boolean(item.sameAsBispo),
      insertBelowCallingId: typeof item.insertBelowCallingId === 'string' && item.insertBelowCallingId.trim()
        ? item.insertBelowCallingId.trim()
        : undefined,
    });
  }

  return { ok: true, scope, unitId, items: sanitized };
}

export async function handleCallingsSpreadsheetImportPost(
  request: NextRequest,
  deps?: CallingsSpreadsheetImportDeps
): Promise<NextResponse> {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json(
      { error: 'Origem da requisição não permitida.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const rateCheck = await (deps?.rateLimitChecker ?? checkDistributedRateLimit)(
    `callings-sheet:${getClientIp(request)}`,
    20,
    10 * 60_000
  );
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: 'Muitas tentativas de importação. Aguarde alguns minutos.' },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          'Retry-After': String(Math.max(1, rateCheck.retryAfterSec)),
        },
      }
    );
  }

  const auth = await assertStakeGeneralAuth(request, deps);
  if (!auth.ok) return auth.response;

  const contentType = (request.headers.get('content-type') || '').toLowerCase();

  // MODO APPLY (JSON estruturado com decisões revisadas pelo usuário)
  if (contentType.includes('application/json')) {
    if (isContentLengthExceeded(request, MAX_JSON_CONTENT_LENGTH)) {
      return NextResponse.json(
        { error: 'O envio excede o limite máximo permitido.' },
        { status: 413, headers: NO_STORE_HEADERS }
      );
    }

    let rawJson: unknown;
    try {
      rawJson = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'JSON inválido na requisição.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const validated = validateApplyPayload(rawJson);
    if (!validated.ok) {
      return NextResponse.json(
        { error: validated.error },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!auth.useSupabase || !auth.session) {
      return NextResponse.json(
        {
          ok: true,
          mode: 'apply',
          backend: 'local',
          scope: validated.scope,
          unitId: validated.unitId,
          items: validated.items,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const persistFn = deps?.persistApplyToSupabase ?? defaultPersistApplyToSupabase;
    const outcome = await persistFn({
      session: auth.session,
      scope: validated.scope,
      unitId: validated.unitId,
      items: validated.items,
    });
    if (!outcome.ok) {
      return NextResponse.json(
        { error: outcome.error },
        { status: outcome.status, headers: NO_STORE_HEADERS }
      );
    }

    const auditFn = deps?.writeAuditLog ?? writeServerAuditLog;
    await auditFn({
      stakeId: auth.session.stakeId,
      unitId: outcome.data.unitId || null,
      actorUserId: auth.session.userId,
      action: 'CALLINGS_SPREADSHEET_IMPORTED',
      entityType: 'unit_callings',
      entityId: outcome.data.unitId || auth.session.stakeId,
      metadata: {
        scope: outcome.data.scope,
        updatedCount: outcome.data.updatedCount,
        createdCount: outcome.data.createdCount,
        totalItems: validated.items.length,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        mode: 'apply',
        backend: 'supabase',
        ...outcome.data,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // MODO PREVIEW (multipart/form-data com .xlsx / .csv)
  if (isContentLengthExceeded(request, MAX_FORM_CONTENT_LENGTH)) {
    return NextResponse.json(
      { error: 'O arquivo excede o limite máximo de 2 MB.' },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Formulário inválido. Envie o arquivo .xlsx ou .csv.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: 'Selecione uma planilha .xlsx ou .csv.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const requestedScope = String(formData.get('scope') || '').trim();
  const unitId = String(formData.get('unitId') || '').trim() || undefined;
  const buffer = Buffer.from(await file.arrayBuffer());

  const parsedRes = await parseCallingsSpreadsheetBuffer(buffer, file.name);
  if (!parsedRes.ok) {
    return NextResponse.json(
      { error: parsedRes.error },
      { status: parsedRes.status, headers: NO_STORE_HEADERS }
    );
  }

  const parsed: ParsedCallingsSpreadsheet = parsedRes.data;
  const effectiveScope: CallingsImportScope =
    requestedScope === 'stake'
      ? 'stake'
      : requestedScope === 'unit'
        ? 'unit'
        : parsed.detectedScope;

  if (!auth.useSupabase || !auth.session) {
    return NextResponse.json(
      {
        ok: true,
        mode: 'preview',
        backend: 'local',
        scope: effectiveScope,
        unitId,
        parsed,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  if (effectiveScope === 'unit' && (!unitId || !UUID_REGEX.test(unitId))) {
    return NextResponse.json(
      { error: 'Selecione a unidade (ala ou ramo) correspondente à planilha.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const loader = deps?.loadPreviewContext ?? defaultLoadPreviewContext;
  const ctxRes = await loader({
    session: auth.session,
    scope: effectiveScope,
    unitId,
  });
  if (!ctxRes.ok) {
    return NextResponse.json(
      { error: ctxRes.error },
      { status: ctxRes.status, headers: NO_STORE_HEADERS }
    );
  }

  const unitNameMap = new Map(ctxRes.data.units.map((u) => [u.id, u.name]));
  const analysis = analyzeCallingsImport({
    parsed,
    scope: effectiveScope,
    unitId,
    unitName: ctxRes.data.unitName,
    existingCallings: ctxRes.data.existingCallings,
    members: ctxRes.data.members,
    units: ctxRes.data.units,
    stakeAccounts: ctxRes.data.stakeAccounts,
  });

  const payload: CallingsSpreadsheetPreviewData = {
    analysis,
    existingCallings: ctxRes.data.existingCallings,
    members: ctxRes.data.members.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      unitId: m.unitId,
      unitName: unitNameMap.get(m.unitId) || '',
      gender: m.gender === 'F' ? 'F' : m.gender === 'M' ? 'M' : undefined,
    })),
    units: ctxRes.data.units.map((u) => ({ id: u.id, name: u.name })),
  };

  return NextResponse.json(
    {
      ok: true,
      mode: 'preview',
      backend: 'supabase',
      ...payload,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
