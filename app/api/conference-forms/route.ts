import { NextRequest, NextResponse } from 'next/server';
import {
  deleteServerForm,
  deleteServerResponse,
  listServerFormsAndResponsesByConference,
  upsertServerForm,
} from '@/lib/server/conference-forms-store';
import { verifyAdminSessionCookie } from '@/lib/server/conference-forms-security';
import type { ConferenceConfirmationForm } from '@/lib/types';

export async function GET(request: NextRequest) {
  const auth = verifyAdminSessionCookie(request);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const conferenceId = request.nextUrl.searchParams.get('conferenceId');
  if (!conferenceId) {
    return NextResponse.json(
      { error: 'Parâmetro conferenceId é obrigatório.' },
      { status: 400 }
    );
  }

  try {
    const data = await listServerFormsAndResponsesByConference(conferenceId);
    // Nunca retorna o índice completo de membros ao sincronizar com o painel
    const sanitizedForms = data.forms.map(({ unitDirectorySnapshot: _omit, ...rest }) => {
      void _omit;
      return rest;
    });
    return NextResponse.json(
      {
        forms: sanitizedForms,
        responses: data.responses,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Erro ao listar formulários de conferência:', err);
    return NextResponse.json(
      { error: 'Não foi possível carregar os formulários.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = verifyAdminSessionCookie(request, { requireManage: true });
  if (!auth.ok) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { form?: ConferenceConfirmationForm };
    const form = body?.form;

    if (!form?.id || !form?.token || !form?.conferenceId || !form?.title) {
      return NextResponse.json(
        { error: 'Dados do formulário incompletos.' },
        { status: 400 }
      );
    }

    const saved = await upsertServerForm(form);
    const { unitDirectorySnapshot: _omit, ...safeForm } = saved;
    void _omit;
    return NextResponse.json(
      { ok: true, form: safeForm },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Erro ao salvar formulário de conferência:', err);
    return NextResponse.json(
      { error: 'Não foi possível salvar o formulário.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = verifyAdminSessionCookie(request, { requireManage: true });
  if (!auth.ok) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const formId = request.nextUrl.searchParams.get('formId');
  const responseId = request.nextUrl.searchParams.get('responseId');

  try {
    if (formId) {
      await deleteServerForm(formId);
      return NextResponse.json({ ok: true });
    }
    if (responseId) {
      await deleteServerResponse(responseId);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json(
      { error: 'Informe formId ou responseId.' },
      { status: 400 }
    );
  } catch (err) {
    console.error('Erro ao remover registro de formulário:', err);
    return NextResponse.json(
      { error: 'Não foi possível remover o registro.' },
      { status: 500 }
    );
  }
}
