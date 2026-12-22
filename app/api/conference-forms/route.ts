import { NextRequest, NextResponse } from 'next/server';
import { isCrossSiteRequest } from '@/lib/server/auth-guard';
import {
  deleteServerForm,
  deleteServerResponse,
  listServerFormsAndResponsesByConference,
  upsertServerForm,
} from '@/lib/server/conference-forms-store';
import { verifyAdminSessionCookie } from '@/lib/server/conference-forms-security';
import type { ConferenceConfirmationForm } from '@/lib/types';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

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
    // Nunca retorna o índice completo de membros ao sincronizar com o painel
    const sanitizedForms = allowedForms.map(({ unitDirectorySnapshot: _omit, ...rest }) => {
      void _omit;
      return rest;
    });
    return NextResponse.json(
      {
        forms: sanitizedForms,
        responses: allowedResponses,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('Erro ao listar formulários de conferência:', err);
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

  try {
    const body = (await request.json()) as { form?: ConferenceConfirmationForm };
    const form = body?.form;

    if (!form?.id || !form?.token || !form?.conferenceId || !form?.title) {
      return NextResponse.json(
        { error: 'Dados do formulário incompletos.' },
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
    console.error('Erro ao salvar formulário de conferência:', err);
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
      return NextResponse.json({ ok: true, deleted: outcome.deleted }, { headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: 'Informe formId ou responseId.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('Erro ao remover registro de formulário:', err);
    return NextResponse.json(
      { error: 'Não foi possível remover o registro.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
