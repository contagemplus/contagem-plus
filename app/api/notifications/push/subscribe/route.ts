import { NextRequest, NextResponse } from 'next/server';
import {
  isWebPushServerConfigured,
  listPushSubscriptions,
  removePushSubscription,
  upsertPushSubscription,
} from '@/lib/server/push-subscriptions-store';

function isValidHttpsEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function GET() {
  const subscriptions = listPushSubscriptions();
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;

  return NextResponse.json({
    configured: isWebPushServerConfigured(),
    publicKey,
    subscriptionsCount: subscriptions.length,
  });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const data = body as Record<string, unknown>;
  const sub = data.subscription as Record<string, unknown> | undefined;
  const keys = (sub?.keys as Record<string, unknown> | undefined) || undefined;
  const scope = data.scope;
  const userId = typeof data.userId === 'string' ? data.userId.trim() : '';

  if (
    !sub ||
    !isValidHttpsEndpoint(sub.endpoint) ||
    !keys ||
    typeof keys.p256dh !== 'string' ||
    !keys.p256dh.trim() ||
    typeof keys.auth !== 'string' ||
    !keys.auth.trim()
  ) {
    return NextResponse.json(
      { error: 'Inscrição Web Push inválida ou endpoint não seguro.' },
      { status: 400 }
    );
  }

  if (scope !== 'unidade' && scope !== 'estaca') {
    return NextResponse.json(
      { error: 'Escopo inválido. Utilize "unidade" ou "estaca".' },
      { status: 400 }
    );
  }

  if (!userId) {
    return NextResponse.json({ error: 'Identificador de usuário obrigatório.' }, { status: 400 });
  }

  const saved = upsertPushSubscription({
    subscription: {
      endpoint: sub.endpoint.trim(),
      expirationTime: typeof sub.expirationTime === 'number' ? sub.expirationTime : null,
      keys: {
        p256dh: keys.p256dh.trim(),
        auth: keys.auth.trim(),
      },
    },
    scope,
    userId,
    unitId: typeof data.unitId === 'string' && data.unitId.trim() ? data.unitId.trim() : undefined,
    stakeId:
      typeof data.stakeId === 'string' && data.stakeId.trim() ? data.stakeId.trim() : undefined,
    userAgent: request.headers.get('user-agent') || undefined,
  });

  return NextResponse.json({
    ok: true,
    configured: isWebPushServerConfigured(),
    updatedAt: saved.updatedAt,
  });
}

export async function DELETE(request: NextRequest) {
  let endpoint = request.nextUrl.searchParams.get('endpoint')?.trim() || '';

  if (!endpoint) {
    try {
      const body = (await request.json()) as { endpoint?: unknown };
      if (typeof body?.endpoint === 'string') {
        endpoint = body.endpoint.trim();
      }
    } catch {
      // Permite ausência de corpo quando informado via query string
    }
  }

  if (!endpoint) {
    return NextResponse.json({ error: 'Endpoint obrigatório para remoção.' }, { status: 400 });
  }

  const removed = removePushSubscription(endpoint);
  return NextResponse.json({ ok: true, removed });
}
