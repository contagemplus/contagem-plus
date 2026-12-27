import { NextRequest, NextResponse } from 'next/server';
import { isCrossSiteRequest } from '@/lib/server/auth-guard';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { readBoundedJsonBody } from '@/lib/server/request-limits';
import {
  deleteServerForm,
  deleteServerResponse,
  listServerFormsAndResponsesByConference,
  upsertServerForm,
} from '@/lib/server/conference-forms-store';
import { getClientIp, verifyAdminSessionCookie } from '@/lib/server/conference-forms-security';
import { logServerError } from '@/lib/server/safe-logger';
import { writeServerAuditLog } from '@/lib/server/audit-log';
import type { ConferenceConfirmationForm } from '@/lib/types';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const MAX_FORM_BODY_BYTES = 512 * 1024;
const MAX_FORM_FIELDS = 40;
const MAX_FORM_SESSIONS = 20;
const MAX_FORM_DIRECTORY_UNITS = 50;

export async function GET(request: NextRequest) {
  const auth = verifyAdminSessionCookie(request);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const conferenceId = request.nextUrl.searchParams.get('conferenceId');
  if (!conferenceId) {
    return NextResponse.json(
      { error: 'Parâmetro conferenceId é obrigatório.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const data = await listServerFormsAndResponsesByConference(conferenceId);
    const sessionStakeId = auth.payload?.stakeId;
    const allowedForms = sessionStakeId
      ? data.forms.filter((f) => !f.stakeId || f.stakeId === sessionStakeId)
      : data.forms;
    const allowedResponses = sessionStakeId
      ? data.responses.filter((r) => !r.stakeId || r.stakeId === sessionStakeId)
      : data.responses;
    const rawLimit = request.nextUrl.searchParams.get('limit');
    const rawOffset = request.nextUrl.searchParams.get('offset');
    const totalResponses = allowedResponses.length;
    let pagedResponses = allowedResponses;

    if (rawLimit !== null || rawOffset !== null) {
      const parsedOffset = rawOffset !== null ? Number.parseInt(rawOffset, 10) : 0;
      const parsedLimit = rawLimit !== null ? Number.parseInt(rawLimit, 10) : 500;
      const safeOffset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;
      const safeLimit =
        Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(parsedLimit, 500) : 500;
      pagedResponses = allowedResponses.slice(safeOffset, safeOffset + safeLimit);
    }

    // Nunca retorna o índice completo de membros ao sincronizar com o painel
    const sanitizedForms = allowedForms.map(({ unitDirectorySnapshot: _omit, ...rest }) => {
      void _omit;
      return rest;
    });
    return NextResponse.json(
      {
        forms: sanitizedForms,
        responses: pagedResponses,
        totalResponses,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    logServerError('conference-forms.list', err);
    return NextResponse.json(
      { error: 'Não foi possível carregar os formulários.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const auth = verifyAdminSessionCookie(request, { requireManage: true });
  if (!auth.ok) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`cf-admin-write:${ip}`, 40, 5 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas alterações em sequência. Aguarde alguns minutos.' },
      { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  try {
    const parsedBody = await readBoundedJsonBody<{ form?: ConferenceConfirmationForm }>(
      request,
      MAX_FORM_BODY_BYTES
    );
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status, headers: NO_STORE_HEADERS }
      );
    }
    const form = parsedBody.data?.form;

    if (!form?.id || !form?.token || !form?.conferenceId || !form?.title) {
      return NextResponse.json(
        { error: 'Dados do formulário incompletos.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (
      (Array.isArray(form.fields) && form.fields.length > MAX_FORM_FIELDS) ||
      (Array.isArray(form.sessionsSnapshot) && form.sessionsSnapshot.length > MAX_FORM_SESSIONS) ||
      (Array.isArray(form.unitDirectorySnapshot) && form.unitDirectorySnapshot.length > MAX_FORM_DIRECTORY_UNITS)
    ) {
      return NextResponse.json(
        { error: 'Limites estruturais do formulário excedidos.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const sessionStakeId = auth.payload?.stakeId;
    if (sessionStakeId && form.stakeId && form.stakeId !== sessionStakeId) {
      return NextResponse.json(
        { error: 'Acesso negado para formulário de outra estaca.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const scopedForm =
      sessionStakeId && !form.stakeId ? { ...form, stakeId: sessionStakeId } : form;

    const saved = await upsertServerForm(scopedForm, sessionStakeId);
    const { unitDirectorySnapshot: _omit, ...safeForm } = saved;
    void _omit;
    return NextResponse.json(
      { ok: true, form: safeForm },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_STAKE_SCOPE') {
      return NextResponse.json(
        { error: 'Acesso negado para formulário de outra estaca.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    logServerError('conference-forms.upsert', err);
    return NextResponse.json(
      { error: 'Não foi possível salvar o formulário.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const auth = verifyAdminSessionCookie(request, { requireManage: true });
  if (!auth.ok) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`cf-admin-del:${ip}`, 40, 5 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas exclusões em sequência. Aguarde alguns minutos.' },
      { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  const formId = request.nextUrl.searchParams.get('formId');
  const responseId = request.nextUrl.searchParams.get('responseId');
  const sessionStakeId = auth.payload?.stakeId;

  try {
    if (formId) {
      const outcome = await deleteServerForm(formId, sessionStakeId);
      if (outcome.forbidden) {
        return NextResponse.json(
          { error: 'Acesso negado para formulário de outra estaca.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      if (outcome.deleted) {
        await writeServerAuditLog({
          stakeId: sessionStakeId || '',
          actorUserId: auth.payload?.userId,
          action: 'CONFERENCE_FORM_DELETED',
          entityType: 'conference_confirmation_form',
          entityId: formId,
          metadata: { deleted: true, scope: 'estaca' },
        });
      }
      return NextResponse.json({ ok: true, deleted: outcome.deleted }, { headers: NO_STORE_HEADERS });
    }
    if (responseId) {
      const outcome = await deleteServerResponse(responseId, sessionStakeId);
      if (outcome.forbidden) {
        return NextResponse.json(
          { error: 'Acesso negado para resposta de outra estaca.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      if (outcome.deleted) {
        await writeServerAuditLog({
          stakeId: sessionStakeId || '',
          actorUserId: auth.payload?.userId,
          action: 'CONFERENCE_RESPONSE_DELETED',
          entityType: 'conference_confirmation_response',
          entityId: responseId,
          metadata: { deleted: true, scope: 'estaca' },
        });
      }
      return NextResponse.json({ ok: true, deleted: outcome.deleted }, { headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: 'Informe formId ou responseId.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    logServerError('conference-forms.delete', err);
    return NextResponse.json(
      { error: 'Não foi possível remover o registro.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
