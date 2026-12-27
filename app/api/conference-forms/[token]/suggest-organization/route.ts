import { NextRequest, NextResponse } from 'next/server';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { logServerError } from '@/lib/server/safe-logger';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { readBoundedJsonBody } from '@/lib/server/request-limits';
import {
  getServerFormByToken,
  resolveServerFormMemberByRef,
} from '@/lib/server/conference-forms-store';
import {
  getEffectiveConferenceFormStatus,
  suggestOrganizationFromBirthDate,
} from '@/lib/services/conference-confirmation-forms';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length > 128) {
    return NextResponse.json({ organization: null }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`suggest:${ip}:${token}`, 40, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas requisições em sequência.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  try {
    const form = await getServerFormByToken(token);
    if (!form) {
      return NextResponse.json({ error: 'Formulário não encontrado.' }, { status: 404, headers: NO_STORE_HEADERS });
    }
    if (getEffectiveConferenceFormStatus(form) !== 'open') {
      return NextResponse.json(
        { error: 'Este formulário está encerrado ou expirado.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const parsedBody = await readBoundedJsonBody<{
      ref?: string;
      birthDate?: string;
    }>(request, 4 * 1024);
    if (!parsedBody.ok) {
      return NextResponse.json(
        { organization: null, error: parsedBody.error },
        { status: parsedBody.status, headers: NO_STORE_HEADERS }
      );
    }
    const body = parsedBody.data;

    const member = body?.ref
      ? resolveServerFormMemberByRef(form, body.ref)
      : null;

    const organization = suggestOrganizationFromBirthDate(
      body?.birthDate || '',
      member?.gender ?? null
    );

    return NextResponse.json(
      { organization },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    logServerError('conference-forms.suggest-organization', err);
    return NextResponse.json({ organization: null }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
