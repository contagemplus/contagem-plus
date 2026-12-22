import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  isAuthorizedStakeManagerRole,
} from '@/lib/server/conference-forms-security';

export async function POST(request: NextRequest) {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'same-site' && secFetchSite !== 'none') {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403 });
  }

  try {
    const body = (await request.json()) as {
      userId?: string;
      role?: string;
      stakeId?: string;
      canManage?: boolean;
    };

    if (!body?.userId || !isAuthorizedStakeManagerRole(body.role)) {
      return NextResponse.json({ error: 'Sessão administrativa não autorizada.' }, { status: 403 });
    }

    const token = createAdminSessionToken({
      userId: String(body.userId),
      role: String(body.role),
      stakeId: body.stakeId ? String(body.stakeId) : undefined,
      canManage: body.canManage !== false,
    });

    const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set({
      name: ADMIN_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/conference-forms',
      secure: process.env.NODE_ENV === 'production' && request.nextUrl.protocol === 'https:',
      maxAge: 12 * 3600,
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Não foi possível iniciar a sessão.' }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/conference-forms',
    secure: process.env.NODE_ENV === 'production' && request.nextUrl.protocol === 'https:',
    maxAge: 0,
  });
  return response;
}
