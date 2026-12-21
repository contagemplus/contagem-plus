import { NextRequest, NextResponse } from 'next/server';
import {
  checkRateLimit,
  getClientIp,
} from '@/lib/server/conference-forms-security';
import {
  getServerFormByToken,
  resolveServerFormMemberByRef,
} from '@/lib/server/conference-forms-store';
import {
  getEffectiveConferenceFormStatus,
  suggestOrganizationFromBirthDate,
} from '@/lib/services/conference-confirmation-forms';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token) {
    return NextResponse.json({ organization: null }, { status: 400 });
  }

  const ip = getClientIp(request);
  const limit = checkRateLimit(`suggest:${ip}:${token}`, 40, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas requisições em sequência.' },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  try {
    const form = await getServerFormByToken(token);
    if (!form) {
      return NextResponse.json({ error: 'Formulário não encontrado.' }, { status: 404 });
    }
    if (getEffectiveConferenceFormStatus(form) !== 'open') {
      return NextResponse.json(
        { error: 'Este formulário está encerrado ou expirado.' },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      ref?: string;
      birthDate?: string;
    };

    const member = body?.ref
      ? resolveServerFormMemberByRef(form, body.ref)
      : null;

    const organization = suggestOrganizationFromBirthDate(
      body?.birthDate || '',
      member?.gender ?? null
    );

    return NextResponse.json(
      { organization },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Erro ao sugerir organização no formulário:', err);
    return NextResponse.json({ organization: null }, { status: 500 });
  }
}
