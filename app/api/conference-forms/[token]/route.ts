import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { logServerError } from '@/lib/server/safe-logger';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { readBoundedJsonBody } from '@/lib/server/request-limits';
import {
  addServerResponsesBatch,
  getServerFormByToken,
  resolveServerFormMemberByRef,
} from '@/lib/server/conference-forms-store';
import {
  toPublicConferenceForm,
  validateConferenceFormSubmission,
} from '@/lib/services/conference-confirmation-forms';
import type {
  ConferenceConfirmationResponse,
  ConferenceFormSessionSnapshot,
} from '@/lib/types';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

interface SubmissionEntryPayload {
  selectedSessionIds?: string[];
  answers?: Record<string, string | string[]>;
  matchedMemberRef?: string;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length > 128) {
    return NextResponse.json({ error: 'Token inválido.' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`cf-get:${ip}`, 60, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas consultas em sequência. Aguarde alguns segundos.' },
      { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  try {
    const form = await getServerFormByToken(token);
    if (!form) {
      return NextResponse.json(
        { error: 'Formulário não encontrado.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    // Projeção pública estrita: não retorna respostas, lista de membros nem IDs internos administrativos
    return NextResponse.json(
      { form: toPublicConferenceForm(form) },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    logServerError('conference-forms.public-get', err);
    return NextResponse.json(
      { error: 'Não foi possível carregar o formulário.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length > 128) {
    return NextResponse.json({ error: 'Token inválido.' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`submit:${ip}:${token}`, 12, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Muitas confirmações enviadas deste dispositivo. Aguarde um instante e tente novamente.',
      },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  try {
    const form = await getServerFormByToken(token);
    if (!form) {
      return NextResponse.json(
        { error: 'Formulário não encontrado ou link expirado.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const parsedBody = await readBoundedJsonBody<
      SubmissionEntryPayload & {
        entries?: SubmissionEntryPayload[];
        website?: string;
      }
    >(request, 64 * 1024);
    if (!parsedBody.ok) {
      return NextResponse.json(
        { ok: false, error: parsedBody.error },
        { status: parsedBody.status, headers: NO_STORE_HEADERS }
      );
    }
    const body = parsedBody.data;

    // Honeypot silencioso contra preenchimentos automatizados
    if (typeof body?.website === 'string' && body.website.trim().length > 0) {
      return NextResponse.json(
        {
          ok: true,
          confirmedSessions: [],
          confirmedPeople: [],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const rawEntries: SubmissionEntryPayload[] = Array.isArray(body?.entries)
      ? body.entries
      : [
          {
            selectedSessionIds: body?.selectedSessionIds || [],
            answers: body?.answers || {},
            matchedMemberRef: body?.matchedMemberRef,
          },
        ];

    if (rawEntries.length === 0 || rawEntries.length > 15) {
      return NextResponse.json(
        {
          ok: false,
          error:
            rawEntries.length === 0
              ? 'Adicione pelo menos uma pessoa para confirmar presença.'
              : 'É possível enviar no máximo 15 pessoas por vez.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const nowMs = Date.now();
    const responsesToSave: ConferenceConfirmationResponse[] = [];
    const confirmedPeople: Array<{
      memberName: string;
      confirmedSessions: ConferenceFormSessionSnapshot[];
    }> = [];

    for (let idx = 0; idx < rawEntries.length; idx++) {
      const entry = rawEntries[idx];
      const validation = validateConferenceFormSubmission(
        form,
        entry?.selectedSessionIds || [],
        entry?.answers || {}
      );

      if (!validation.valid) {
        const prefix = rawEntries.length > 1 ? `Pessoa ${idx + 1}: ` : '';
        return NextResponse.json(
          { ok: false, error: `${prefix}${validation.error}` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const resolvedMember = entry?.matchedMemberRef
        ? resolveServerFormMemberByRef(form, entry.matchedMemberRef, validation.unitName)
        : null;

      const submittedAt = new Date(nowMs + idx).toISOString();
      responsesToSave.push({
        id: `cresp_${nowMs}_${idx}_${crypto.randomBytes(5).toString('hex')}`,
        formId: form.id,
        formToken: form.token,
        conferenceId: form.conferenceId,
        stakeId: form.stakeId,
        memberName: validation.memberName,
        unitName: validation.unitName,
        organization: validation.organization,
        matchedMemberId: resolvedMember?.memberId,
        birthDateIso: validation.birthDateIso,
        selectedSessionIds: validation.selectedSessionIds,
        answers: validation.sanitizedAnswers,
        submittedAt,
      });

      confirmedPeople.push({
        memberName: validation.memberName,
        confirmedSessions: form.sessionsSnapshot.filter((s) =>
          validation.selectedSessionIds.includes(s.id)
        ),
      });
    }

    await addServerResponsesBatch(responsesToSave);

    const allSessionIdsSet = new Set(
      responsesToSave.flatMap((r) => r.selectedSessionIds)
    );
    const confirmedSessions = form.sessionsSnapshot.filter((s) =>
      allSessionIdsSet.has(s.id)
    );

    // Nunca vaza IDs internos administrativos nem gênero na resposta pública
    return NextResponse.json(
      {
        ok: true,
        confirmedSessions,
        confirmedPeople,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    logServerError('conference-forms.public-submit', err);
    return NextResponse.json(
      { ok: false, error: 'Não foi possível registrar sua confirmação.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
