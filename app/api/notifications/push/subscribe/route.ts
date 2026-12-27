import { NextRequest, NextResponse } from 'next/server';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { readBoundedJsonBody } from '@/lib/server/request-limits';
import { assertServerUnitAccess, resolveServerSession } from '@/lib/server/auth-guard';
import {
  PushSubscriptionConflictError,
  countUserPushSubscriptionsPersistent,
  isWebPushServerConfigured,
  removePushSubscriptionPersistent,
  upsertPushSubscriptionPersistent,
} from '@/lib/server/push-subscriptions-store';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const MAX_ENDPOINT_LENGTH = 1024;
const MAX_KEY_P256DH_LENGTH = 256;
const MAX_KEY_AUTH_LENGTH = 128;
const MAX_ID_LENGTH = 128;
const MAX_UA_LENGTH = 256;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // IPv6 único local (fc00::/7) ou link-local (fe80::/10)
  if (host.includes(':')) {
    if (/^(fc|fd|fe8|fe9|fea|feb)/i.test(host)) return true;
    return false;
  }

  // IPv4 privado / loopback / link-local / reservado
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }

  return false;
}

function isValidHttpsEndpoint(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_ENDPOINT_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (!parsed.hostname || isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function isCrossSiteRequest(request: NextRequest): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  return Boolean(
    secFetchSite &&
      secFetchSite !== 'same-origin' &&
      secFetchSite !== 'same-site' &&
      secFetchSite !== 'none'
  );
}

export async function GET(request?: NextRequest) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;

  if (request) {
    const resolved = await resolveServerSession(request);
    if (resolved.ok) {
      try {
        const ownCount = await countUserPushSubscriptionsPersistent(
          resolved.session.userId,
          resolved.session.stakeId
        );
        return NextResponse.json(
          {
            configured: isWebPushServerConfigured(),
            publicKey,
            subscriptionsCount: ownCount,
          },
          { headers: NO_STORE_HEADERS }
        );
      } catch {
        return NextResponse.json(
          { error: 'Não foi possível consultar inscrições push agora.' },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
    }
  }

  // Não expõe contagem global de inscrições a usuários não autenticados
  return NextResponse.json(
    {
      configured: isWebPushServerConfigured(),
      publicKey,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: NextRequest) {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json(
      { error: 'Origem não autorizada.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const resolved = await resolveServerSession(request);
  if (!resolved.ok) {
    return NextResponse.json(
      { error: resolved.error },
      { status: resolved.status, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`push-sub:${ip}`, 30, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas requisições. Aguarde um instante e tente novamente.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  const parsedBody = await readBoundedJsonBody<Record<string, unknown>>(request, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const data = parsedBody.data;
  const sub = data.subscription as Record<string, unknown> | undefined;
  const keys = (sub?.keys as Record<string, unknown> | undefined) || undefined;
  const rawScope = data.scope;
  const scope = rawScope === undefined ? resolved.session.role : rawScope;
  const claimedUserId = typeof data.userId === 'string' ? data.userId.trim() : '';

  if (claimedUserId && claimedUserId !== resolved.session.userId) {
    return NextResponse.json(
      { error: 'Não é permitido registrar inscrição push para outro usuário.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (
    !sub ||
    !isValidHttpsEndpoint(sub.endpoint) ||
    !keys ||
    typeof keys.p256dh !== 'string' ||
    !keys.p256dh.trim() ||
    keys.p256dh.trim().length > MAX_KEY_P256DH_LENGTH ||
    typeof keys.auth !== 'string' ||
    !keys.auth.trim() ||
    keys.auth.trim().length > MAX_KEY_AUTH_LENGTH
  ) {
    return NextResponse.json(
      { error: 'Inscrição Web Push inválida ou endpoint não seguro.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (scope !== 'unidade' && scope !== 'estaca') {
    return NextResponse.json(
      { error: 'Escopo inválido. Utilize "unidade" ou "estaca".' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const unitId =
    typeof data.unitId === 'string' && data.unitId.trim() ? data.unitId.trim() : undefined;
  const stakeId =
    typeof data.stakeId === 'string' && data.stakeId.trim() ? data.stakeId.trim() : undefined;

  if ((unitId && unitId.length > MAX_ID_LENGTH) || (stakeId && stakeId.length > MAX_ID_LENGTH)) {
    return NextResponse.json(
      { error: 'Identificador de unidade ou estaca inválido.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (stakeId && stakeId !== resolved.session.stakeId) {
    return NextResponse.json(
      { error: 'Não é permitido registrar inscrição push para outra estaca.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (scope === 'estaca' && resolved.session.role !== 'estaca') {
    return NextResponse.json(
      { error: 'Escopo de estaca restrito a contas da estaca.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (scope === 'unidade' && unitId) {
    const unitCheck = assertServerUnitAccess(
      resolved.session,
      resolved.session.stakeId,
      unitId,
      'missionary_coordination'
    );
    if (!unitCheck.ok) {
      return NextResponse.json(
        { error: unitCheck.error },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
  }

  const rawUa = request.headers.get('user-agent') || '';
  try {
    const saved = await upsertPushSubscriptionPersistent({
      subscription: {
        endpoint: sub.endpoint.trim(),
        expirationTime: typeof sub.expirationTime === 'number' ? sub.expirationTime : null,
        keys: {
          p256dh: keys.p256dh.trim(),
          auth: keys.auth.trim(),
        },
      },
      scope,
      userId: resolved.session.userId,
      unitId: unitId ?? resolved.session.unitId ?? undefined,
      stakeId: resolved.session.stakeId,
      userAgent: rawUa ? rawUa.slice(0, MAX_UA_LENGTH) : undefined,
    });

    return NextResponse.json(
      {
        ok: true,
        configured: isWebPushServerConfigured(),
        updatedAt: saved.updatedAt,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof PushSubscriptionConflictError) {
      return NextResponse.json(
        { error: error.message },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: 'Não foi possível registrar a inscrição push agora.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json(
      { error: 'Origem não autorizada.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const resolved = await resolveServerSession(request);
  if (!resolved.ok) {
    return NextResponse.json(
      { error: resolved.error },
      { status: resolved.status, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`push-unsub:${ip}`, 30, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas requisições. Aguarde um instante e tente novamente.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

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

  if (!endpoint || endpoint.length > MAX_ENDPOINT_LENGTH) {
    return NextResponse.json(
      { error: 'Endpoint obrigatório para remoção.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const result = await removePushSubscriptionPersistent(
      endpoint,
      resolved.session.userId,
      resolved.session.stakeId
    );
    if (result.forbidden) {
      return NextResponse.json(
        { error: 'Não é permitido remover inscrição push de outro usuário.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, removed: result.removed },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível remover a inscrição push agora.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
