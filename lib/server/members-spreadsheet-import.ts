import { NextRequest, NextResponse } from 'next/server';
import {
  buildMembersSpreadsheetTemplateBuffer,
  parseMembersSpreadsheetBuffer,
  VALID_BRAZIL_DDDS,
  validateUploadedSpreadsheetBuffer,
  type ParsedMembersSpreadsheet,
} from '@/lib/migration/spreadsheet-members';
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

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

const MAX_FORM_CONTENT_LENGTH = Math.ceil(2.5 * 1024 * 1024);
const UPSERT_BATCH_SIZE = 200;

export interface PersistedSpreadsheetImportOutcome {
  unitId: string;
  unitName: string;
  unitCreated: boolean;
  importedCount: number;
}

export interface SpreadsheetImportHandlerDeps extends AuthGuardDeps {
  rateLimitChecker?: typeof checkDistributedRateLimit;
  persistToSupabase?: (params: {
    session: VerifiedServerSession;
    parsed: ParsedMembersSpreadsheet;
    unitId?: string;
    createUnit: boolean;
  }) => Promise<
    | { ok: true; data: PersistedSpreadsheetImportOutcome }
    | { ok: false; status: number; error: string }
  >;
  writeAuditLog?: (entry: {
    stakeId: string;
    unitId: string;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
  }) => Promise<void>;
}

async function assertStakeGeneralImportAuth(
  request: NextRequest,
  deps?: SpreadsheetImportHandlerDeps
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
            'Apenas líderes da Estaca com acesso geral podem importar planilhas de membros.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { ok: true, session, useSupabase: true };
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function defaultPersistToSupabase(params: {
  session: VerifiedServerSession;
  parsed: ParsedMembersSpreadsheet;
  unitId?: string;
  createUnit: boolean;
}): Promise<
  | { ok: true; data: PersistedSpreadsheetImportOutcome }
  | { ok: false; status: number; error: string }
> {
  const { session, parsed, unitId, createUnit } = params;
  // Usa exclusivamente a sessão autenticada (RLS ativo, zero service_role).
  const supabase = await createSupabaseServerClient();

  let targetUnitId = '';
  let targetUnitName = parsed.unitName;
  let unitCreated = false;

  if (unitId) {
    const { data: unitRow, error: unitErr } = await supabase
      .from('units')
      .select('id, name')
      .eq('id', unitId)
      .eq('stake_id', session.stakeId)
      .maybeSingle();

    if (unitErr) {
      return { ok: false, status: 500, error: 'Erro ao consultar a unidade selecionada.' };
    }
    if (!unitRow) {
      return { ok: false, status: 404, error: 'Unidade não encontrada no escopo da sua estaca.' };
    }
    targetUnitId = unitRow.id as string;
    targetUnitName = unitRow.name as string;
  } else {
    const { data: stakeUnits, error: listErr } = await supabase
      .from('units')
      .select('id, name')
      .eq('stake_id', session.stakeId);

    if (listErr) {
      return { ok: false, status: 500, error: 'Erro ao consultar as unidades da estaca.' };
    }

    const normalizedTarget = parsed.unitName.trim().toLocaleLowerCase('pt-BR');
    const existing = (stakeUnits || []).find(
      (u) => String(u.name || '').trim().toLocaleLowerCase('pt-BR') === normalizedTarget
    );

    if (existing) {
      targetUnitId = existing.id as string;
      targetUnitName = existing.name as string;
    } else if (createUnit) {
      const { data: createdUnit, error: createErr } = await supabase
        .from('units')
        .insert({
          stake_id: session.stakeId,
          legacy_id: `sheet-unit:${parsed.unitSlug}`,
          name: parsed.unitName,
          active: true,
        })
        .select('id, name')
        .single();

      if (createErr || !createdUnit) {
        return {
          ok: false,
          status: 500,
          error: 'Não foi possível criar a unidade no banco de dados.',
        };
      }

      targetUnitId = createdUnit.id as string;
      targetUnitName = createdUnit.name as string;
      unitCreated = true;

      const unitType = /^ramo\b/i.test(targetUnitName) ? 'ramo' : 'ala';
      const { error: profileErr } = await supabase
        .from('unit_profiles')
        .upsert(
          {
            unit_id: targetUnitId,
            stake_id: session.stakeId,
            unit_type: unitType,
          },
          { onConflict: 'unit_id' }
        );

      if (profileErr) {
        return {
          ok: false,
          status: 500,
          error: 'Unidade criada, mas falhou ao inicializar o perfil da unidade.',
        };
      }
    } else {
      return {
        ok: false,
        status: 404,
        error: 'Unidade não encontrada. Selecione uma unidade existente ou marque para criar nova unidade.',
      };
    }
  }

  const importedMemberIds: string[] = [];
  for (const batch of chunkArray(parsed.members, UPSERT_BATCH_SIZE)) {
    const payload = batch.map((m) => ({
      stake_id: session.stakeId,
      unit_id: targetUnitId,
      legacy_id: m.legacyId,
      full_name: m.fullName,
      gender: m.gender,
      birth_date: m.birthDate,
      birth_day: m.birthDay,
      birth_month: m.birthMonth,
      birth_year: m.birthYear,
      age_range: m.ageRange,
      adult_organization_manual: m.adultOrganizationManual,
      attendance_group: m.attendanceGroup,
      phone: m.phone,
      participates_in_attendance: true,
      is_friend_of_church: false,
      member_status: 'membro',
    }));

    const { data: upsertedRows, error: upsertErr } = await supabase
      .from('members')
      .upsert(payload, { onConflict: 'stake_id,legacy_id' })
      .select('id');

    if (upsertErr) {
      return {
        ok: false,
        status: 500,
        error: 'Não foi possível salvar os membros no banco de dados. Nenhum dado parcial deste lote foi confirmado.',
      };
    }

    for (const row of upsertedRows || []) {
      if (row && typeof row.id === 'string') {
        importedMemberIds.push(row.id);
      }
    }
  }

  // Cria histórico inicial de unidade somente para membros sem vínculo ativo aberto.
  const todayIso = new Date().toISOString().slice(0, 10);
  const existingActiveMemberIds = new Set<string>();
  for (const idBatch of chunkArray(importedMemberIds, UPSERT_BATCH_SIZE)) {
    const { data: historyRows, error: histQueryErr } = await supabase
      .from('member_unit_history')
      .select('member_id')
      .eq('stake_id', session.stakeId)
      .eq('unit_id', targetUnitId)
      .is('end_date', null)
      .in('member_id', idBatch);

    if (histQueryErr) {
      return {
        ok: false,
        status: 500,
        error: 'Membros salvos, mas falhou ao consultar o histórico inicial de unidade.',
      };
    }

    for (const row of historyRows || []) {
      if (row && typeof row.member_id === 'string') {
        existingActiveMemberIds.add(row.member_id);
      }
    }
  }

  const missingHistory = importedMemberIds
    .filter((id) => !existingActiveMemberIds.has(id))
    .map((memberId) => ({
      stake_id: session.stakeId,
      member_id: memberId,
      unit_id: targetUnitId,
      start_date: todayIso,
      notes: 'Importação por planilha',
    }));

  for (const histBatch of chunkArray(missingHistory, UPSERT_BATCH_SIZE)) {
    const { error: histInsertErr } = await supabase
      .from('member_unit_history')
      .insert(histBatch);

    if (histInsertErr) {
      return {
        ok: false,
        status: 500,
        error: 'Membros salvos, mas falhou ao gravar o histórico inicial de unidade.',
      };
    }
  }

  return {
    ok: true,
    data: {
      unitId: targetUnitId,
      unitName: targetUnitName,
      unitCreated,
      importedCount: importedMemberIds.length,
    },
  };
}

export async function handleSpreadsheetTemplateDownload(
  request: NextRequest,
  deps?: SpreadsheetImportHandlerDeps
): Promise<NextResponse> {
  const auth = await assertStakeGeneralImportAuth(request, deps);
  if (!auth.ok) return auth.response;

  const buffer = await buildMembersSpreadsheetTemplateBuffer();
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      ...NO_STORE_HEADERS,
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="modelo-importacao-membros.xlsx"',
    },
  });
}

export async function handleSpreadsheetImportPost(
  request: NextRequest,
  deps?: SpreadsheetImportHandlerDeps
): Promise<NextResponse> {
  const originHeader = request.headers.get('origin');
  const hasMismatchedOrigin = (() => {
    if (!originHeader) return false;
    try {
      const incomingOrigin = new URL(originHeader).origin;
      const expectedOrigins = new Set<string>([request.nextUrl.origin]);
      const host = request.headers.get('host');
      if (host) {
        expectedOrigins.add(`${request.nextUrl.protocol}//${host}`);
      }
      const fwdHost = request.headers.get('x-forwarded-host');
      if (fwdHost) {
        const cleanHost = fwdHost.split(',')[0].trim();
        const rawProto =
          request.headers.get('x-forwarded-proto')?.split(',')[0].trim() ||
          request.nextUrl.protocol.replace(':', '');
        expectedOrigins.add(`${rawProto}://${cleanHost}`);
      }
      // Em Node/NextRequest de teste, `127.0.0.1` pode vir normalizado como `localhost`.
      const reqUrl = new URL(request.url);
      expectedOrigins.add(reqUrl.origin);
      return !expectedOrigins.has(incomingOrigin);
    } catch {
      return true;
    }
  })();

  if (isCrossSiteRequest(request) || hasMismatchedOrigin) {
    return NextResponse.json(
      { error: 'Origem não autorizada.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(request);
  const limiter = deps?.rateLimitChecker ?? checkDistributedRateLimit;
  const limit = await limiter(`members-import:${ip}`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas tentativas de importação. Aguarde alguns minutos.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  const auth = await assertStakeGeneralImportAuth(request, deps);
  if (!auth.ok) return auth.response;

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
      { error: 'Não foi possível ler os dados do formulário enviado.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const fileEntry = formData.get('file');
  if (!fileEntry || typeof fileEntry === 'string' || typeof fileEntry.arrayBuffer !== 'function') {
    return NextResponse.json(
      { error: 'Selecione um arquivo de planilha (.xlsx ou .csv).' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const modeRaw = String(formData.get('mode') || 'preview').trim().toLowerCase();
  const mode: 'preview' | 'apply' = modeRaw === 'apply' ? 'apply' : 'preview';
  const unitId = String(formData.get('unitId') || '').trim() || undefined;
  const unitName = String(formData.get('unitName') || '').trim();
  const createUnit = String(formData.get('createUnit') || '').toLowerCase() === 'true';
  const rawDdd = String(formData.get('defaultDdd') || '31').replace(/\D/g, '');
  const defaultDdd = VALID_BRAZIL_DDDS.has(rawDdd) ? rawDdd : '31';
  const classifyYearlessAsAdult =
    String(formData.get('classifyYearlessAsAdult') ?? 'true').toLowerCase() !== 'false';

  if (!unitName) {
    return NextResponse.json(
      { error: 'Informe ou selecione a unidade (Ala ou Ramo) de destino.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const fileBuffer = Buffer.from(await fileEntry.arrayBuffer());
  const validation = validateUploadedSpreadsheetBuffer(fileBuffer, fileEntry.name || '');
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: validation.status, headers: NO_STORE_HEADERS }
    );
  }

  let parsed: ParsedMembersSpreadsheet;
  try {
    parsed = await parseMembersSpreadsheetBuffer(fileBuffer, fileEntry.name || '', {
      unitName,
      defaultDdd,
      classifyYearlessAsAdult,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Não foi possível ler a planilha enviada.';
    return NextResponse.json(
      { error: message },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (mode === 'preview') {
    return NextResponse.json(
      {
        ok: true,
        mode: 'preview',
        unitName: parsed.unitName,
        defaultDdd: parsed.defaultDdd,
        classifyYearlessAsAdult: parsed.classifyYearlessAsAdult,
        summary: parsed.summary,
        issuesCount: parsed.issues.length,
        issues: parsed.issues.slice(0, 100),
        previewRows: parsed.members.slice(0, 20).map((m) => ({
          sourceRow: m.sourceRow,
          fullName: m.fullName,
          gender: m.gender,
          birthDate: m.birthDate,
          birthDay: m.birthDay,
          birthMonth: m.birthMonth,
          birthYear: m.birthYear,
          attendanceGroup: m.attendanceGroup,
          phone: m.phone,
          phoneStatus: m.phoneStatus,
        })),
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  if (parsed.members.length === 0) {
    return NextResponse.json(
      { error: 'Nenhum membro válido encontrado na planilha para importar.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!auth.useSupabase || !auth.session) {
    return NextResponse.json(
      {
        ok: true,
        mode: 'apply',
        backend: 'local',
        unitId,
        unitName: parsed.unitName,
        unitSlug: parsed.unitSlug,
        createUnit,
        summary: parsed.summary,
        issuesCount: parsed.issues.length,
        members: parsed.members,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  const persist = deps?.persistToSupabase ?? defaultPersistToSupabase;
  const result = await persist({
    session: auth.session,
    parsed,
    unitId,
    createUnit,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: NO_STORE_HEADERS }
    );
  }

  const auditMetadata = {
    unitCreated: result.data.unitCreated,
    importedCount: result.data.importedCount,
    duplicatesInFile: parsed.summary.duplicatesInFile,
    invalidRowsSkipped: parsed.summary.invalidRowsSkipped,
  };

  if (deps?.writeAuditLog) {
    await deps
      .writeAuditLog({
        stakeId: auth.session.stakeId,
        unitId: result.data.unitId,
        actorUserId: auth.session.userId,
        action: 'MEMBERS_SPREADSHEET_IMPORTED',
        entityType: 'unit',
        entityId: result.data.unitId,
        metadata: auditMetadata,
      })
      .catch(() => undefined);
  } else {
    await writeServerAuditLog({
      stakeId: auth.session.stakeId,
      unitId: result.data.unitId,
      actorUserId: auth.session.userId,
      action: 'MEMBERS_SPREADSHEET_IMPORTED',
      entityType: 'unit',
      entityId: result.data.unitId,
      metadata: auditMetadata,
    }).catch(() => undefined);
  }

  return NextResponse.json(
    {
      ok: true,
      mode: 'apply',
      backend: 'supabase',
      unitId: result.data.unitId,
      unitName: result.data.unitName,
      unitCreated: result.data.unitCreated,
      importedCount: result.data.importedCount,
      summary: parsed.summary,
      issuesCount: parsed.issues.length,
    },
    { headers: NO_STORE_HEADERS }
  );
}
